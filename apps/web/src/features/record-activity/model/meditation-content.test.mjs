import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MEDITATION_MINIMUM_SECONDS,
  MEDITATION_SCRIPT,
  MEDITATION_THEMES,
  LEAD_IN_SECONDS,
  lineIndexAt,
  scheduleScript,
} from './meditation-content.ts';
import { pickKoreanVoice } from './speech.ts';
import { brownNoise, seamlessLoop } from './ambient.ts';

test('each line waits for the previous one to be read and its pause', () => {
  const { lines, totalSeconds } = scheduleScript([
    { text: 'abcdefghij', pause: 3 },
    { text: '다음', pause: 2 },
  ]);
  assert.deepEqual(
    lines.map((line) => line.at - LEAD_IN_SECONDS),
    [0, 5],
  );
  assert.equal(totalSeconds - LEAD_IN_SECONDS, 8);
});

test('a recorded line waits for its recording instead of the estimate', () => {
  const { lines, totalSeconds } = scheduleScript(
    [
      { text: 'abcdefghij', pause: 3 },
      { text: '다음', pause: 2 },
    ],
    [{ text: 'abcdefghij', file: '/a.mp3', seconds: 6.2 }],
  );
  assert.deepEqual(
    lines.map(({ at, ...line }) => ({ ...line, at: at - LEAD_IN_SECONDS })),
    [
      { text: 'abcdefghij', file: '/a.mp3', at: 0 },
      { text: '다음', file: null, at: 10 },
    ],
  );
  assert.equal(totalSeconds - LEAD_IN_SECONDS, 13);
});

test('every theme runs past the minimum, so finishing it always records', () => {
  assert.ok(MEDITATION_THEMES.length >= 3);
  assert.equal(new Set(MEDITATION_THEMES.map((theme) => theme.id)).size, MEDITATION_THEMES.length);
  for (const theme of MEDITATION_THEMES) {
    const { lines, totalSeconds } = scheduleScript(theme.script);
    assert.ok(totalSeconds > MEDITATION_MINIMUM_SECONDS + 30, theme.id);
    assert.ok(lines.at(-1).at > MEDITATION_MINIMUM_SECONDS, theme.id);
  }
});

test('finds the line showing at a moment, after a quiet start', () => {
  const { lines } = scheduleScript(MEDITATION_SCRIPT);
  assert.equal(lineIndexAt(lines, 0), -1, 'nothing is said during the quiet start');
  assert.equal(lineIndexAt(lines, LEAD_IN_SECONDS), 0);
  assert.equal(lineIndexAt(lines, lines[3].at - 1), 2);
  assert.equal(lineIndexAt(lines, lines[3].at), 3);
  assert.equal(lineIndexAt(lines, 10_000), lines.length - 1);
});

test('prefers a natural Korean voice and ignores other languages', () => {
  const voice = (name, lang, localService = true) => ({ name, lang, localService });
  assert.equal(pickKoreanVoice([voice('Samantha', 'en-US')]), null);
  assert.equal(
    pickKoreanVoice([
      voice('Microsoft Heami', 'ko-KR'),
      voice('Microsoft SunHi Online (Natural)', 'ko-KR', false),
      voice('Google US English', 'en-US'),
    ]).name,
    'Microsoft SunHi Online (Natural)',
  );
  assert.equal(
    pickKoreanVoice([voice('Yuna', 'ko_KR'), voice('Google 한국의', 'ko-KR')]).name,
    'Google 한국의',
  );
});

test('the background noise loops without a jump at the seam', () => {
  let seed = 1;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const noise = brownNoise(48_000 + 4_800, random);
  const loop = seamlessLoop(noise, 4_800);
  assert.equal(loop.length, 48_000);
  const steps = [];
  for (let index = 1; index < loop.length; index++)
    steps.push(Math.abs(loop[index] - loop[index - 1]));
  const seam = Math.abs(loop[0] - loop.at(-1));
  assert.ok(seam <= Math.max(...steps), `seam ${seam} is no larger than any step inside the loop`);
});
