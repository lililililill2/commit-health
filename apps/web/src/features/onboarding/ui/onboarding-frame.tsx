import Image from 'next/image';
import type { ReactNode } from 'react';

import { cn } from '@/shared/lib';
import { backdropCardClass } from '@/shared/ui';

import { ONBOARDING_STEPS } from '../model/onboarding-draft';

export const primaryButtonClass =
  'flex h-14 w-full cursor-pointer items-center justify-center rounded-[14px] bg-[#397ea9] text-base font-bold text-white transition-colors hover:bg-[#2f6c92] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#397ea9] disabled:cursor-not-allowed disabled:bg-[#c9d7db]';

/** Onboarding card: back button and progress, a title, the step body and its primary action. */
export function OnboardingFrame({
  step,
  title,
  description,
  onBack,
  wide = false,
  children,
  footer,
}: {
  step?: number;
  title: string;
  description?: string;
  onBack?: () => void;
  wide?: boolean;
  children?: ReactNode;
  footer: ReactNode;
}) {
  return (
    <section
      aria-labelledby="onboarding-title"
      className={cn(
        backdropCardClass,
        'flex flex-col gap-7 px-6 py-10 sm:px-12',
        wide ? 'max-w-240' : 'max-w-140',
      )}
    >
      {step !== undefined && (
        <div className="flex items-center gap-4">
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              aria-label="이전 단계"
              className="-m-2.5 cursor-pointer rounded-lg p-2.5 focus-visible:outline-2 focus-visible:outline-[#397ea9]"
            >
              <Image src="/onboarding/back.svg" alt="" width={24} height={24} />
            </button>
          ) : null}
          <div
            role="progressbar"
            aria-label="온보딩 진행"
            aria-valuemin={0}
            aria-valuemax={ONBOARDING_STEPS}
            aria-valuenow={step}
            className="h-1.5 flex-1 overflow-hidden rounded-[3px] bg-[#e3ecee]"
          >
            <div
              className="h-full rounded-[3px] bg-[#397ea9] transition-[width] duration-300 motion-reduce:transition-none"
              style={{ width: `${(step / ONBOARDING_STEPS) * 100}%` }}
            />
          </div>
          <p className="text-[13px] leading-none font-medium text-[#6d828b]">
            {step} / {ONBOARDING_STEPS}
          </p>
        </div>
      )}
      <div className="space-y-2">
        <h1 id="onboarding-title" className="text-[26px] leading-[1.35] font-bold text-[#1b2a31]">
          {title}
        </h1>
        {description && (
          <p className="text-[15px] leading-[1.55] break-keep text-[#4a5f69]">{description}</p>
        )}
      </div>
      {children}
      {footer}
    </section>
  );
}

/** Large selectable card used for the age group and daily count choices. */
export function ChoiceCard({
  title,
  caption,
  selected,
  onSelect,
}: {
  title: string;
  caption: string;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={cn(
        'flex h-26 flex-1 cursor-pointer flex-col gap-1 rounded-[14px] px-4 pt-4 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#397ea9]',
        selected ? 'border-2 border-[#397ea9] bg-[#f2f6f5]' : 'border border-[#d9e3e6] bg-white',
      )}
    >
      <span className="flex w-full items-center justify-between">
        <span className="text-base leading-[1.3] font-bold text-[#1b2a31]">{title}</span>
        <Image
          src={selected ? '/onboarding/check-on.svg' : '/onboarding/check-off.svg'}
          alt=""
          width={18}
          height={18}
        />
      </span>
      <span className="text-xs leading-[1.4] text-[#4a5f69]">{caption}</span>
    </button>
  );
}
