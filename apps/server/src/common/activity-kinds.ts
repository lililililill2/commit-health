import type { ActivityKind } from '../generated/prisma/client.js';

/** Every guided stretch counts as the same "stretching" record. */
export const isStretching = (kind: ActivityKind): boolean =>
  kind === 'SHOULDER_CROSS_BODY' ||
  kind === 'UPPER_BODY_STRETCH' ||
  kind === 'NECK_STRETCH' ||
  kind === 'ARMS_FORWARD_STRETCH';

// Record queries exclude the other kinds instead of naming each stretch, so reads keep working
// on a database where the newest stretch's enum migration has not been applied yet.
export const STRETCHING_FILTER = { notIn: ['FOCUS', 'MEDITATION'] } satisfies {
  notIn: ActivityKind[];
};
export const RECORDED_ACTIVITY_FILTER = { not: 'FOCUS' } as const satisfies { not: ActivityKind };
