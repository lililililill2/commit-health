import Image from 'next/image';
import type { ReactNode } from 'react';

/** Look of the buttons and links at the end of a settings row. */
export const settingActionClass =
  'inline-flex h-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[#d9e3e6] bg-white px-5 text-sm font-bold text-[#2f6c92] transition-colors hover:bg-[#f2f7f8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#397ea9] disabled:cursor-default disabled:opacity-50';

/** One line of a settings card: an icon, what it is, and a button at the end. */
export function SettingRow({
  icon,
  title,
  children,
  action,
}: {
  icon: string;
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-center gap-4">
      <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-[#e8f3f7]">
        <Image src={icon} alt="" width={22} height={22} />
      </span>
      <div className="min-w-0 flex-1 space-y-1">
        <h3 className="text-[15px] font-bold">{title}</h3>
        <div className="text-[13px] leading-normal break-keep text-[#55656f]">{children}</div>
      </div>
      {action}
    </div>
  );
}
