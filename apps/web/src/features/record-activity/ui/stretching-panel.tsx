'use client';

import { useRef, useState } from 'react';

import { cn } from '@/shared/lib';
import { stretchExercises, type StretchExercise } from '../model/stretch-config';
import { DIRECTION_MS, type StretchPose } from '../model/stretch-progress';
import { useStretching } from '../model/use-stretching';
import { ArmsForwardPictogram } from './arms-forward-pictogram';
import { NeckPictogram } from './neck-pictogram';
import { StretchPictogram } from './stretch-pictogram';
import { UpperBodyPictogram } from './upper-body-pictogram';

const panel = 'rounded-xl border border-[#d9e3e6] bg-[#f2f6f5] p-5 sm:p-6';
/** While the camera runs inside the side panel, the card steps aside so the video can fill it. */
const cameraPanel =
  'wide-camera:rounded-xl wide-camera:border wide-camera:border-[#d9e3e6] wide-camera:bg-[#f2f6f5] wide-camera:p-6';
const button =
  'inline-flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-[#d9e3e6] px-4 py-2 text-sm hover:bg-[#e8f0f2] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#397ea9] disabled:cursor-default disabled:opacity-50';

function PosePictogram({ kind, pose }: { kind: StretchExercise['kind']; pose: StretchPose }) {
  const className = 'aspect-square w-full';
  const side = pose === 'right' ? 'right' : 'left';
  switch (kind) {
    case 'upper-body-stretch':
      return <UpperBodyPictogram pose={pose} className={className} />;
    case 'neck-stretch':
      return <NeckPictogram side={side} className={className} />;
    case 'arms-forward-stretch':
      return <ArmsForwardPictogram className={className} />;
    default:
      return <StretchPictogram side={side} className={className} />;
  }
}

function StretchExercisePanel({
  exercise,
  stretching: { status, progress, message, start, retry, stop },
}: {
  exercise: StretchExercise;
  stretching: ReturnType<typeof useStretching>;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const usingCamera = status === 'loading' || status === 'running';
  const { poses } = exercise;
  const step = Math.max(
    0,
    poses.findIndex(({ id }) => id === progress?.direction),
  );
  const pose = poses[step];
  const elapsed = progress?.[`${pose.id}Ms`] ?? 0;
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
              ? `${poses[step - 1]?.name} 완료. ${pose.guidance}`
              : pose.guidance;

  if (status === 'complete') {
    return (
      <section className={cn(panel, 'space-y-4')} aria-labelledby="stretch-complete-title">
        <p role="status" className="text-sm text-[#2f7d57]">
          ✓ 오늘의 기록에 저장했어요.
        </p>
        <h2 id="stretch-complete-title" className="text-xl font-medium">
          스트레칭 완료
        </h2>
        <p className="text-sm text-[#4a5f69]">
          {[exercise.title, ...poses.map(({ name }) => `${name} 10초`)].join(' · ')}
        </p>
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
              <div className="flex w-full justify-center gap-3 px-3 sm:gap-6">
                {poses.map(({ id, name }, index) => (
                  <figure
                    key={id}
                    className="flex max-w-28 min-w-0 flex-1 flex-col items-center gap-1 sm:max-w-40"
                  >
                    <PosePictogram kind={exercise.kind} pose={id} />
                    <figcaption className="text-center text-sm break-keep text-[#4a5f69]">
                      {index + 1}. {name} 10초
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
                {pose.name}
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
              {[
                ...poses.slice(0, step).map(({ name }) => `${name} 완료`),
                `${pose.name} 진행 중`,
              ].join(' · ')}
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
                aria-label={`${pose.name} 자세 진행도`}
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
          모든 자세 완료 · 기록 저장 중…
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

/** Picks a stretch and runs it inside the room's side panel. */
export function StretchingPanel() {
  const stretching = useStretching();
  const [exercise, setExercise] = useState(stretchExercises[0]);
  const busy = !['idle', 'error', 'complete'].includes(stretching.status);

  return (
    <div className="space-y-4">
      <fieldset disabled={busy} className="disabled:opacity-60">
        <legend className="mb-2.5 text-[13px] font-bold text-[#55656f]">스트레칭 고르기</legend>
        <div className="grid grid-cols-2 gap-2.5">
          {stretchExercises.map((option) => (
            <label
              key={option.kind}
              className="flex cursor-pointer flex-col gap-1 rounded-2xl border border-[#d9e3e6] bg-white/80 p-3.5 transition-colors hover:bg-white has-checked:border-[#397ea9] has-checked:bg-[#e6f1f6] has-disabled:cursor-default has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-[#397ea9]"
            >
              <input
                type="radio"
                name="stretch-exercise"
                value={option.kind}
                checked={exercise.kind === option.kind}
                onChange={() => {
                  stretching.reset();
                  setExercise(option);
                }}
                className="sr-only"
              />
              <span className="text-[15px] font-bold">{option.title}</span>
              <span className="text-[13px] leading-snug text-[#4a5f69]">{option.summary}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <StretchExercisePanel exercise={exercise} stretching={stretching} />
    </div>
  );
}
