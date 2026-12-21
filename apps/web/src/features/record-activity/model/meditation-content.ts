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

/** Our own breathing and body-scan script. */
export const MEDITATION_SCRIPT: readonly ScriptLine[] = [
  { text: '방석에 편하게 앉았어요. 지금부터 잠시 쉬어 갈게요.', pause: 6 },
  { text: '등은 곧게 세우고, 어깨는 힘을 빼서 아래로 내려놓아요.', pause: 7 },
  { text: '괜찮다면 눈을 살며시 감아도 좋아요.', pause: 8 },
  { text: '코로 천천히 숨을 들이마셔요.', pause: 7 },
  { text: '입으로 길게 내쉬어요.', pause: 8 },
  { text: '한 번 더, 천천히 들이마시고.', pause: 7 },
  { text: '길게 내쉬어요.', pause: 9 },
  { text: '이제 호흡은 편한 속도로 그냥 두어요. 억지로 조절하지 않아도 괜찮아요.', pause: 9 },
  { text: '숨이 들어올 때 배가 부풀고, 나갈 때 가라앉는 걸 느껴 봐요.', pause: 10 },
  { text: '이제 주의를 발끝으로 옮겨요. 발이 바닥에 닿은 느낌을 살펴봐요.', pause: 9 },
  {
    text: '종아리와 무릎, 허벅지로 천천히 올라가요. 힘이 들어간 곳이 있다면 살짝 풀어 줘요.',
    pause: 10,
  },
  { text: '방석에 닿아 있는 몸의 무게를 느껴요. 몸을 방석에 맡겨요.', pause: 9 },
  { text: '배와 가슴으로 올라와요. 숨 쉴 때마다 오르내리는 움직임을 지켜봐요.', pause: 10 },
  {
    text: '등과 어깨를 살펴봐요. 오늘 쌓인 긴장이 있다면 내쉬는 숨에 같이 내보내요.',
    pause: 10,
  },
  { text: '팔을 따라 손끝까지 내려가요. 손이 따뜻한지, 시원한지 느껴 봐요.', pause: 10 },
  { text: '목과 턱, 눈썹 사이에 힘을 빼요. 얼굴 전체가 부드럽게 풀려요.', pause: 10 },
  { text: '이제 몸 전체를 한 번에 느껴 봐요. 머리부터 발끝까지, 그대로 괜찮아요.', pause: 10 },
  { text: '생각이 떠올라도 괜찮아요. 알아차리고 다시 호흡으로 돌아오면 돼요.', pause: 13 },
  { text: '숨이 들어오고 나가는 것만 느껴요.', pause: 13 },
  { text: '마지막으로 크게 한 번 들이마시고.', pause: 7 },
  { text: '천천히 내쉬어요.', pause: 8 },
  { text: '손가락과 발가락을 살짝 움직여 봐요.', pause: 8 },
  { text: '준비가 되면 천천히 눈을 떠요. 오늘도 잘했어요.', pause: 7 },
];

const SLEEP: readonly ScriptLine[] = [
  { text: '하루를 마무리할 시간이에요. 방석에 편하게 앉아요.', pause: 6 },
  { text: '오늘 있었던 일은 잠시 내려놓아도 괜찮아요.', pause: 7 },
  { text: '코로 천천히 숨을 들이마시고.', pause: 5 },
  { text: '입으로 길게 내쉬어요.', pause: 8 },
  { text: '내쉬는 숨을 들이마시는 숨보다 조금 더 길게 해 봐요.', pause: 9 },
  { text: '숨을 내쉴 때마다 몸이 조금씩 무거워진다고 상상해요.', pause: 9 },
  { text: '이마와 눈가에 힘을 풀어요.', pause: 8 },
  { text: '어깨가 아래로 천천히 내려앉아요.', pause: 8 },
  { text: '팔과 손이 따뜻하고 무거워져요.', pause: 9 },
  { text: '배가 숨에 맞춰 부드럽게 오르내려요.', pause: 9 },
  { text: '다리와 발끝까지 힘이 스르르 빠져나가요.', pause: 9 },
  { text: '오늘 하루 애쓴 나에게 고맙다고 말해 줘요.', pause: 10 },
  { text: '내일 할 일은 내일의 내가 할 거예요. 지금은 쉬기만 하면 돼요.', pause: 12 },
  { text: '넷을 세며 들이마시고.', pause: 5 },
  { text: '여섯을 세며 내쉬어요.', pause: 9 },
  { text: '한 번 더, 넷에 들이마시고.', pause: 5 },
  { text: '여섯에 내쉬어요.', pause: 12 },
  { text: '조용한 숨소리만 들어 봐요.', pause: 13 },
  { text: '이제 몸이 충분히 편안해졌어요.', pause: 6 },
  { text: '이 편안함을 그대로 안고 잠자리로 가요. 좋은 꿈 꿔요.', pause: 5 },
];

