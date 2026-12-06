import type { DailyRecordKind } from '@/entities/record-overview';

/** Title and icon of each record on the my page cards and graph panel. */
export const RECORD_META: Record<DailyRecordKind, { title: string; icon: string }> = {
  sleep: { title: '수면', icon: '/room/rec-sleep.svg' },
  condition: { title: '컨디션', icon: '/room/rec-condition.svg' },
  meal: { title: '식사', icon: '/room/rec-meal.svg' },
  caffeine: { title: '카페인', icon: '/room/rec-caffeine.svg' },
  stretching: { title: '스트레칭', icon: '/room/rec-stretch.svg' },
  meditation: { title: '명상', icon: '/room/rec-meditate.svg' },
  steps: { title: '걸음 수', icon: '/room/rec-steps.svg' },
};
