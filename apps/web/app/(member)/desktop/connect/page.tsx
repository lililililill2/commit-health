import type { Metadata } from 'next';

import { DesktopConnectPage } from '@/pages/desktop-connect';

export const metadata: Metadata = {
  title: '데스크톱 위젯 연결 | Commit Health',
  referrer: 'no-referrer',
};

const first = (value: string | string[] | undefined) =>
  typeof value === 'string' ? value : undefined;

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { port, challenge } = await searchParams;
  return <DesktopConnectPage port={first(port)} challenge={first(challenge)} />;
}
