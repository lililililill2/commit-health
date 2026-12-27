'use client';

import Link from 'next/link';

import { useVillage } from '@/entities/friend';
import { useProfile } from '@/entities/profile';
import { useSession } from '@/entities/session';
import { VillageStage } from '@/widgets/village-stage';

export function VillagePage({ from, town }: { from: string | null; town: number }) {
  const userId = useSession().data?.user.id;
  const profile = useProfile(userId);
  const village = useVillage(userId, town);

  // Wait for a fresh answer, so a request made elsewhere does not rebuild the village later.
  if (userId && profile.data && village.data && !village.isFetching)
    return (
      <VillageStage
        key={town}
        userId={userId}
        avatar={profile.data.avatar}
        village={village.data}
        startNickname={from}
      />
    );

  const failed = village.isError || profile.isError || profile.data === null;
  return (
    <main className="mx-auto w-full max-w-6xl">
      <Link
        href="/friends"
        className="inline-flex min-h-11 cursor-pointer items-center text-sm text-[#4a5f69] transition-colors hover:text-[#397ea9] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#397ea9]"
      >
        ← 친구 목록
      </Link>
      {failed ? (
        <p role="alert" className="mt-8 text-sm text-[#9a3324]">
          마을을 불러오지 못했어요.{' '}
          <button
            type="button"
            onClick={() => {
              void profile.refetch();
              void village.refetch();
            }}
            className="underline"
          >
            다시 시도
          </button>
        </p>
      ) : (
        <p role="status" className="mt-8 text-sm text-[#4a5f69]">
          마을로 가는 중…
        </p>
      )}
    </main>
  );
}