const FOCUS: readonly ScriptLine[] = [
  { text: '공부를 시작하기 전에 잠깐 마음을 모아 볼게요.', pause: 5 },
  { text: '허리를 곧게 세우고, 어깨는 편하게 내려요.', pause: 6 },
  { text: '크게 들이마시고.', pause: 4 },
  { text: '후, 하고 내쉬어요.', pause: 6 },
  { text: '지금 머릿속에 떠다니는 생각들을 하나씩 알아차려 봐요.', pause: 9 },
  { text: '해야 할 일, 걱정, 휴대폰 알림. 떠올라도 괜찮아요.', pause: 9 },
  { text: '그 생각들을 구름처럼 흘려보내고, 다시 숨으로 돌아와요.', pause: 10 },
  { text: '이제 숨을 하나부터 열까지 세어 볼게요. 들이쉬고 내쉬면 하나예요.', pause: 8 },
  { text: '세다가 놓쳐도 괜찮아요. 다시 하나부터 시작하면 돼요.', pause: 20 },
  { text: '딴생각으로 갔다가 돌아오는 것, 그게 바로 집중하는 연습이에요.', pause: 10 },
  { text: '이번에는 귀에 들리는 소리 하나에 주의를 기울여 봐요.', pause: 12 },
  { text: '이제 손끝으로 옮겨요. 손가락이 닿아 있는 느낌을 느껴요.', pause: 10 },
  { text: '주의가 한곳에 모이는 느낌, 이 느낌을 기억해 두세요.', pause: 9 },
  { text: '이번 공부에서 할 일 한 가지만 떠올려 봐요.', pause: 9 },
  { text: '그 일을 차분하게 해내는 내 모습을 그려 봐요.', pause: 10 },
  { text: '마지막으로 크게 들이마시고.', pause: 4 },
  { text: '힘 있게 내쉬어요.', pause: 5 },
  { text: '눈을 뜨고, 지금 이 마음 그대로 시작해 봐요.', pause: 4 },
];

const COMFORT: readonly ScriptLine[] = [
  { text: '마음이 무겁거나 복잡할 때 잠시 쉬어 가는 시간이에요.', pause: 5 },
  { text: '방석에 앉아 몸을 편하게 두어요.', pause: 6 },
  { text: '천천히 들이마시고, 길게 내쉬어요.', pause: 8 },
  { text: '지금 어떤 기분인지 살펴봐요. 이름을 붙이지 않아도 괜찮아요.', pause: 10 },
  { text: '그 기분이 몸 어디에 있는지 느껴 봐요. 가슴인지, 배인지, 어깨인지.', pause: 10 },
  { text: '그곳으로 숨을 보내 준다고 생각하며 들이마셔요.', pause: 7 },
  { text: '내쉬는 숨과 함께 조금 느슨하게 풀어 줘요.', pause: 9 },
  { text: '힘든 마음을 없애려고 하지 않아도 돼요. 그냥 곁에 있어 줘요.', pause: 10 },
  { text: '한 손을 가슴에 살며시 올려 봐요. 손의 따뜻함을 느껴요.', pause: 9 },
  { text: '마음속으로 이렇게 말해 봐요. 지금 많이 힘들구나.', pause: 8 },
  { text: '힘든 건 당연해. 누구나 그럴 때가 있어.', pause: 9 },
  { text: '나는 나에게 친절할 수 있어.', pause: 12 },
  { text: '다시 숨으로 돌아와요. 들이쉬고, 내쉬고.', pause: 10 },
  { text: '숨은 언제나 지금 여기에 있어요. 돌아올 곳이 되어 줘요.', pause: 12 },
  { text: '마음이 아주 조금이라도 가벼워졌다면 그걸로 충분해요.', pause: 8 },
  { text: '손을 내려놓고, 크게 한 번 숨을 쉬어요.', pause: 6 },
  { text: '준비가 되면 천천히 눈을 떠요. 오늘도 잘 버텼어요.', pause: 4 },
];

export interface MeditationTheme {
  id: string;
  title: string;
  summary: string;
  icon: string;
  script: readonly ScriptLine[];
}

/** The meditations to choose from; every script runs past the three-minute minimum. */
export const MEDITATION_THEMES: readonly MeditationTheme[] = [
  {
    id: 'body-scan',
    title: '호흡 · 바디스캔',
    summary: '발끝부터 머리까지 몸의 긴장을 풀어요',
    icon: '🌬️',
    script: MEDITATION_SCRIPT,
  },
  {
    id: 'sleep',
    title: '잠들기 전',
    summary: '하루를 내려놓고 몸을 편안하게 이완해요',
    icon: '🌙',
    script: SLEEP,
  },
  {
    id: 'focus',
    title: '공부 전 집중',
    summary: '숨을 세며 흩어진 생각을 한곳에 모아요',
    icon: '📚',
    script: FOCUS,
  },
  {
    id: 'comfort',
    title: '마음 다독이기',
    summary: '힘든 마음을 밀어내지 않고 다정하게 대해요',
    icon: '🤍',
    script: COMFORT,
  },
];

/** Quiet seconds before the first line: the character sits down and the background fades in. */
export const LEAD_IN_SECONDS = 8;

/** Reading speed allowed per character, so the next line waits for the voice to finish. */
export const SECONDS_PER_CHARACTER = 0.18;

/**
 * Gives every line a start time on the meditation clock, and the clock's end. A line with a
 * recorded voice waits for that recording; others allow an estimated reading time.
 */
export function scheduleScript(lines: readonly ScriptLine[], voice: readonly VoiceLine[] = []) {
  const recorded = new Map(voice.map((line) => [line.text, line]));
  const schedule: ScheduledLine[] = [];
  let at = LEAD_IN_SECONDS;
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
