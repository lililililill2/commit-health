import type { Metadata } from 'next';
import { Suspense } from 'react';

import { MyPage } from '@/pages/my-page';

export const metadata: Metadata = { title: '마이페이지 | Commit Health' };

export default function RecordsPage() {
  // MyPage reads `?view=` with useSearchParams, which needs a Suspense boundary.
  return (
    <Suspense>
      <MyPage />
    </Suspense>
  );
}
