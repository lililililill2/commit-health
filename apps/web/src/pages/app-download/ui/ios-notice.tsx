'use client';

import { useSyncExternalStore } from 'react';

const subscribe = () => () => {};
const isIos = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  // iPadOS reports a Mac user agent but supports touch.
  (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1);

export function IosNotice() {
  const ios = useSyncExternalStore(subscribe, isIos, () => false);
  if (!ios) return null;
  return (
    <p role="status" className="mt-6 rounded-lg border border-[#d9b36b] p-4 text-sm text-[#8a5a00]">
      지금은 안드로이드만 지원해요. 아이폰에서는 설치할 수 없어요.
    </p>
  );
}
