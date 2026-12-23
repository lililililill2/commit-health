import { cn } from '@/shared/lib';

/**
 * The neck stretch in the style of StretchPictogram, also drawn like the mirrored camera preview:
 * tilting left leans to the screen's left. Only the blue head and neck move.
 */
export function NeckPictogram({ side, className }: { side: 'left' | 'right'; className?: string }) {
  return (
    <svg
      viewBox="0 0 120 120"
      role="img"
      aria-label={side === 'left' ? '목을 왼쪽으로 기울인 자세' : '목을 오른쪽으로 기울인 자세'}
      className={cn('shrink-0', className)}
    >
      <g transform={side === 'right' ? 'translate(120 0) scale(-1 1)' : undefined}>
        <g transform="rotate(-32 60 64)">
          <path d="M60 64 L60 48" stroke="#397ea9" strokeWidth="9" strokeLinecap="round" />
          <ellipse cx="60" cy="31" rx="14" ry="17" fill="#397ea9" />
        </g>
        <path d="M34 72 Q60 58 86 72 L82 112 Q60 116 38 112 Z" fill="#c9d8de" />
        <path
          d="M34 75 L27 108 M86 75 L93 108"
          fill="none"
          stroke="#7d97a3"
          strokeWidth="8"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}
