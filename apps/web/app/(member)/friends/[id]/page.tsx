import type { Metadata } from 'next';

import { FriendRoomPage } from '@/pages/friend-room';

export const metadata: Metadata = { title: '친구의 방 | Commit Health' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <FriendRoomPage friendshipId={id} />;
}
