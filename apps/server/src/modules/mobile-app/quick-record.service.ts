import {
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { generateText, geminiKey } from '../../common/gemini.js';
import { koreanDay, requireToday } from '../../common/korean-day.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { ActivityService } from '../activity/activity.service.js';
import { CaffeineService } from '../caffeine/caffeine.service.js';
import { foodKey } from '../meals/calorie-estimate.service.js';
import { mealKinds } from '../meals/meal.dto.js';
import { MealService } from '../meals/meal.service.js';
import { SleepService } from '../sleep/sleep.service.js';
import { draftPrompt, parseDraft } from './quick-record-draft.js';
import type { SaveQuickRecordDto } from './quick-record.dto.js';

/** Quiet caps per Korean day so one account cannot run up the AI bill. */
const USER_DRAFTS_PER_DAY = 50;
const SITE_DRAFTS_PER_DAY = 500;
const UNAVAILABLE = '지금은 정리하지 못했어요. 잠시 뒤 다시 시도해 주세요.';

type Part = 'sleep' | 'meals' | 'drinks' | 'condition';

/** Records said in one go on the phone: the AI drafts them, the user confirms, then they are saved. */
@Injectable()
export class QuickRecordService {
  private readonly logger = new Logger(QuickRecordService.name);
  private daily = { day: '', count: 0, users: new Map<string, number>() };

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly sleep: SleepService,
    private readonly meals: MealService,
    private readonly caffeine: CaffeineService,
    private readonly activity: ActivityService,
  ) {}

  async draft(userId: string, said: string, now = new Date()) {
    if (!geminiKey(this.config)) throw new ServiceUnavailableException(UNAVAILABLE);
    const { recordDate } = koreanDay(now);
    this.limit(userId, recordDate);
    let answer: string;
    try {
      answer = await generateText(this.config, draftPrompt(said, now), {
        json: true,
        timeoutMs: 15_000,
      });
    } catch {
      throw new ServiceUnavailableException(UNAVAILABLE);
    }
    const draft = parseDraft(answer, now);
    if (!draft) throw new ServiceUnavailableException(UNAVAILABLE);

    const [slept, eaten, known] = await Promise.all([
      this.sleep.today(userId),
      this.meals.day(userId, recordDate),
      // The same food shows the same energy as on the website.
      this.prisma.client.foodCalorie.findMany({
        where: { key: { in: draft.meals.map(({ name }) => foodKey(name)) } },
        select: { key: true, kcal: true },
      }),
    ]);
    const energy = new Map(known.map(({ key, kcal }) => [key, kcal]));
    const seen = new Set(
      eaten.flatMap(({ kind, items }) => items.map(({ name }) => `${kind}:${foodKey(name)}`)),
    );
    // Sleep is final once saved, and a meal holds each food once, so those are left out and named.
    const already: string[] = [];
    if (draft.sleep && slept.record) {
      already.push('수면');
      draft.sleep = null;
      draft.question = null;
    }
    const meals = draft.meals.filter(({ kind, name }) => {
      const key = `${kind}:${foodKey(name)}`;
      if (seen.has(key)) {
        already.push(name);
        return false;
      }
      seen.add(key);
      return true;
    });
    return {
      recordDate,
      ...draft,
      meals: meals.map((meal) => ({ ...meal, kcal: energy.get(foodKey(meal.name)) ?? meal.kcal })),
      already,
    };
  }

  /** Each kind is saved on its own, so one that cannot be saved does not lose the others. */
  async save(userId: string, input: SaveQuickRecordDto) {
    requireToday(input.recordDate, new Date());
    const saved: Part[] = [];
    const failed: { part: Part; message: string }[] = [];
    const attempt = async (part: Part, work: () => Promise<unknown>) => {
      try {
        await work();
        saved.push(part);
      } catch (error) {
        const known = error instanceof HttpException;
        if (!known)
          this.logger.warn(
            `Quick record ${part} failed: ${error instanceof Error ? error.name : 'unknown'}`,
          );
        failed.push({
          part,
          message: known ? error.message : '저장하지 못했어요. 다시 시도해 주세요.',
        });
      }
    };
    const { sleep, condition } = input;
    if (sleep) await attempt('sleep', () => this.sleep.create(userId, sleep));
    if (input.meals.length) await attempt('meals', () => this.saveMeals(userId, input));
    if (input.drinks.length) await attempt('drinks', () => this.saveDrinks(userId, input));
    else if (input.caffeineFree)
      await attempt('drinks', () =>
        this.caffeine.setCaffeineFree(userId, { recordDate: input.recordDate, caffeineFree: true }),
      );
    if (condition) await attempt('condition', () => this.activity.saveCondition(userId, condition));
    return { saved, failed };
  }

  /** Adds the foods after what each meal already has. */
  private async saveMeals(userId: string, { recordDate, requestId, meals }: SaveQuickRecordDto) {
    const existing = new Map(
      (await this.meals.day(userId, recordDate)).map((meal) => [meal.kind, meal]),
    );
    await this.meals.saveDay(userId, {
      date: recordDate,
      requestId,
      meals: mealKinds
        .filter((kind) => meals.some((meal) => meal.kind === kind))
        .map((kind) => {
          const current = existing.get(kind);
          return {
            kind,
            ...(current ? { previous: { id: current.id, revision: current.revision } } : {}),
            items: [
              ...(current?.items ?? []).map(({ id }) => ({ savedId: id })),
              ...meals
                .filter((meal) => meal.kind === kind)
                .map(({ name, portions, kcal }) => ({
                  name,
                  portions,
                  kcalPerPortion: kcal ?? null,
                })),
            ],
          };
        }),
    });
  }

  /** Skips drinks already stored for the same minute, so sending again after a lost answer is safe. */
  private async saveDrinks(userId: string, { recordDate, drinks }: SaveQuickRecordDto) {
    const keyOf = (name: string, mg: number, at: Date) => `${name}|${mg}|${at.getTime()}`;
    const stored = (await this.caffeine.today(userId)).records.map((record) =>
      keyOf(record.drinkName, record.caffeineMg, new Date(record.consumedAt)),
    );
    for (const { catalogId, name, caffeineMg, time } of drinks) {
      const at = new Date(`${recordDate}T${time}:00+09:00`);
      const index = stored.indexOf(keyOf(name, caffeineMg, at));
      if (index >= 0) {
        stored.splice(index, 1);
        continue;
      }
      await this.caffeine.save(userId, {
        recordDate,
        consumedTime: time,
        ...(catalogId ? { catalogId } : { drinkName: name, caffeineMg }),
      });
    }
  }

  private limit(userId: string, day: string) {
    if (this.daily.day !== day) this.daily = { day, count: 0, users: new Map() };
    const used = this.daily.users.get(userId) ?? 0;
    if (used >= USER_DRAFTS_PER_DAY)
      throw new HttpException(
        '오늘은 말로 기록하기를 많이 썼어요. 웹에서 기록해 주세요.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    if (this.daily.count >= SITE_DRAFTS_PER_DAY) throw new ServiceUnavailableException(UNAVAILABLE);
    this.daily.count += 1;
    this.daily.users.set(userId, used + 1);
  }
}
