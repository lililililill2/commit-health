'use client';

import { useEffect } from 'react';

/** Says how to bring the controls back, then fades too; it stays focusable for the keyboard. */
export function QuietHint({ onLeave }: { onLeave: () => void }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onLeave();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onLeave]);

  return (
    <button
      type="button"
      autoFocus
      onClick={onLeave}
      className="animate-quiet-hint absolute bottom-10 left-1/2 -translate-x-1/2 cursor-pointer rounded-full bg-[#18203a]/55 px-5 py-2.5 text-sm font-medium whitespace-nowrap text-white backdrop-blur-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
    >
      화면을 누르면 돌아와요
    </button>
  );
}
