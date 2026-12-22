'use client';

/* eslint-disable @next/next/no-img-element -- data URLs rendered in the browser */
import { useEffect, useState } from 'react';

import { avatarFace } from '../model/avatar-face';
import type { Avatar } from '../model/avatar-options';

/** The character's face in a circle; shows the fallback until the picture is ready. */
export function AvatarFace({
  avatar,
  className,
  fallback,
}: {
  avatar: Avatar | null | undefined;
  className?: string;
  fallback?: React.ReactNode;
}) {
  const [face, setFace] = useState<{ avatar: Avatar; url: string }>();
  useEffect(() => {
    if (!avatar) return;
    let active = true;
    avatarFace(avatar).then(
      (url) => active && setFace({ avatar, url }),
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [avatar]);

  const url = face && face.avatar === avatar ? face.url : undefined;
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#d4e8ed] ${className ?? ''}`}
    >
      {url ? <img src={url} alt="" className="size-full object-cover" /> : fallback}
    </span>
  );
}
