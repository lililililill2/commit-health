import Image from 'next/image';
import type { ReactNode } from 'react';

/** Red error box with an icon, a bold title and one line of guidance. */
export function ErrorAlert({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div
      role="alert"
      className="flex w-full gap-3 rounded-xl border border-[#f0c7c0] bg-[#fdf0ee] px-4 py-3.5 leading-normal"
    >
      <Image src="/login/alert.svg" alt="" width={20} height={20} className="mt-0.5 shrink-0" />
      <div className="space-y-0.5">
        <p className="text-sm font-bold text-[#9a3324]">{title}</p>
        <p className="text-[13px] text-[#6b3a33]">{children}</p>
      </div>
    </div>
  );
}
