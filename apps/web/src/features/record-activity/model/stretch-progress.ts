export const POSE_THRESHOLD = 0.9;
export const DIRECTION_MS = 10_000;
export const STABLE_MS = 200;
export const MAX_FRAME_GAP_MS = 500;

export type StretchPose = 'left' | 'right' | 'overhead' | 'forward';
type PoseLabel = StretchPose | 'neutral' | 'other';

export interface PoseObservation {
  label: PoseLabel;
  confidence: Partial<Record<StretchPose, number>>;
}

export interface StretchProgress {
  direction: StretchPose;
  leftMs: number;
  rightMs: number;
  overheadMs: number;
  forwardMs: number;
  complete: boolean;
  confidence: number;
  signal: 'switch' | 'no-person' | 'adjust' | 'counting' | 'stabilizing' | 'paused';
}

/** Times each pose in order; the next one starts only after the current one is held in full. */
export function createStretchProgress(poses: readonly StretchPose[] = ['left', 'right']) {
  let direction = poses[0];
  const heldMs: Record<StretchPose, number> = { left: 0, right: 0, overhead: 0, forward: 0 };
  let previousAt: number | undefined;
  let stableSince: number | undefined;

  function pause() {
    previousAt = undefined;
    stableSince = undefined;
  }

  return {
    pause,
    sample(at: number, observation: PoseObservation | null): StretchProgress {
      const observedDirection = direction;
      const complete = () => heldMs[poses[poses.length - 1]] === DIRECTION_MS;
      const confidence = observation?.confidence[direction] ?? 0;
      const matches = observation?.label === direction && confidence >= POSE_THRESHOLD;
      if (!matches || complete()) {
        pause();
      } else {
        const gap = previousAt === undefined ? 0 : at - previousAt;
        if (gap <= 0 || gap > MAX_FRAME_GAP_MS || stableSince === undefined) {
          stableSince = at;
        } else if (previousAt !== undefined && previousAt - stableSince >= STABLE_MS) {
          heldMs[direction] = Math.min(DIRECTION_MS, heldMs[direction] + gap);
        }
        previousAt = at;
        if (heldMs[direction] === DIRECTION_MS && !complete()) {
          direction = poses[poses.indexOf(direction) + 1];
          pause();
        }
      }
      return {
        direction,
        leftMs: heldMs.left,
        rightMs: heldMs.right,
        overheadMs: heldMs.overhead,
        forwardMs: heldMs.forward,
        complete: complete(),
        confidence: observedDirection === direction ? confidence : 0,
        signal:
          observedDirection !== direction
            ? ('switch' as const)
            : observation === null
              ? ('no-person' as const)
              : !matches
                ? ('adjust' as const)
                : stableSince !== undefined && at - stableSince >= STABLE_MS
                  ? ('counting' as const)
                  : ('stabilizing' as const),
      };
    },
  };
}
