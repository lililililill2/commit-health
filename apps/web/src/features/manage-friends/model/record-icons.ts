import type { FriendRoomRecords } from '@/entities/friend';

/** Order of the record chips on a friend card, as in the design. */
export const RECORD_ICONS: { key: keyof FriendRoomRecords; title: string; icon: string }[] = [
  { key: 'sleep', title: '수면', icon: '/room/rec-sleep.svg' },
  { key: 'condition', title: '컨디션', icon: '/room/rec-condition.svg' },
  { key: 'meal', title: '식사', icon: '/room/rec-meal.svg' },
  { key: 'caffeine', title: '카페인', icon: '/room/rec-caffeine.svg' },
  { key: 'stretch', title: '스트레칭', icon: '/room/rec-stretch.svg' },
  { key: 'meditate', title: '명상', icon: '/room/rec-meditate.svg' },
  { key: 'steps', title: '걸음 수', icon: '/room/rec-steps.svg' },
];
