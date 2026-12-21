/** One spoken line of the guide and the silence that follows it, in seconds. */
export interface ScriptLine {
  text: string;
  pause: number;
}

export interface ScheduledLine {
  at: number;
  text: string;
  /** Pre-recorded voice for the line, when one was generated for this exact text. */
  file: string | null;
}

/** A generated voice file: see scripts/generate-meditation-voice.mjs. */
export interface VoiceLine {
  text: string;
  file: string;
  seconds: number;
}

/** Our own breathing and body-scan script, read aloud by the browser's voice. */
export const MEDITATION_SCRIPT: readonly ScriptLine[] = [
  { text: '방석에 편하게 앉았어요. 지금부터 잠시 쉬어 갈게요.', pause: 3 },
  { text: '등은 곧게 세우고, 어깨는 힘을 빼서 아래로 내려놓아요.', pause: 4 },
  { text: '괜찮다면 눈을 살며시 감아도 좋아요.', pause: 5 },
  { text: '코로 천천히 숨을 들이마셔요.', pause: 4 },
  { text: '입으로 길게 내쉬어요.', pause: 5 },
  { text: '한 번 더, 천천히 들이마시고.', pause: 4 },
  { text: '길게 내쉬어요.', pause: 6 },
  { text: '이제 호흡은 편한 속도로 그냥 두어요. 억지로 조절하지 않아도 괜찮아요.', pause: 6 },
  { text: '숨이 들어올 때 배가 부풀고, 나갈 때 가라앉는 걸 느껴 봐요.', pause: 7 },
  { text: '이제 주의를 발끝으로 옮겨요. 발이 바닥에 닿은 느낌을 살펴봐요.', pause: 6 },
  {
    text: '종아리와 무릎, 허벅지로 천천히 올라가요. 힘이 들어간 곳이 있다면 살짝 풀어 줘요.',
    pause: 7,
  },
  { text: '방석에 닿아 있는 몸의 무게를 느껴요. 몸을 방석에 맡겨요.', pause: 6 },
  { text: '배와 가슴으로 올라와요. 숨 쉴 때마다 오르내리는 움직임을 지켜봐요.', pause: 7 },
  {
    text: '등과 어깨를 살펴봐요. 오늘 쌓인 긴장이 있다면 내쉬는 숨에 같이 내보내요.',
    pause: 7,
  },
  { text: '팔을 따라 손끝까지 내려가요. 손이 따뜻한지, 시원한지 느껴 봐요.', pause: 7 },
  { text: '목과 턱, 눈썹 사이에 힘을 빼요. 얼굴 전체가 부드럽게 풀려요.', pause: 7 },
  { text: '이제 몸 전체를 한 번에 느껴 봐요. 머리부터 발끝까지, 그대로 괜찮아요.', pause: 7 },
  { text: '생각이 떠올라도 괜찮아요. 알아차리고 다시 호흡으로 돌아오면 돼요.', pause: 10 },
  { text: '숨이 들어오고 나가는 것만 느껴요.', pause: 10 },
  { text: '마지막으로 크게 한 번 들이마시고.', pause: 4 },
  { text: '천천히 내쉬어요.', pause: 5 },
  { text: '손가락과 발가락을 살짝 움직여 봐요.', pause: 5 },
  { text: '준비가 되면 천천히 눈을 떠요. 오늘도 잘했어요.', pause: 4 },
];

/** Reading speed allowed per character, so the next line waits for the voice to finish. */
export const SECONDS_PER_CHARACTER = 0.18;

/**
 * Gives every line a start time on the meditation clock, and the clock's end. A line with a
 * recorded voice waits for that recording; others allow an estimated reading time.
 */
export function scheduleScript(lines: readonly ScriptLine[], voice: readonly VoiceLine[] = []) {
  const recorded = new Map(voice.map((line) => [line.text, line]));
  const schedule: ScheduledLine[] = [];
  let at = 0;
  for (const line of lines) {
    const take = recorded.get(line.text);
    schedule.push({ at, text: line.text, file: take?.file ?? null });
    at +=
      Math.ceil(take ? take.seconds + 0.5 : line.text.length * SECONDS_PER_CHARACTER) + line.pause;
  }
  return { lines: schedule, totalSeconds: at };
}

/** Index of the line showing at `seconds`, or -1 before the first. */
export function lineIndexAt(lines: readonly ScheduledLine[], seconds: number) {
  return lines.findLastIndex((line) => line.at <= seconds);
}

export const MEDITATION_MINIMUM_SECONDS = 180;
