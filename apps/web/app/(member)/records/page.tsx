import type { Metadata } from 'next';

import { MyPage } from '@/pages/my-page';

export const metadata: Metadata = { title: '마이페이지 | Commit Health' };

export default function RecordsPage() {
  return <MyPage />;
}
