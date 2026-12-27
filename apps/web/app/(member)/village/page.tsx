import type { Metadata } from 'next';

import { VillagePage } from '@/pages/village';

export const metadata: Metadata = { title: '이웃 마을 | Commit Health' };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ from?: string | string[]; town?: string | string[] }>;
}) {
  const { from, town } = await searchParams;
  return <VillagePage from={typeof from === 'string' ? from : null} town={Number(town) || 0} />;
}
