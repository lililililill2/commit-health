import { cn } from '@/shared/lib';

/**
 * Both arms reaching forward, in the style of StretchPictogram. Drawn from the side, because arms
 * pointing at the viewer are hard to read from the front.
 */
export function ArmsForwardPictogram({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 120 120"
      role="img"
      aria-label="두 팔을 어깨 높이로 앞으로 뻗은 자세를 옆에서 본 모습"
      className={cn('shrink-0', className)}
    >
      <circle cx="39" cy="24" r="11" fill="#c9d8de" />
      <path d="M28 46 Q38 36 49 46 L49 98 Q38 102 28 98 Z" fill="#c9d8de" />
      <g fill="none" strokeLinecap="round">
        <path d="M43 47 L104 43" stroke="#7d97a3" strokeWidth="8" />
        <path d="M40 53 L104 53" stroke="#397ea9" strokeWidth="9" />
      </g>
    </svg>
  );
}
