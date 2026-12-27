import type { Metadata } from 'next';

import { VillagerRoomPage } from '@/pages/village';

export const metadata: Metadata = { title: '이웃의 방 | Commit Health' };

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ nickname: string }>;
  searchParams: Promise<{ town?: string | string[] }>;
}) {
  const { nickname } = await params;
  const { town } = await searchParams;
  return <VillagerRoomPage nickname={decodeURIComponent(nickname)} town={Number(town) || 0} />;
}
