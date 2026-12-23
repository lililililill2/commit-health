import type { StretchPose } from './stretch-progress';

/** Model class names for the poses an exercise asks for, plus the resting pose. */
export type PoseLabels = Partial<Record<StretchPose, string>> & { neutral: string };

export interface StretchExercise {
  kind: 'shoulder-cross-body' | 'upper-body-stretch' | 'neck-stretch' | 'arms-forward-stretch';
  title: string;
  summary: string;
  description: string;
  /** Held in this order, 10 seconds each. */
  poses: readonly { id: StretchPose; name: string; guidance: string }[];
  modelUrl: string;
  labels: PoseLabels;
  flipInput: boolean;
  /**
   * Trusts the model alone, for one that learned to tell an empty picture apart. The usual check
   * averages in the unseen legs, so it rejects a tilted head or raised hands close to the camera.
   */
  skipBodyCheck?: boolean;
}

export class StretchCameraError extends Error {}

const defaultModelUrl = 'https://teachablemachine.withgoogle.com/models/l8ZWiP8SW/';
const modelUrl = process.env.NEXT_PUBLIC_STRETCH_POSE_MODEL_URL || defaultModelUrl;
const usesDefaultModel = modelUrl.replace(/\/$/, '') === defaultModelUrl.slice(0, -1);

/** Trained on both the neck tilts and the forward reach; each exercise reads its own classes. */
const neckAndArmsModelUrl = 'https://teachablemachine.withgoogle.com/models/c6nyiNUz6/';

export const stretchExercises: readonly StretchExercise[] = [
  {
    kind: 'shoulder-cross-body',
    title: '어깨 가로 스트레칭',
    summary: '팔을 가슴 앞으로 당겨 어깨를 풀어요.',
    description: '한쪽 팔을 가슴 앞으로 가볍게 뻗고 반대쪽 팔로 받쳐 주세요. 왼팔부터 시작해요.',
    poses: [
      {
        id: 'left',
        name: '왼팔',
        guidance: '왼팔을 가슴 앞으로 뻗고 오른팔로 가볍게 받쳐 주세요.',
      },
      {
        id: 'right',
        name: '오른팔',
        guidance: '오른팔을 가슴 앞으로 뻗고 왼팔로 가볍게 받쳐 주세요.',
      },
    ],
    modelUrl,
    labels: {
      left: process.env.NEXT_PUBLIC_STRETCH_POSE_LEFT_LABEL ?? (usesDefaultModel ? 'left' : ''),
      right: process.env.NEXT_PUBLIC_STRETCH_POSE_RIGHT_LABEL ?? (usesDefaultModel ? 'right' : ''),
      neutral:
        process.env.NEXT_PUBLIC_STRETCH_POSE_NEUTRAL_LABEL ?? (usesDefaultModel ? 'default' : ''),
    },
    flipInput: process.env.NEXT_PUBLIC_STRETCH_POSE_FLIP_INPUT !== 'false',
  },
  {
    kind: 'upper-body-stretch',
    title: '상체 스트레칭',
    summary: '옆구리를 늘리고 기지개를 켜요.',
    description:
      '한 팔을 머리 위로 들고 상체를 왼쪽, 오른쪽으로 기울인 다음 기지개를 켜요. 자세마다 10초씩 유지해 주세요.',
    poses: [
      {
        id: 'left',
        name: '왼쪽 기울이기',
        guidance: '한 팔을 머리 위로 들고 상체를 왼쪽으로 기울여 주세요.',
      },
      {
        id: 'right',
        name: '오른쪽 기울이기',
        guidance: '한 팔을 머리 위로 들고 상체를 오른쪽으로 기울여 주세요.',
      },
      {
        id: 'overhead',
        name: '기지개',
        guidance: '두 팔을 머리 위로 올려 기지개를 켜 주세요.',
      },
    ],
    modelUrl: 'https://teachablemachine.withgoogle.com/models/6bsJ_qewy/',
    // The model's fifth class, '없음' (nobody in view), never counts toward a pose.
    labels: { left: '왼쪽', right: '오른쪽', overhead: '기지개', neutral: '기본' },
    flipInput: true,
  },
  {
    kind: 'neck-stretch',
    title: '목 스트레칭',
    summary: '목을 양옆으로 기울여 풀어요.',
    description:
      '어깨는 그대로 두고 고개만 왼쪽, 오른쪽으로 천천히 기울여요. 아프지 않은 만큼만 10초씩 유지해 주세요.',
    poses: [
      {
        id: 'left',
        name: '왼쪽 기울이기',
        guidance: '정면을 보고 왼쪽 귀를 왼쪽 어깨 쪽으로 기울여 주세요.',
      },
      {
        id: 'right',
        name: '오른쪽 기울이기',
        guidance: '정면을 보고 오른쪽 귀를 오른쪽 어깨 쪽으로 기울여 주세요.',
      },
    ],
    modelUrl: neckAndArmsModelUrl,
    labels: { left: '목왼쪽', right: '목오른쪽', neutral: '기본' },
    flipInput: true,
    skipBodyCheck: true,
  },
  {
    kind: 'arms-forward-stretch',
    title: '팔 앞으로 뻗기',
    summary: '두 팔을 쭉 뻗어 등과 어깨를 풀어요.',
    description:
      '카메라를 정면으로 보고 두 팔을 어깨 높이로 앞으로 쭉 뻗어 10초 동안 유지해 주세요.',
    poses: [
      {
        id: 'forward',
        name: '팔 앞으로 뻗기',
        guidance: '두 팔을 어깨 높이에서 카메라 쪽으로 쭉 뻗어 주세요.',
      },
    ],
    modelUrl: neckAndArmsModelUrl,
    labels: { forward: '앞으로', neutral: '기본' },
    flipInput: true,
    skipBodyCheck: true,
  },
];

export function resolvePoseLabels(
  exercise: Pick<StretchExercise, 'modelUrl' | 'labels'>,
  metadataLabels: readonly unknown[],
): PoseLabels | null {
  const { labels } = exercise;
  const originalModel = exercise.modelUrl.replace(/\/$/, '') === defaultModelUrl.slice(0, -1);
  const neutral =
    originalModel && labels.neutral === 'default' && !metadataLabels.includes('default')
      ? 'defalt'
      : labels.neutral;
  const resolved = { ...labels, neutral };
  const expected = Object.values(resolved);
  if (
    !expected.every((label) => label.trim() !== '' && metadataLabels.includes(label)) ||
    new Set(expected).size !== expected.length ||
    new Set(metadataLabels).size !== metadataLabels.length ||
    !metadataLabels.every((label) => typeof label === 'string' && label.trim() !== '')
  )
    return null;
  return resolved;
}
