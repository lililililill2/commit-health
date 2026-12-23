'use client';

import { useRef } from 'react';

import { cn } from '@/shared/lib';
import { stretchExercises, type StretchExercise } from '../model/stretch-config';
import { DIRECTION_MS } from '../model/stretch-progress';
import { useStretching } from '../model/use-stretching';
import { StretchPictogram } from './stretch-pictogram';

const panel = 'rounded-xl border border-[#d9e3e6] bg-[#f2f6f5] p-5 sm:p-6';
/** While the camera runs inside the side panel, the card steps aside so the video can fill it. */
const cameraPanel =
  'wide-camera:rounded-xl wide-camera:border wide-camera:border-[#d9e3e6] wide-camera:bg-[#f2f6f5] wide-camera:p-6';
const button =
  'inline-flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-[#d9e3e6] px-4 py-2 text-sm hover:bg-[#e8f0f2] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#397ea9] disabled:cursor-default disabled:opacity-50';

function StretchExercisePanel({ exercise }: { exercise: StretchExercise }) {
  const video = useRef<HTMLVideoElement>(null);
  const { status, progress, message, start, retry, stop } = useStretching();
  const usingCamera = status === 'loading' || status === 'running';
  const direction = progress?.direction ?? 'left';
  const elapsed = (direction === 'left' ? progress?.leftMs : progress?.rightMs) ?? 0;
  const confidence = Math.floor((progress?.confidence ?? 0) * 1_000) / 10;
  const guidance =
    progress?.signal === 'paused'
      ? '카메라 연결이나 탭 상태를 확인해 주세요. 영상이 돌아오면 이어서 진행해요.'
      : progress?.signal === 'no-person'
        ? '카메라 안에 얼굴과 양쪽 어깨가 보이도록 맞춰 주세요.'
        : progress?.signal === 'counting'
          ? '지금 자세를 유지해 주세요.'
          : progress?.signal === 'stabilizing'
            ? '자세를 확인하고 있어요.'
            : progress?.signal === 'switch'
              ? '왼쪽 완료. 이제 오른쪽으로 바꿔 주세요.'
              : exercise.guidance[direction];

  if (status === 'complete') {
    return (
      <section className={cn(panel, 'space-y-4')} aria-labelledby="stretch-complete-title">
        <p role="status" className="text-sm text-[#2f7d57]">
          ✓ 오늘의 기록에 저장했어요.
        </p>
        <h2 id="stretch-complete-title" className="text-xl font-medium">
          스트레칭 완료
        </h2>
        <p className="text-sm text-[#4a5f69]">{exercise.title} · 왼쪽 10초 · 오른쪽 10초</p>
      </section>
    );
  }

  return (
    <section
      className={cn(usingCamera ? cameraPanel : panel, 'space-y-4')}
      aria-labelledby="stretch-exercise-title"
    >
      <h2 id="stretch-exercise-title" className="text-lg font-medium">
        {exercise.title}
      </h2>
      <p
        className={cn(
          'text-sm leading-6 text-[#4a5f69]',
          usingCamera && 'hidden wide-camera:block',
        )}
      >
        {exercise.description}
      </p>
      <div className={cn('gap-5', usingCamera ? 'grid' : 'hidden')}>
        {/* The preview fills the side panel almost to its edges. On wide screens it leaves the narrow side panel for the free space to its
            left, in a window styled like the panel: the panel is the nearest positioned box, so
            the window slides in with it and is not clipped by the panel's scrolling body. */}
        <div className="-mx-3 sm:-mx-6 wide-camera:mx-0 wide-camera:absolute wide-camera:top-1/2 wide-camera:right-[calc(100%+1.5rem)] wide-camera:w-[min(calc(100vw-520px-6rem),calc(100vh-10rem),860px)] wide-camera:-translate-y-1/2 wide-camera:space-y-3 wide-camera:rounded-[28px] wide-camera:border wide-camera:border-white/80 wide-camera:bg-gradient-to-b wide-camera:from-white/85 wide-camera:to-white/95 wide-camera:p-4 wide-camera:shadow-[0_12px_48px_rgb(57_126_169/0.2),inset_0_1px_0_rgb(255_255_255/0.95)]">
          <div className="hidden items-center justify-between gap-3 px-1 wide-camera:flex">
            <p className="flex items-center gap-2 text-sm font-bold text-[#1f2d3a]">
              <span
                aria-hidden="true"
                className={cn(
                  'size-2 rounded-full',
                  status === 'running' ? 'animate-pulse bg-[#d9534f]' : 'bg-[#9fb3bd]',
                )}
              />
              카메라
            </p>
            <p className="text-xs text-[#55656f]">영상은 기기에서만 분석해요</p>
          </div>
          <div className="relative">
            <video
              ref={video}
              muted
              playsInline
              aria-label="카메라 미리보기"
              className={cn(
                'aspect-square w-full rounded-2xl bg-black object-cover',
                exercise.flipInput && '-scale-x-100',
              )}
            />
            {/* The moves to copy, shown while the pose model loads and faded out once it runs. */}
            <div
              aria-hidden={status !== 'loading'}
              className={cn(
                'pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-2xl bg-[#f2f6f5]/92 transition-opacity duration-700 ease-out motion-reduce:transition-none starting:opacity-0',
                status === 'loading' ? 'opacity-100' : 'opacity-0',
              )}
            >
              <p className="text-sm font-bold text-[#1f2d3a]">이렇게 따라 해요</p>
              <div className="flex gap-3 sm:gap-6">
                {(['left', 'right'] as const).map((side, index) => (
                  <figure key={side} className="flex flex-col items-center gap-1">
                    <StretchPictogram side={side} className="size-28 sm:size-40" />
                    <figcaption className="text-sm text-[#4a5f69]">
                      {index + 1}. {side === 'left' ? '왼팔' : '오른팔'} 10초
                    </figcaption>
                  </figure>
                ))}
              </div>
              <p className="text-xs text-[#55656f]">자세 인식 모델을 준비하는 중…</p>
            </div>
            {status === 'running' && (
              <p
                aria-hidden="true"
                className="absolute top-3 left-3 flex items-center gap-2 rounded-full bg-[#1f2d3a]/70 px-3.5 py-1.5 text-sm font-bold text-white backdrop-blur"
              >
                {direction === 'left' ? '왼팔' : '오른팔'}
                <span className="tabular-nums">
                  {Math.ceil((DIRECTION_MS - elapsed) / 1_000)}초
                </span>
              </p>
            )}
          </div>
        </div>
        {status === 'running' && (
          <div className="space-y-4">
            <p role="status" className="text-sm text-[#2f6c92]">
              {direction === 'left' ? '왼쪽 진행 중' : '왼쪽 완료 · 오른쪽 진행 중'}
            </p>
            <div className="space-y-2">
              <p className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                <span>
                  남은 시간{' '}
                  <span className="font-medium tabular-nums">
                    {Math.ceil((DIRECTION_MS - elapsed) / 1_000)}초
                  </span>
                </span>
                <span className="text-[#4a5f69] tabular-nums">인식 확률 {confidence}%</span>
              </p>
              <progress
                aria-label={`${direction === 'left' ? '왼쪽' : '오른쪽'} 자세 진행도`}
                value={elapsed}
                max={DIRECTION_MS}
                className="block h-3 w-full accent-[#397ea9]"
              />
            </div>
            <p className="text-sm leading-6 text-[#4a5f69]">{guidance}</p>
            <p className="text-xs leading-5 text-[#4a5f69]">
              인식 확률이 90% 이상일 때만 시간이 쌓여요.
            </p>
          </div>
        )}
      </div>
      {status === 'loading' && (
        <p role="status" className="text-sm text-[#4a5f69]">
          카메라와 자세 인식 모델을 준비하는 중…
        </p>
      )}
      {status === 'saving' && (
        <p role="status" className="text-sm">
          양쪽 자세 완료 · 기록 저장 중…
        </p>
      )}
      {message && (
        <p role="alert" className="text-sm text-[#9a3324]">
          {message}
        </p>
      )}
      {(status === 'idle' || status === 'error') && (
        <>
          <p className="text-sm text-[#4a5f69]">영상은 기기에서만 분석해요.</p>
          <button
            type="button"
            className={cn(button, 'border-[#397ea9]/60 text-[#2f6c92]')}
            onClick={() => {
              if (video.current) void start(exercise, video.current);
            }}
          >
            {status === 'error' ? '카메라 다시 시작' : '카메라로 시작하기'}
          </button>
        </>
      )}
      {usingCamera && (
        <button type="button" className={button} onClick={stop}>
          스트레칭 종료
        </button>
      )}
      {status === 'retry' && (
        <button type="button" className={button} onClick={() => void retry()}>
          다시 저장
        </button>
      )}
    </section>
  );
}

/** Starts the single default stretch inside the room's side panel. */
export function StretchingPanel() {
  return <StretchExercisePanel exercise={stretchExercises[0]} />;
}
