interface VoiceLike {
  lang: string;
  name: string;
  localService: boolean;
}

/** Natural-sounding voices first (Edge "Online (Natural)", Chrome "Google"), then any Korean voice. */
export function pickKoreanVoice<T extends VoiceLike>(voices: readonly T[]): T | null {
  const korean = voices.filter((voice) =>
    voice.lang.replace('_', '-').toLowerCase().startsWith('ko'),
  );
  const score = (voice: T) =>
    (/natural|online/i.test(voice.name) ? 4 : 0) +
    (/google/i.test(voice.name) ? 2 : 0) +
    (voice.lang.toLowerCase() === 'ko-kr' ? 1 : 0);
  return korean.toSorted((a, b) => score(b) - score(a))[0] ?? null;
}

/**
 * Reads guide lines aloud. A line's pre-recorded file plays when there is one; otherwise, or
 * if it fails to play, the browser's built-in Korean voice reads it. With neither, it stays
 * silent and the subtitles carry the guide alone.
 */
export function createSpeaker({ recorded }: { recorded: boolean }) {
  const synth = typeof window === 'undefined' ? undefined : window.speechSynthesis;
  const audio = typeof window === 'undefined' ? undefined : new Audio();
  let voice: SpeechSynthesisVoice | null = null;
  const listeners = new Set<() => void>();
  const refresh = () => {
    voice = synth ? pickKoreanVoice(synth.getVoices()) : null;
    listeners.forEach((listener) => listener());
  };
  synth?.addEventListener('voiceschanged', refresh);
  refresh();

  function speak(text: string) {
    if (!synth || !voice) return;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.voice = voice;
    utterance.lang = voice.lang;
    utterance.rate = 0.9;
    synth.speak(utterance);
  }

  function stop() {
    synth?.cancel();
    if (audio && !audio.paused) audio.pause();
  }

  return {
    /** Whether anything will be heard; browser voices may arrive a moment after the page loads. */
    hasVoice: () => recorded || voice !== null,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    /** Call from the start click: some browsers only allow sound that began in a user gesture. */
    prime() {
      if (!synth) return;
      synth.cancel();
      const silent = new SpeechSynthesisUtterance(' ');
      silent.volume = 0;
      synth.speak(silent);
    },
    say(text: string, file: string | null) {
      stop();
      if (!file || !audio) return speak(text);
      audio.src = file;
      void audio.play().catch((error: unknown) => {
        // Interrupted by the next line or a pause: nothing to make up for.
        if (error instanceof DOMException && error.name === 'AbortError') return;
        if (audio.src.endsWith(file)) speak(text);
      });
    },
    stop,
  };
}

export type Speaker = ReturnType<typeof createSpeaker>;
