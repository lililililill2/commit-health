'use client';

import { useEffect, useRef, useState } from 'react';

import type { Avatar } from '@/entities/profile';

import { friendsTutorialSteps } from '../model/tutorial';
import { TutorialDialogue } from './tutorial-dialogue';

/** Space between the light and the part of the page it shows. */
const MARGIN = 8;

/** The first visit to the friends page: everything dims except the part being explained. */
export function FriendsTutorial({
  name,
  avatar,
  hasFriends,
  onDone,
}: {
  name: string;
  avatar: Avatar;
  hasFriends: boolean;
  onDone: () => void;
}) {
  const [index, setIndex] = useState(0);
  const light = useRef<HTMLDivElement>(null);
  const steps = friendsTutorialSteps(hasFriends);
  const step = steps[index];
  const { target } = step;

  useEffect(() => {
    const part = target && document.querySelector<HTMLElement>(`[data-tour="${target}"]`);
    part?.scrollIntoView({ block: 'nearest' });
    const place = () => {
      const style = light.current?.style;
      if (!style) return;
      const box = part?.getBoundingClientRect();
      // Without a part the light closes and the whole page is dim.
      style.left = `${box ? box.left - MARGIN : window.innerWidth / 2}px`;
      style.top = `${box ? box.top - MARGIN : window.innerHeight / 2}px`;
      style.width = `${box ? box.width + MARGIN * 2 : 0}px`;
      style.height = `${box ? box.height + MARGIN * 2 : 0}px`;
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, { passive: true });
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place);
    };
  }, [target]);

  return (
    <div className="fixed inset-0 z-50 overflow-hidden">
      <div
        ref={light}
        aria-hidden="true"
        className="absolute rounded-[26px] shadow-[0_0_0_200vmax_rgb(31_51_71/0.42)] motion-safe:transition-all motion-safe:duration-300"
      />
      <TutorialDialogue
        label="친구 화면 사용법 안내"
        name={name}
        avatar={avatar}
        step={step}
        index={index}
        total={steps.length}
        onNext={() => (index + 1 < steps.length ? setIndex(index + 1) : onDone())}
        onSkip={onDone}
      />
    </div>
  );
}
