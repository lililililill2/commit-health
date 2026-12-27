'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRef, useState, useSyncExternalStore } from 'react';

import { useFriends } from '@/entities/friend';
import { useProfile } from '@/entities/profile';
import { useSession } from '@/entities/session';
import {
  AddFriendDialog,
  FriendCard,
  FriendDetail,
  FriendsSummary,
  GiftButton,
  RequestsPanel,
} from '@/features/manage-friends';
import { FriendsTutorial, hasSeenTutorial, markTutorialSeen } from '@/features/room-tutorial';
import { PageSheet } from '@/shared/ui';

const chip =
  'flex items-center rounded-full bg-white shadow-[0_8px_12px_rgb(31_51_71/0.08)] transition-colors hover:bg-[#f5f9fa] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#397ea9]';
const card = 'rounded-[20px] bg-white shadow-[0_8px_24px_rgb(31_51_71/0.08)]';

const noSubscribe = () => () => undefined;

export function FriendsPage() {
  const session = useSession();
  const userId = session.data?.user.id;
  const overview = useFriends(userId);
  const profile = useProfile(userId).data;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const panel = useRef<HTMLElement>(null);

  const friends = overview.data?.friends ?? [];
  const received = overview.data?.received ?? [];
  // A friend removed elsewhere simply closes the panel.
  const selected = friends.find((friend) => friend.id === selectedId) ?? null;

  // First visit: the user's character explains the page. Stored per browser, like the room's.
  const seen = useSyncExternalStore(
    noSubscribe,
    () => !userId || hasSeenTutorial(window.localStorage, userId, 'friends'),
    () => true,
  );
  const [toured, setToured] = useState(false);
  const touring = !seen && !toured && Boolean(profile && overview.data);

  function select(id: string) {
    setSelectedId((current) => (current === id ? null : id));
    // On narrow screens the panel sits below the cards.
    requestAnimationFrame(() =>
      panel.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }),
    );
  }

  return (
    <>
      <main inert={touring} className="relative isolate mx-auto w-full max-w-280 pb-10">
        <PageSheet />
        <Link
          href="/"
          className={`${chip} min-h-11 w-fit gap-2 py-2.5 pr-4 pl-3 text-sm font-medium`}
        >
          <Image src="/friends/back.svg" alt="" width={18} height={18} />
          방으로
        </Link>

        <div className="mt-6 flex min-h-12 items-center justify-between gap-4">
          <h1 className="flex items-baseline gap-2.5 leading-[1.4]">
            <span className="text-2xl font-bold">친구</span>
            {overview.data && (
              <span className="text-[15px] font-medium text-[#6b7c85]">{friends.length}명</span>
            )}
          </h1>
          <div className="flex items-center gap-2.5">
            <Link
              href="/village"
              data-tour="village"
              className={`${chip} px-5 py-3 text-sm font-bold text-[#2f6f98]`}
            >
              이웃 마을
            </Link>
            <button
              type="button"
              data-tour="add"
              onClick={() => setAdding(true)}
              className="relative flex cursor-pointer items-center gap-2 rounded-full bg-[#397ea9] py-3 pr-5 pl-4.5 text-sm font-bold text-white shadow-[0_8px_24px_rgb(31_51_71/0.08)] transition-colors hover:bg-[#2f6f98] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#397ea9]"
            >
              <Image src="/friends/user-add.svg" alt="" width={16} height={16} />
              친구 추가
              {received.length > 0 && (
                <span
                  aria-label={`받은 요청 ${received.length}개`}
                  className="absolute -top-1.5 -right-1.5 flex size-5.5 items-center justify-center rounded-full border-2 border-white bg-[#c4473a] text-xs font-bold"
                >
                  {received.length}
                </span>
              )}
            </button>
          </div>
        </div>

        {!userId || overview.isPending ? (
          <p role="status" className={`${card} mt-7 p-10 text-center text-sm text-[#6b7c85]`}>
            친구 목록을 불러오는 중…
          </p>
        ) : overview.isError ? (
          <div role="alert" className={`${card} mt-7 p-10 text-center text-sm text-[#9a3324]`}>
            친구 목록을 불러오지 못했어요.{' '}
            <button type="button" onClick={() => void overview.refetch()} className="underline">
              다시 시도
            </button>
          </div>
        ) : (
          <div className="mt-7 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_356px]">
            {friends.length ? (
              <div className="flex flex-col gap-5">
                <FriendsSummary friends={friends} />
                <ul className="flex flex-col gap-3">
                  {friends.map((friend, i) => (
                    <li key={friend.id} data-tour={i ? undefined : 'friends'} className="relative">
                      <FriendCard
                        friend={friend}
                        selected={friend.id === selected?.id}
                        onSelect={() => select(friend.id)}
                        className="pr-17"
                      />
                      {userId && (
                        <GiftButton
                          userId={userId}
                          friend={friend}
                          className="absolute top-1/2 right-4 -translate-y-1/2"
                        />
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <div
                data-tour="friends"
                className={`${card} flex min-h-100 flex-col items-center justify-center gap-3 p-8 text-center lg:min-h-152`}
              >
                <span className="flex size-18 items-center justify-center rounded-full bg-[#eef6f8]">
                  <Image src="/friends/user-add-large.svg" alt="" width={31} height={31} />
                </span>
                <p className="text-lg font-bold">아직 친구가 없어요</p>
                <p className="text-sm leading-[1.4] text-[#6b7c85]">
                  이웃 마을을 걸으며 마음이 맞는 사람을 찾아보세요.
                </p>
                <Link
                  href="/village"
                  className="mt-2 rounded-[14px] bg-[#397ea9] px-5.5 py-3 text-sm font-bold text-white hover:bg-[#2f6f98] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#397ea9]"
                >
                  이웃 마을로 놀러 가기
                </Link>
                <button
                  type="button"
                  onClick={() => setAdding(true)}
                  className="cursor-pointer px-4 py-2 text-sm font-medium text-[#55656f] hover:text-[#397ea9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#397ea9]"
                >
                  닉네임으로 추가하기
                </button>
              </div>
            )}

            <aside
              ref={panel}
              data-tour="requests"
              aria-label={selected ? '친구 정보' : '친구 요청'}
              className={`${card} flex min-h-100 flex-col p-6 lg:sticky lg:top-6 lg:min-h-152`}
            >
              {selected ? (
                <FriendDetail
                  key={selected.id}
                  userId={userId}
                  friend={selected}
                  onClose={() => setSelectedId(null)}
                />
              ) : (
                <RequestsPanel
                  userId={userId}
                  received={received}
                  sent={overview.data.sent}
                  hasFriends={friends.length > 0}
                />
              )}
            </aside>
          </div>
        )}

        {userId && (
          <AddFriendDialog userId={userId} open={adding} onClose={() => setAdding(false)} />
        )}
      </main>
      {touring && userId && profile && (
        <FriendsTutorial
          name={profile.nickname}
          avatar={profile.avatar}
          hasFriends={friends.length > 0}
          onDone={() => {
            markTutorialSeen(window.localStorage, userId, 'friends');
            setToured(true);
          }}
        />
      )}
    </>
  );
}
