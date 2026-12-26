import { HomePage } from '@/pages/home';

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { account } = await searchParams;
  return <HomePage account={account} />;
}
