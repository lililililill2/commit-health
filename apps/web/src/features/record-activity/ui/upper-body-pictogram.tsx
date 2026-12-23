import { cn } from '@/shared/lib';
import type { StretchPose } from '../model/stretch-progress';

const labels: Partial<Record<StretchPose, string>> = {
  left: '한 팔을 머리 위로 들고 상체를 왼쪽으로 기울인 자세',
  right: '한 팔을 머리 위로 들고 상체를 오른쪽으로 기울인 자세',
  overhead: '두 팔을 머리 위로 올려 기지개를 켠 자세',
};

const arm = { fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

/**
 * The upper body stretches in the style of StretchPictogram, also drawn like the mirrored camera
 * preview: leaning left leans to the screen's left. Raised arms are blue.
 */
export function UpperBodyPictogram({ pose, className }: { pose: StretchPose; className?: string }) {
  return (
    <svg
      viewBox="0 0 120 120"
      role="img"
      aria-label={labels[pose]}
      className={cn('shrink-0', className)}
    >
      {pose === 'overhead' ? (
        <>
          <circle cx="60" cy="38" r="11" fill="#c9d8de" />
          <path d="M41 58 Q60 52 79 58 L75 108 Q60 112 45 108 Z" fill="#c9d8de" />
          <path d="M43 61 L37 34 L57 14" stroke="#397ea9" strokeWidth="9" {...arm} />
          <path d="M77 61 L83 34 L63 14" stroke="#397ea9" strokeWidth="9" {...arm} />
        </>
      ) : (
        <g transform={pose === 'right' ? 'translate(120 0) scale(-1 1)' : undefined}>
          <g transform="translate(8 6) rotate(-24 60 98)">
            <circle cx="60" cy="24" r="11" fill="#c9d8de" />
            <path d="M41 44 Q60 38 79 44 L75 98 Q60 102 45 98 Z" fill="#c9d8de" />
            {/* Lower arm rests on the hip; the other one reaches up and over the head. */}
            <path d="M43 47 L31 68 L46 84" stroke="#7d97a3" strokeWidth="8" {...arm} />
            <path d="M77 47 L83 20 L58 4" stroke="#397ea9" strokeWidth="9" {...arm} />
          </g>
        </g>
      )}
    </svg>
  );
}
