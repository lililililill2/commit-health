import type { ReactNode } from 'react';

import { RequireSession } from '@/features/auth';

export default function MemberLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-[linear-gradient(180deg,#f8fbfa,#dcebee)] px-6 py-8 text-[#1b2a31]">
      <RequireSession>{children}</RequireSession>
    </div>
  );
}
