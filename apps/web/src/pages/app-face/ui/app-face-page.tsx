'use client';

import { useEffect } from 'react';

import { avatarFace, readAvatar } from '@/entities/profile';

declare global {
  interface Window {
    /** Added by the Android app's hidden web view. */
    CommitHealth?: { onFace: (png: string) => void };
  }
}

/**
 * Draws one character's face for the Android app, so both show the same picture. The look comes
 * in the address fragment, which never reaches the server; an empty answer means it failed.
 */
export function AppFacePage() {
  useEffect(() => {
    const app = window.CommitHealth;
    if (!app) return;
    const draw = async () =>
      avatarFace(readAvatar(JSON.parse(decodeURIComponent(location.hash.slice(1)))));
    draw().then(
      (png) => app.onFace(png),
      () => app.onFace(''),
    );
  }, []);
  return null;
}
