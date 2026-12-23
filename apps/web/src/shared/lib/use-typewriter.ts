'use client';

import { useEffect, useState } from 'react';

const LETTER_MS = 32;

/** Shows [text] one letter at a time, like a game's dialogue; skipped with reduced motion. */
export function useTypewriter(text: string) {
  const [shown, setShown] = useState(0);
  // Reset synchronously when the line changes so the old line never flashes in full.
  const [current, setCurrent] = useState(text);
  if (current !== text) {
    setCurrent(text);
    setShown(0);
  }
  const [instant] = useState(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  useEffect(() => {
    if (instant) return;
    const timer = window.setInterval(() => {
      setShown((count) => {
        if (count + 1 >= text.length) window.clearInterval(timer);
        return Math.min(count + 1, text.length);
      });
    }, LETTER_MS);
    return () => window.clearInterval(timer);
  }, [text, instant]);
  const count = instant ? text.length : shown;
  return {
    visible: text.slice(0, count),
    done: count >= text.length,
    finish: () => setShown(text.length),
  };
}
