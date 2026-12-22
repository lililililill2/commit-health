/** How far the room has to turn (radians, any direction, summed over drags) to pass the rotate step. */
export const ROTATE_GOAL = Math.PI / 3;

/** What the user has to do before the character moves on; `null` means a click is enough. */
export type TutorialAction = 'rotate' | 'select' | null;

/** Keys are the room's record objects; the room decides what they are. */
export interface TutorialStep<Key extends string = string> {
  text: string;
  waitFor: TutorialAction;
  /** Record object the camera moves toward while this line is shown. */
  focus: Key | null;
}

export interface TutorialItem<Key extends string = string> {
  key: Key;
  title: string;
  object: string;
}

/** The character's lines for the first visit to the room. */
export function tutorialSteps<Key extends string>({
  target,
  firstTodo,
}: {
  /** Daily record target from the profile. */
  target: number;
  /** An object whose record is still missing today, to point at. */
  firstTodo: TutorialItem<Key> | null;
}): TutorialStep<Key>[] {
  return [
    {
      text: '안녕하세요! 오늘부터 이 방에서 같이 지내요. 방 쓰는 법을 짧게 알려 드릴게요.',
      waitFor: null,
      focus: null,
    },
    {
      text: '먼저 화면을 꾹 누른 채로 옆으로 끌어서 방을 둘러보세요.',
      waitFor: 'rotate',
      focus: null,
    },
    {
      text: firstTodo
        ? `이름표가 붙은 물건이 오늘 아직 안 한 기록이에요. 저기 ${firstTodo.object}에 '${firstTodo.title}' 이름표가 보이죠?`
        : '물건마다 기록이 하나씩 있어요. 이름표가 붙은 물건이 오늘 아직 안 한 기록이에요.',
      waitFor: null,
      focus: firstTodo?.key ?? null,
    },
    {
      text: `기록을 마치면 이름표가 체크 표시로 바뀌어요. 하루 목표는 ${target}개예요!`,
      waitFor: null,
      focus: null,
    },
    {
      text: '이제 이름표가 붙은 물건을 하나 눌러서 기록해 보세요!',
      waitFor: 'select',
      focus: null,
    },
    {
      // Shown after the record panel closes, so the lesson ends on a send-off.
      text: '잘했어요! 이렇게 하루에 하나씩 채워 가면 돼요. 기록이 쌓이면 저를 눌러서 같이 돌아봐요!',
      waitFor: null,
      focus: null,
    },
  ];
}

const doneKey = (userId: string) => `commit-health:room-tutorial:${userId}`;
const STEP_PREFIX = 'step:';

/** True once this user finished or skipped the tutorial in this browser. */
export function hasSeenTutorial(storage: Pick<Storage, 'getItem'>, userId: string) {
  try {
    return storage.getItem(doneKey(userId)) === 'done';
  } catch {
    // Storage can be blocked; showing the tutorial again is harmless.
    return false;
  }
}

/** The step to resume at after leaving the room mid-tutorial; 0 when there is nothing to resume. */
export function savedTutorialStep(storage: Pick<Storage, 'getItem'>, userId: string): number {
  try {
    const value = storage.getItem(doneKey(userId));
    if (!value?.startsWith(STEP_PREFIX)) return 0;
    const step = Number(value.slice(STEP_PREFIX.length));
    return Number.isInteger(step) && step > 0 ? step : 0;
  } catch {
    return 0;
  }
}

export function saveTutorialStep(storage: Pick<Storage, 'setItem'>, userId: string, step: number) {
  try {
    storage.setItem(doneKey(userId), `${STEP_PREFIX}${step}`);
  } catch {
    // Without storage the tutorial starts over, which is only a small annoyance.
  }
}

export function markTutorialSeen(storage: Pick<Storage, 'setItem'>, userId: string) {
  try {
    storage.setItem(doneKey(userId), 'done');
  } catch {
    // Without storage the tutorial simply shows again next time.
  }
}

/** Lets the tutorial show again, from the start, on the next visit to the room. */
export function resetTutorial(storage: Pick<Storage, 'removeItem'>, userId: string) {
  try {
    storage.removeItem(doneKey(userId));
  } catch {
    // Blocked storage never remembered it in the first place.
  }
}
