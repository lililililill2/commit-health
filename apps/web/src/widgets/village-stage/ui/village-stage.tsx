'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';

import type { Village, Villager } from '@/entities/friend';
import type { Avatar } from '@/entities/profile';
import { VillageViewer, type VillagePerson } from '@/features/village-viewer';

import { NeighbourPanel } from './neighbour-panel';

/** A walk through the village where people who are not friends yet live. */
export function VillageStage({
  userId,
  avatar,
  village: { town, towns, villagers },
  startNickname,
}: {
  userId: string;
  avatar: Avatar;
  village: Village;
  /** Neighbour whose house the user just came out of. */
  startNickname: string | null;
}) {
  // Requests change a villager's status, never who lives here, so the village is built once.
  const [people] = useState<VillagePerson[]>(() =>
    villagers.map(({ nickname, avatar: parts }) => ({ nickname, avatar: parts as Avatar })),
  );
  const [startAt] = useState(() => people.findIndex((person) => person.nickname === startNickname));
  const [near, setNear] = useState(-1);
  const [open, setOpen] = useState<number | null>(null);
  const close = useCallback(() => setOpen(null), []);
  const neighbour = open === null ? undefined : findBy(villagers, people[open]);
  const nearby = people[near];

  useEffect(() => {
    if (open === null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, close]);

  return (
    <main
      aria-labelledby="village-heading"
      className="fixed inset-0 z-10 overflow-hidden bg-[linear-gradient(180deg,#9fd3ea_0%,#d6ebe6_34%)] text-[#1f2d3a]"
    >
      <h1 id="village-heading" className="sr-only">
        이웃 마을
      </h1>
      <div className="absolute inset-0">
        <VillageViewer
          people={people}
          avatar={avatar}
          startAt={startAt}
          underMap={
            towns > 1 && (
              <Link
                href={`/village?town=${(town + 1) % towns}`}
                className="flex min-h-11 items-center justify-center rounded-full bg-white/92 px-4 text-sm font-bold text-[#397ea9] shadow-[0_4px_12px_rgb(31_51_71/0.12)] transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#397ea9]"
              >
                다른 동네 가기 →
              </Link>
            )
          }
          open={open}
          onNear={setNear}
          onOpen={setOpen}
          onWalk={close}
        />
      </div>

      <div className="pointer-events-none absolute top-5 left-5 flex flex-col items-start gap-3 sm:top-7 sm:left-8">
        <Link
          href="/friends"
          className="pointer-events-auto inline-flex min-h-11 items-center rounded-full bg-white/80 px-4 text-sm font-medium text-[#1f2e3b] shadow-[0_4px_12px_rgb(31_51_71/0.08)] transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#397ea9]"
        >
          ← 친구 목록
        </Link>
        <div className="rounded-2xl bg-white/92 px-4 py-3 shadow-[0_8px_12px_rgb(31_51_71/0.1)]">
          <p className="text-[15px] font-bold">
            {towns > 1 ? `이웃 마을 ${town + 1}번지` : '이웃 마을'}
          </p>
          <p className="mt-0.5 text-[13px] text-[#55656f]">
            {people.length ? `이웃 ${people.length}명이 살고 있어요` : '아직 이사 온 이웃이 없어요'}
          </p>
        </div>
      </div>

      {neighbour && (
        <div className="absolute inset-y-0 right-8 flex items-center">
          <NeighbourPanel
            key={neighbour.nickname}
            userId={userId}
            town={town}
            villager={neighbour}
            onClose={close}
          />
        </div>
      )}

      {open === null && (
        <div className="pointer-events-none absolute inset-x-0 bottom-10 flex justify-center px-6">
          {nearby ? (
            <button
              type="button"
              onClick={() => setOpen(near)}
              className="pointer-events-auto flex cursor-pointer items-center gap-3 rounded-full bg-white py-2.5 pr-3 pl-5 text-[15px] font-bold shadow-[0_10px_28px_rgb(31_51_71/0.2)] transition-shadow focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#397ea9]"
            >
              똑똑, {nearby.nickname}님 집이에요
              <span className="flex items-center gap-2 rounded-full bg-[#397ea9] px-4 py-2 text-sm text-white">
                인사하기
                <kbd className="rounded-md bg-white/22 px-1.5 py-0.5 text-[11px]">Enter</kbd>
              </span>
            </button>
          ) : (
            <p className="rounded-full bg-white/85 px-5 py-2.5 text-center text-sm text-[#40525d] shadow-[0_4px_12px_rgb(31_51_71/0.08)]">
              방향키로 산책하고 Shift로 달려요. 궁금한 집이 보이면 문 앞에 서 보세요
            </p>
          )}
        </div>
      )}
    </main>
  );
}

const findBy = (villagers: Villager[], person: VillagePerson | undefined) =>
  villagers.find((villager) => villager.nickname === person?.nickname);
