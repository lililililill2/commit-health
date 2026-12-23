import { Injectable } from '@nestjs/common';

import {
  RECORDED_ACTIVITY_FILTER,
  STRETCHING_FILTER,
  isStretching,
} from '../../common/activity-kinds.js';
import { koreanDay } from '../../common/korean-day.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import {
  RECENT_DAYS,
  addDays,
  average,
  dailyCounts,
  heatmapStart,
  mealKcal,
  mondayOf,
  monthStart,
  previousMonthStart,
  recordStreak,
  type DailyRecord,
} from './records-overview.js';

const dayOf = (date: Date) => date.toISOString().slice(0, 10);

interface DailyValue {
  date: string;
  value: number;
  /** Meditation sessions that day. */
  count?: number;
  /** Phone distance that day. */
  distanceMeters?: number;
}

const addTo = (totals: Map<string, number>, day: string, value: number) =>
  totals.set(day, (totals.get(day) ?? 0) + value);

@Injectable()
export class RecordsService {
  constructor(private readonly prisma: PrismaService) {}

  /** The my page: a year of daily record counts, the streak and short per-record summaries. */
  async overview(userId: string) {
    const today = koreanDay(new Date()).recordDate;
    const from = heatmapStart(today);
    const recent = addDays(today, -(RECENT_DAYS - 1));
    const since = (day: string) => ({ userId, recordDate: { gte: new Date(day) } });
    const db = this.prisma.client;
    const [sleep, caffeine, caffeineFree, meals, conditions, sessions, steps] = await Promise.all([
      db.sleepRecord.findMany({
        where: since(from),
        select: { recordDate: true, durationMinutes: true },
      }),
      db.caffeineRecord.findMany({
        where: since(from),
        select: { recordDate: true, caffeineMg: true },
      }),
      db.caffeineFreeDay.findMany({ where: since(from), select: { recordDate: true } }),
      db.mealRecord.findMany({
        where: since(from),
        select: { recordDate: true, kind: true, items: true },
      }),
      db.conditionRecord.findMany({
        where: since(from),
        select: { recordDate: true, score: true },
      }),
      db.activitySession.findMany({
        where: {
          ...since(from),
          status: 'COMPLETED',
          kind: RECORDED_ACTIVITY_FILTER,
        },
        select: { recordDate: true, kind: true, durationSeconds: true },
      }),
      db.dailyAppMetric.findMany({
        where: { ...since(recent), steps: { not: null } },
        select: { steps: true },
      }),
    ]);

    // A main meal counts once it has food in it, as in the room.
    const mainMeals = meals.filter(
      ({ kind, items }) => kind !== 'SNACK' && Array.isArray(items) && items.length > 0,
    );
    const stretching = sessions.filter(({ kind }) => isStretching(kind));
    const meditation = sessions.filter(({ kind }) => kind === 'MEDITATION');
    const days = dailyCounts({
      sleep: sleep.map(({ recordDate }) => dayOf(recordDate)),
      caffeine: [...caffeine, ...caffeineFree].map(({ recordDate }) => dayOf(recordDate)),
      meal: mainMeals.map(({ recordDate }) => dayOf(recordDate)),
      condition: conditions.map(({ recordDate }) => dayOf(recordDate)),
      stretching: stretching.map(({ recordDate }) => dayOf(recordDate)),
      meditation: meditation.map(({ recordDate }) => dayOf(recordDate)),
    });

    const isRecent = (date: Date) => dayOf(date) >= recent;
    // A caffeine-free day counts as 0mg in the average.
    const caffeineByDay = new Map<string, number>();
    for (const { recordDate } of caffeineFree)
      if (isRecent(recordDate)) addTo(caffeineByDay, dayOf(recordDate), 0);
    for (const { recordDate, caffeineMg } of caffeine)
      if (isRecent(recordDate)) addTo(caffeineByDay, dayOf(recordDate), caffeineMg.toNumber());
    const mealsByDay = new Map<string, number>();
    for (const { recordDate } of mainMeals)
      if (isRecent(recordDate)) addTo(mealsByDay, dayOf(recordDate), 1);
    // Calories add snacks too, on days with at least one food whose calories are known.
    const kcalByDay = new Map<string, number>();
    for (const { recordDate, items } of meals) {
      const kcal = mealKcal(items);
      if (kcal !== null && isRecent(recordDate)) addTo(kcalByDay, dayOf(recordDate), kcal);
    }
    const week = mondayOf(today);
    const month = monthStart(today);

    return {
      today,
      from,
      days,
      recordedDays: days.length,
      streak: recordStreak(new Set(days.map(({ date }) => date)), today),
      summary: {
        sleep: {
          averageMinutes: average(
            sleep
              .filter(({ recordDate }) => isRecent(recordDate))
              .map((row) => row.durationMinutes),
          ),
        },
        condition: {
          averageScore: average(
            conditions.filter(({ recordDate }) => isRecent(recordDate)).map((row) => row.score),
          ),
        },
        meal: {
          mealsPerDay: average([...mealsByDay.values()], 1),
          kcalPerDay: average([...kcalByDay.values()]),
        },
        caffeine: { averageMg: average([...caffeineByDay.values()]) },
        stretching: {
          thisWeek: stretching.filter(({ recordDate }) => dayOf(recordDate) >= week).length,
        },
        meditation: {
          thisMonthMinutes: Math.floor(
            meditation
              .filter(({ recordDate }) => dayOf(recordDate) >= month)
              .reduce((sum, row) => sum + row.durationSeconds, 0) / 60,
          ),
        },
        steps: { averageSteps: average(steps.map((row) => row.steps ?? 0)) },
      },
    };
  }

