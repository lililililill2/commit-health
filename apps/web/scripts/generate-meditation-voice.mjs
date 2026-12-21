// Generates one MP3 per meditation line for each voice with Google Cloud Text-to-Speech, plus
// a manifest the app reads for each line's length. Run once after changing the script:
//   export GOOGLE_TTS_API_KEY='...'; pnpm --filter @commit-health/web voice:meditation
// To compare candidate voices first (writes voice-samples/, not used by the app):
//   pnpm --filter @commit-health/web voice:meditation --samples
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import {
  MEDITATION_SCRIPT,
  MEDITATION_THEMES,
} from '../src/features/record-activity/model/meditation-content.ts';

const key = process.env.GOOGLE_TTS_API_KEY;
const CALM =
  '명상을 안내하는 사람처럼 아주 차분하고 따뜻하게, 조금 낮은 목소리로 천천히 말해 주세요. 쉼표와 마침표에서 여유 있게 쉬어 주세요.';
/** Candidate voices; Gemini voices take a spoken-style prompt. */
const CANDIDATES = {
  'neural2-a': { name: 'ko-KR-Neural2-A' },
  'neural2-c': { name: 'ko-KR-Neural2-C' },
  'chirp3-aoede': { name: 'ko-KR-Chirp3-HD-Aoede' },
  'chirp3-kore': { name: 'ko-KR-Chirp3-HD-Kore' },
  'chirp3-leda': { name: 'ko-KR-Chirp3-HD-Leda' },
  'chirp3-charon': { name: 'ko-KR-Chirp3-HD-Charon' },
  'chirp3-fenrir': { name: 'ko-KR-Chirp3-HD-Fenrir' },
  'gemini-flash-kore': { name: 'Kore', model: 'gemini-2.5-flash-tts', prompt: CALM },
  'gemini-flash-aoede': { name: 'Aoede', model: 'gemini-2.5-flash-tts', prompt: CALM },
  'gemini-flash-charon': { name: 'Charon', model: 'gemini-2.5-flash-tts', prompt: CALM },
  'gemini-pro-kore': { name: 'Kore', model: 'gemini-2.5-pro-tts', prompt: CALM },
  'gemini-pro-charon': { name: 'Charon', model: 'gemini-2.5-pro-tts', prompt: CALM },
};
/** The voices the app offers, picked from the candidates. */
const VOICES = [{ id: 'leda', label: '안내 목소리', ...CANDIDATES['chirp3-leda'] }];
if (!key) {
  console.error('GOOGLE_TTS_API_KEY가 없어요. 터미널에서 키를 먼저 설정해 주세요.');
  process.exit(1);
}

const audioDir = fileURLToPath(new URL('../public/audio/meditation/', import.meta.url));
const manifest = fileURLToPath(
  new URL('../src/features/record-activity/model/meditation-voice.json', import.meta.url),
);

/** Length of an MP3 in seconds, from its frame headers. */
function mp3Seconds(bytes) {
  const rates = {
    1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
    2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
  };
  const sampleRates = {
    3: [44100, 48000, 32000],
    2: [22050, 24000, 16000],
    0: [11025, 12000, 8000],
  };
  let offset = 0;
  if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) {
    offset = 10 + ((bytes[6] << 21) | (bytes[7] << 14) | (bytes[8] << 7) | bytes[9]);
  }
  let seconds = 0;
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff || (bytes[offset + 1] & 0xe0) !== 0xe0) {
      offset += 1;
      continue;
    }
    const version = (bytes[offset + 1] >> 3) & 3;
    const bitrate = rates[version === 3 ? 1 : 2][(bytes[offset + 2] >> 4) & 15] * 1000;
    const sampleRate = sampleRates[version]?.[(bytes[offset + 2] >> 2) & 3];
    if (!bitrate || !sampleRate) {
      offset += 1;
      continue;
    }
    const padding = (bytes[offset + 2] >> 1) & 1;
    const samples = version === 3 ? 1152 : 576;
    seconds += samples / sampleRate;
    offset += Math.floor((samples / 8) * (bitrate / sampleRate)) + padding;
  }
  return Math.round(seconds * 100) / 100;
}

async function synthesize(text, voice) {
  const response = await fetch('https://texttospeech.googleapis.com/v1/text:synthesize', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key },
    body: JSON.stringify({
      input: voice.prompt ? { text, prompt: voice.prompt } : { text },
      voice: {
        languageCode: 'ko-KR',
        name: voice.name,
        ...(voice.model && { modelName: voice.model }),
      },
      // Gemini voices set their pace from the prompt.
      audioConfig: { audioEncoding: 'MP3', ...(!voice.model && { speakingRate: 0.78 }) },
    }),
  });
  if (!response.ok) {
    // Only the status and Google's message; the key is never printed.
    const body = await response.json().catch(() => ({}));
    throw new Error(`TTS 요청 실패 (${response.status}): ${body.error?.message ?? ''}`);
  }
  return Buffer.from((await response.json()).audioContent, 'base64');
}

if (process.argv.includes('--samples')) {
  const dir = fileURLToPath(new URL('../voice-samples/', import.meta.url));
  await mkdir(dir, { recursive: true });
  const text = [0, 3, 17].map((index) => MEDITATION_SCRIPT[index].text).join(' ');
  for (const [id, voice] of Object.entries(CANDIDATES)) {
    try {
      await writeFile(`${dir}${id}.mp3`, await synthesize(text, voice));
      console.log(`✓ ${id}`);
    } catch (error) {
      console.log(`✗ ${id}: ${error.message}`);
    }
  }
  console.log(`샘플 위치: ${dir}`);
  process.exit(0);
}

await rm(audioDir, { recursive: true, force: true });
// Every theme's lines, once each: a sentence shared by two themes is recorded once.
const texts = [
  ...new Set(MEDITATION_THEMES.flatMap((theme) => theme.script.map((line) => line.text))),
];
const voices = [];
for (const voice of VOICES) {
  await mkdir(`${audioDir}${voice.id}`, { recursive: true });
  const lines = [];
  for (const [index, text] of texts.entries()) {
    const file = `${voice.id}/line-${String(index + 1).padStart(3, '0')}.mp3`;
    const audio = await synthesize(text, voice);
    await writeFile(`${audioDir}${file}`, audio);
    lines.push({ text, file: `/audio/meditation/${file}`, seconds: mp3Seconds(audio) });
    console.log(`${voice.label} ${index + 1}/${texts.length} ${lines.at(-1).seconds}s`);
  }
  voices.push({ id: voice.id, label: voice.label, name: voice.name, lines });
}
await writeFile(manifest, `${JSON.stringify({ voices }, null, 2)}\n`);
console.log(`완료: ${MEDITATION_THEMES.length}개 주제, 문장 ${texts.length}개`);
