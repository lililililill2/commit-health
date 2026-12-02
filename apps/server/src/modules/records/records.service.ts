import { Injectable } from '@nestjs/common';

import { koreanDay } from '../../common/korean-day.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import {
  RECENT_DAYS,
  addDays,
  average,
  dailyCounts,
  heatmapStart,
  mondayOf,
  monthStart,
  recordStreak,
} from './records-overview.js';

const dayOf = (date: Date) => date.toISOString().slice(0, 10);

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
        where: { ...since(from), kind: { not: 'SNACK' } },
        select: { recordDate: true, items: true },
      }),
      db.conditionRecord.findMany({
        where: since(from),
        select: { recordDate: true, score: true },
      }),
      db.activitySession.findMany({
        where: {
          ...since(from),
          status: 'COMPLETED',
          kind: { in: ['MEDITATION', 'SHOULDER_CROSS_BODY'] },
        },
        select: { recordDate: true, kind: true, durationSeconds: true },
      }),
      db.dailyAppMetric.findMany({
        where: { ...since(recent), steps: { not: null } },
        select: { steps: true },
      }),
    ]);

    // A main meal counts once it has food in it, as in the room.
    const mainMeals = meals.filter(({ items }) => Array.isArray(items) && items.length > 0);
    const stretching = sessions.filter(({ kind }) => kind === 'SHOULDER_CROSS_BODY');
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
        meal: { mealsPerDay: average([...mealsByDay.values()], 1) },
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
}
