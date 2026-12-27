'use client';

import Link from 'next/link';

import { useVillagerRoom } from '@/entities/friend';
import { useSession } from '@/entities/session';
import { FriendRoomStage } from '@/widgets/friend-room';

export function VillagerRoomPage({ nickname, town }: { nickname: string; town: number }) {
  const userId = useSession().data?.user.id;
  const room = useVillagerRoom(userId, nickname);
  // Going back puts the user in front of the house they just left.
  const back = {
    href: `/village?town=${town}&from=${encodeURIComponent(nickname)}`,
    label: '마을로 돌아가기',
  };

  if (room.data) return <FriendRoomStage room={room.data} back={back} />;
  const missing = (room.error as { response?: { status?: number } } | null)?.response?.status;

  return (
    <main className="mx-auto w-full max-w-6xl">
      <Link
        href={back.href}
        className="inline-flex min-h-11 cursor-pointer items-center text-sm text-[#4a5f69] transition-colors hover:text-[#397ea9] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#397ea9]"
      >
        ← {back.label}
      </Link>
      {room.isError ? (
        <p role="alert" className="mt-8 text-sm text-[#9a3324]">
          {missing === 404 ? (
            '오늘은 마을에 없는 이웃이에요.'
          ) : (
            <>
              방을 불러오지 못했어요.{' '}
              <button type="button" onClick={() => void room.refetch()} className="underline">
                다시 시도
              </button>
            </>
          )}
        </p>
      ) : (
        <p role="status" className="mt-8 text-sm text-[#4a5f69]">
          이웃의 방으로 가는 중…
        </p>
      )}
    </main>
  );
}