  /** Today's value of each hand-entered record, for the phone's today screen; null = not yet. */
  async today(userId: string) {
    const today = koreanDay(new Date()).recordDate;
    const where = { userId, recordDate: new Date(today) };
    const db = this.prisma.client;
    const [sleep, condition, meals, caffeine, caffeineFree, sessions] = await Promise.all([
      db.sleepRecord.findFirst({ where, select: { durationMinutes: true } }),
      db.conditionRecord.findFirst({ where, select: { score: true } }),
      db.mealRecord.findMany({
        where: { ...where, kind: { not: 'SNACK' } },
        select: { kind: true, items: true },
      }),
      db.caffeineRecord.findMany({ where, select: { caffeineMg: true } }),
      db.caffeineFreeDay.findFirst({ where, select: { recordDate: true } }),
      db.activitySession.findMany({
        where: {
          ...where,
          status: 'COMPLETED',
          kind: RECORDED_ACTIVITY_FILTER,
        },
        select: { kind: true, durationSeconds: true },
      }),
    ]);
    const stretching = sessions.filter(({ kind }) => isStretching(kind)).length;
    const meditation = sessions.filter(({ kind }) => kind === 'MEDITATION');
    return {
      sleepMinutes: sleep?.durationMinutes ?? null,
      conditionScore: condition?.score ?? null,
      // Main meals with food in them, as in the room.
      meals: meals
        .filter(({ items }) => Array.isArray(items) && items.length > 0)
        .map(({ kind }) => kind),
      caffeineMg:
        caffeine.length > 0
          ? Math.round(caffeine.reduce((sum, row) => sum + row.caffeineMg.toNumber(), 0))
          : caffeineFree
            ? 0
            : null,
      stretching: stretching || null,
      meditationMinutes: meditation.length
        ? Math.floor(meditation.reduce((sum, row) => sum + row.durationSeconds, 0) / 60)
        : null,
    };
  }

  /**
   * One record's value per day from the 1st of last month to today, for the my page graphs.
   * Only days with a record are listed.
   */
  async daily(userId: string, kind: DailyRecord) {
    const today = koreanDay(new Date()).recordDate;
    const from = previousMonthStart(today);
    const where = { userId, recordDate: { gte: new Date(from) } };
    const db = this.prisma.client;
    const totals = new Map<string, DailyValue>();
    const add = (date: Date, value: number, extra: Omit<DailyValue, 'date' | 'value'> = {}) => {
      const day = dayOf(date);
      const current = totals.get(day);
      totals.set(day, {
        date: day,
        value: (current?.value ?? 0) + value,
        ...(extra.count !== undefined && { count: (current?.count ?? 0) + extra.count }),
        ...(extra.distanceMeters !== undefined && { distanceMeters: extra.distanceMeters }),
      });
    };

    switch (kind) {
      case 'sleep':
        for (const row of await db.sleepRecord.findMany({
          where,
          select: { recordDate: true, durationMinutes: true },
        }))
          add(row.recordDate, row.durationMinutes);
        break;
      case 'condition':
        for (const row of await db.conditionRecord.findMany({
          where,
          select: { recordDate: true, score: true },
        }))
          add(row.recordDate, row.score);
        break;
      case 'meal':
        // Calories of the whole day, snacks included; food without a known value adds nothing.
        for (const row of await db.mealRecord.findMany({
          where,
          select: { recordDate: true, items: true },
        })) {
          const kcal = mealKcal(row.items);
          if (kcal !== null) add(row.recordDate, kcal);
        }
        break;
      case 'caffeine': {
        const [records, freeDays] = await Promise.all([
          db.caffeineRecord.findMany({ where, select: { recordDate: true, caffeineMg: true } }),
          db.caffeineFreeDay.findMany({ where, select: { recordDate: true } }),
        ]);
        for (const row of freeDays) add(row.recordDate, 0);
        for (const row of records) add(row.recordDate, row.caffeineMg.toNumber());
        break;
      }
      case 'stretching':
      case 'meditation':
        for (const row of await db.activitySession.findMany({
          where: {
            ...where,
            status: 'COMPLETED',
            kind: kind === 'stretching' ? STRETCHING_FILTER : 'MEDITATION',
          },
          select: { recordDate: true, durationSeconds: true },
        }))
          // Stretching counts sessions; meditation adds up minutes and keeps the count.
          if (kind === 'stretching') add(row.recordDate, 1);
          else add(row.recordDate, row.durationSeconds / 60, { count: 1 });
        break;
      case 'steps':
        for (const row of await db.dailyAppMetric.findMany({
          where: { ...where, steps: { not: null } },
          select: { recordDate: true, steps: true, distanceMeters: true },
        }))
          add(row.recordDate, row.steps ?? 0, { distanceMeters: row.distanceMeters ?? 0 });
        break;
    }

    const days = [...totals.values()]
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((day) => ({ ...day, value: Math.round(day.value) }));
    return { today, from, days };
  }
}
