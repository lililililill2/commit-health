import { cn } from '@/shared/lib';

/**
 * The cross-body shoulder stretch as a simple figure, drawn like the mirrored camera preview: the
 * person's left arm is on the screen's left. The stretched arm is blue and reaches across the
 * chest; the other arm, grey, holds it near the elbow.
 */
export function StretchPictogram({
  side,
  className,
}: {
  side: 'left' | 'right';
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 120 120"
      role="img"
      aria-label={
        side === 'left' ? '왼팔을 가슴 앞으로 뻗은 자세' : '오른팔을 가슴 앞으로 뻗은 자세'
      }
      className={cn('shrink-0', className)}
    >
      <g
        className="transition-transform duration-500 ease-out motion-reduce:transition-none"
        style={{ transformOrigin: '60px 60px', transform: side === 'right' ? 'scaleX(-1)' : '' }}
      >
        <circle cx="60" cy="22" r="11" fill="#c9d8de" />
        <path d="M41 42 Q60 36 79 42 L75 98 Q60 102 45 98 Z" fill="#c9d8de" />
        {/* Stretched arm: from the far shoulder straight across the chest. */}
        <path
          d="M42 46 L101 50"
          fill="none"
          stroke="#397ea9"
          strokeWidth="9"
          strokeLinecap="round"
        />
        {/* Supporting arm, drawn over it: elbow down, forearm hooked over the stretched arm. */}
        <path
          d="M78 45 L84 72 L66 44"
          fill="none"
          stroke="#7d97a3"
          strokeWidth="8"
          strokeLinecap="round"
          strokeLinejoin="round"
          paintOrder="stroke"
        />
        <circle cx="65" cy="42" r="5" fill="#7d97a3" />
      </g>
    </svg>
  );
}
