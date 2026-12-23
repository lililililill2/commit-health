'use client';

import Link from 'next/link';

import { useFriendRoom } from '@/entities/friend';
import { useSession } from '@/entities/session';
import { FriendRoomStage } from '@/widgets/friend-room';
import { RoomBackdrop } from '@/widgets/room-backdrop';

export function FriendRoomPage({ friendshipId }: { friendshipId: string }) {
  const session = useSession();
  const room = useFriendRoom(session.data?.user.id, friendshipId);

  if (room.data) return <FriendRoomStage room={room.data} />;
  const missing = (room.error as { response?: { status?: number } } | null)?.response?.status;

  return (
    <main className="relative isolate mx-auto w-full max-w-6xl">
      <RoomBackdrop />
      <Link
        href="/friends"
        className="inline-flex min-h-11 cursor-pointer items-center text-sm text-[#4a5f69] transition-colors hover:text-[#397ea9] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#397ea9]"
      >
        ← 친구 목록
      </Link>
      {room.isError ? (
        <p role="alert" className="mt-8 text-sm text-[#9a3324]">
          {missing === 404 ? (
            '친구를 찾지 못했어요. 친구가 끊겼을 수 있어요.'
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
          친구의 방으로 가는 중…
        </p>
      )}
    </main>
  );
}
