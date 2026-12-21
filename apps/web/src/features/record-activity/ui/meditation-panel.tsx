'use client';

import { formatActivityDuration, useTodayActivity } from '@/entities/activity';
import { useSession } from '@/entities/session';
import { MEDITATION_MINIMUM_SECONDS } from '../model/meditation-content';
import type { Meditation } from '../model/use-meditation';

const STEPS = [
  '시작을 누르면 캐릭터가 방석에 앉아요.',
  '화면 아래 자막과 안내 음성을 따라 호흡해요.',
  `${formatActivityDuration(MEDITATION_MINIMUM_SECONDS)} 넘게 하면 오늘 기록에 저장돼요.`,
];

/** The cushion's panel: what will happen, then a start button that hands over to the room. */
export function MeditationPanel({
  meditation,
  onStart,
}: {
  meditation: Meditation;
  /** Closes the panel so the room can show the character meditating. */
  onStart: () => void;
}) {
  const userId = useSession().data?.user.id;
  const today = useTodayActivity(userId);
  const count = today.data?.meditation.count ?? 0;
  const busy = Boolean(today.data?.activeSession);

  return (
    <div className="space-y-4">
      <fieldset className="space-y-2.5">
        <legend className="mb-2.5 text-[13px] font-bold text-[#55656f]">주제 고르기</legend>
        <div className="grid grid-cols-2 gap-2.5">
          {meditation.themes.map((theme) => (
            <label
              key={theme.id}
              className="flex cursor-pointer flex-col gap-1 rounded-2xl border border-[#d9e3e6] bg-white/80 p-3.5 transition-colors hover:bg-white has-checked:border-[#397ea9] has-checked:bg-[#e6f1f6] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-[#397ea9]"
            >
              <input
                type="radio"
                name="meditation-theme"
                value={theme.id}
                checked={meditation.themeId === theme.id}
                onChange={() => meditation.chooseTheme(theme.id)}
                className="sr-only"
              />
              <span className="flex items-center justify-between gap-2">
                <span className="text-[15px] font-bold">
                  <span aria-hidden="true">{theme.icon}</span> {theme.title}
                </span>
                <span className="shrink-0 text-[12px] text-[#55656f]">약 {theme.minutes}분</span>
              </span>
              <span className="text-[13px] leading-snug text-[#4a5f69]">{theme.summary}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <section className="panel-card space-y-4 p-5" aria-labelledby="meditation-intro">
        <h3 id="meditation-intro" className="text-[15px] font-bold">
          이렇게 진행해요
        </h3>
        <ol className="space-y-2.5">
          {STEPS.map((step, index) => (
            <li key={step} className="flex items-start gap-3 text-[15px] leading-relaxed">
              <span
                aria-hidden="true"
                className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-[#e6f1f6] text-[12px] font-bold text-[#397ea9]"
              >
                {index + 1}
              </span>
              {step}
            </li>
          ))}
        </ol>
        {meditation.voices.length > 1 && (
          <fieldset className="flex gap-2">
            <legend className="sr-only">안내 목소리</legend>
            {meditation.voices.map((voice) => (
              <label
                key={voice.id}
                className="flex-1 cursor-pointer rounded-xl border border-[#d9e3e6] bg-white px-3 py-2.5 text-center text-sm font-medium has-checked:border-[#397ea9] has-checked:bg-[#e6f1f6] has-checked:text-[#2f6c92] has-focus-visible:outline-2 has-focus-visible:outline-[#397ea9]"
              >
                <input
                  type="radio"
                  name="meditation-voice"
                  value={voice.id}
                  checked={meditation.voiceId === voice.id}
                  onChange={() => meditation.chooseVoice(voice.id)}
                  className="sr-only"
                />
                {voice.label}
              </label>
            ))}
          </fieldset>
        )}
        <p className="rounded-xl bg-[#f2f6f5] px-4 py-3 text-[13px] leading-relaxed text-[#4a5f69]">
          {meditation.hasVoice
            ? '🔈 소리를 켜 주세요. 안내 음성이 자막을 읽어 줘요.'
            : '이 브라우저에는 한국어 음성이 없어서 자막으로만 안내해요.'}
        </p>
      </section>

      {count > 0 && (
        <p className="flex items-center gap-2 rounded-xl bg-[#eaf6ef] px-4 py-3 text-sm text-[#2f7d57]">
          <span aria-hidden="true">✓</span> 오늘 {count}번 명상했어요. 더 해도 좋아요.
        </p>
      )}
      {today.isError && !today.data && (
        <p role="alert" className="text-sm text-[#9a3324]">
          오늘 기록을 불러오지 못했어요.{' '}
          <button
            type="button"
            className="cursor-pointer underline underline-offset-4"
            onClick={() => void today.refetch()}
          >
            다시 시도
          </button>
        </p>
      )}
      {busy && (
        <p className="text-sm text-[#55656f]">진행 중인 활동이 있어요. 끝낸 뒤 시작해 주세요.</p>
      )}
      <button
        type="button"
        disabled={!today.data || busy}
        onClick={() => {
          meditation.start();
          onStart();
        }}
        className="flex h-14 w-full cursor-pointer items-center justify-center rounded-[14px] bg-[#397ea9] font-bold text-white hover:bg-[#2f6c92] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#397ea9] disabled:cursor-default disabled:opacity-50"
      >
        명상 시작
      </button>
    </div>
  );
}
