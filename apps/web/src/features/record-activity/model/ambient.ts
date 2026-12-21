/** Brown noise: a leaky random walk, softer and deeper than white noise (like distant surf). */
export function brownNoise(length: number, random: () => number = Math.random) {
  const data = new Float32Array(length);
  let last = 0;
  for (let index = 0; index < length; index++) {
    last = (last + 0.02 * (random() * 2 - 1)) / 1.02;
    data[index] = last * 3.5;
  }
  return data;
}

/**
 * Makes a clip loop without a click: its start is crossfaded with the part after the new end,
 * so the last sample flows into the first. The result is `fade` samples shorter.
 */
export function seamlessLoop(data: Float32Array, fade: number) {
  const length = data.length - fade;
  const loop = data.slice(0, length);
  for (let index = 0; index < fade; index++) {
    const mix = index / fade;
    loop[index] = data[index] * mix + data[length + index] * (1 - mix);
  }
  return loop;
}

const VOLUME = 0.09;
const LOOP_SECONDS = 12;
/** One slow swell every ~12 seconds, like waves. */
const SWELL_HZ = 0.08;

/** A quiet bed of filtered noise under the voice; built on first use. */
export function createAmbient() {
  let context: AudioContext | null = null;
  let master: GainNode | null = null;

  function build() {
    const audio = new AudioContext();
    const rate = audio.sampleRate;
    const fade = Math.floor(rate);
    const buffer = audio.createBuffer(2, rate * LOOP_SECONDS, rate);
    for (let channel = 0; channel < 2; channel++)
      buffer.copyToChannel(seamlessLoop(brownNoise(rate * LOOP_SECONDS + fade), fade), channel);
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = audio.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 800;
    const swell = audio.createGain();
    swell.gain.value = 0.7;
    const wave = audio.createOscillator();
    wave.frequency.value = SWELL_HZ;
    const depth = audio.createGain();
    depth.gain.value = 0.3;
    wave.connect(depth).connect(swell.gain);
    const out = audio.createGain();
    out.gain.value = 0;
    source.connect(filter).connect(swell).connect(out).connect(audio.destination);
    source.start();
    wave.start();
    context = audio;
    master = out;
  }

  return {
    /** Call from the start click so the browser lets the sound play. */
    prime() {
      if (typeof AudioContext === 'undefined') return;
      if (!context) build();
      void context?.resume();
    },
    /** Fades in over about three seconds. */
    play() {
      if (!context || !master) return;
      void context.resume();
      master.gain.setTargetAtTime(VOLUME, context.currentTime, 1.2);
    },
    /** Fades out. */
    stop() {
      if (!context || !master) return;
      master.gain.setTargetAtTime(0, context.currentTime, 0.4);
    },
  };
}
