'use client';

import Image from 'next/image';
import Link from 'next/link';

import type { AgeGroup, ProfileGoals } from '@/entities/profile';
import { useDailyRecord, type DailyRecordKind } from '@/entities/record-overview';

import { RECORD_META } from '../model/record-meta';
import {
  formatMinutes,
  peerComparison,
  summarizeGraph,
  type InsightIcon,
} from '../model/graph-summary';
import { BarChart } from './bar-chart';
import { CalendarChart } from './calendar-chart';
import { LineChart } from './line-chart';

const ICON_PATHS: Record<InsightIcon, string> = {
  up: 'M4 16l5-5 4 4 7-7M15 8h5v5',
  down: 'M4 8l5 5 4-4 7 7M15 16h5v-5',
  flag: 'M6 21V4h10l-2 4 2 4H6',
  star: 'M12 4l2.4 5 5.6.8-4 3.9 1 5.5-5-2.7-5 2.7 1-5.5-4-3.9 5.6-.8z',
};

/** Room object hints for the empty state of each graph. */
const EMPTY_HINT: Record<DailyRecordKind, string> = {
  sleep: '오늘 밤 방의 침대를 눌러 첫 기록을 남겨 보세요.',
  condition: '방의 거울을 눌러 오늘 컨디션을 남겨 보세요.',
  meal: '방의 식탁에서 음식의 칼로리까지 남기면 여기에 쌓여요.',
  caffeine: '방의 커피를 눌러 마신 음료를 남겨 보세요.',
  stretching: '방의 매트를 눌러 스트레칭을 시작해 보세요.',
  meditation: '방의 방석을 눌러 명상을 시작해 보세요.',
  steps: '폰 앱을 연결하면 걸음 수가 자동으로 쌓여요.',
};

const roundUp = (value: number, step: number) => Math.ceil(value / step) * step;

function EmptyState({ kind }: { kind: DailyRecordKind }) {
  const meta = RECORD_META[kind];
  return (
    <div className="absolute inset-0 z-10 flex animate-fade-in flex-col items-center justify-center gap-2 text-center">
      <span className="grid size-16 place-items-center rounded-full bg-[#e3f1f6]">
        <Image src={meta.icon} alt="" width={28} height={28} />
      </span>
      <p className="mt-2 text-lg font-bold">
        아직 {kind === 'meal' ? '칼로리' : meta.title} 기록이 없어요
      </p>
      <p className="text-sm text-[#55656f]">{EMPTY_HINT[kind]}</p>
      <Link
        href="/"
        className="mt-2 rounded-xl bg-[#eef3f5] px-5 py-2.5 text-sm font-bold transition hover:bg-[#e1ebee] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#397ea9]"
      >
        방으로 가기
      </Link>
    </div>
  );
}

/** The graph panel under the record cards: header, one insight, stats and the chart. */
export function RecordGraph({
  kind,
  userId,
  goals,
  ageGroup,
}: {
  kind: DailyRecordKind;
  userId: string;
  goals: ProfileGoals;
  ageGroup: AgeGroup;
}) {
  const record = useDailyRecord(userId, kind);
  const meta = RECORD_META[kind];

  if (!record.data)
    return (
      <section className="grid min-h-[480px] place-items-center rounded-[28px] bg-white">
        {record.isError ? (
          <div role="alert" className="space-y-3 text-center">
            <p className="font-bold">그래프를 불러오지 못했어요</p>
            <button
              type="button"
              onClick={() => void record.refetch()}
              className="h-10 cursor-pointer rounded-xl bg-[#397ea9] px-5 text-sm font-bold text-white transition hover:bg-[#2f6c92]"
            >
              다시 시도
            </button>
          </div>
        ) : (
          <p role="status" className="text-sm text-[#55656f]">
            그래프를 불러오는 중…
          </p>
        )}
      </section>
    );

  const summary = summarizeGraph(kind, record.data, goals);
  const { days, dates } = summary;
  const today = record.data.today;
  const empty = days.length === 0;
  const overlay = empty ? <EmptyState kind={kind} /> : undefined;
  const top = Math.max(0, ...days.map((day) => day.value));
  const average = empty ? null : days.reduce((total, day) => total + day.value, 0) / days.length;
  const peer = peerComparison(kind, ageGroup, average);

  let chart;
  switch (kind) {
    case 'sleep': {
      const max = Math.max(600, roundUp(top, 60));
      chart = (
        <BarChart
          dates={dates}
          today={today}
          days={days}
          max={max}
          ticks={[0, 0.5, 1].map((at) => ({ at, label: `${Math.round((max * at) / 60)}h` }))}
          goal={{
            value: goals.sleepGoalMinutes,
            label: `목표 ${formatMinutes(goals.sleepGoalMinutes)}`,
          }}
          peer={peer?.line}
          tone={(value) => (value >= goals.sleepGoalMinutes ? 'strong' : 'soft')}
          format={formatMinutes}
          overlay={overlay}
        />
      );
      break;
    }
    case 'meal': {
      const max = Math.max(2000, roundUp(top, 1000));
      const kcal = (value: number) => `${value.toLocaleString('ko-KR')}kcal`;
      chart = (
        <BarChart
          dates={dates}
          today={today}
          days={days}
          max={max}
          ticks={[0, 0.5, 1].map((at) => ({ at, label: (max * at).toLocaleString('ko-KR') }))}
          tone={() => 'strong'}
          format={kcal}
          overlay={overlay}
        />
      );
      break;
    }
    case 'caffeine': {
      const max = Math.max(roundUp(goals.caffeineLimitMg * 1.2, 30), roundUp(top, 30), 30);
      chart = (
        <BarChart
          dates={dates}
          today={today}
          days={days}
          max={max}
          ticks={[0, 0.25, 0.5, 0.75, 1].map((at) => ({ at, label: `${Math.round(max * at)}mg` }))}
          goal={{
            value: goals.caffeineLimitMg,
            label: `하루 한도 ${goals.caffeineLimitMg}mg`,
            tone: 'red',
          }}
          peer={peer?.line}
          tone={(value) => (value > goals.caffeineLimitMg ? 'over' : 'soft')}
          format={(value) => `${value.toLocaleString('ko-KR')}mg`}
          overlay={overlay}
        />
      );
      break;
    }
    case 'steps': {
      const max = Math.max(roundUp(goals.stepsGoal * 1.5, 2000), roundUp(top, 2000));
      chart = (
        <BarChart
          dates={dates}
          today={today}
          days={days}
          max={max}
          ticks={[0, 0.5, 1].map((at) => ({
            at,
            label: at ? `${Math.round((max * at) / 1000)}k` : '0',
          }))}
          goal={{
            value: goals.stepsGoal,
            label: `목표 ${goals.stepsGoal.toLocaleString('ko-KR')}보`,
          }}
          tone={(value) => (value >= goals.stepsGoal ? 'strong' : 'soft')}
          format={(value) => `${value.toLocaleString('ko-KR')}보`}
          overlay={overlay}
        />
      );
      break;
    }
    case 'condition':
      chart = (
        <LineChart
          dates={dates}
          today={today}
          days={days}
          ticks={[0, 25, 50, 75, 100].map((score) => ({ at: score / 100, label: `${score}` }))}
          format={(value) => `${value}점`}
          overlay={overlay}
        />
      );
      break;
    case 'stretching':
      chart = <CalendarChart today={today} days={days} />;
      break;
    case 'meditation':
      chart = <CalendarChart today={today} days={days} detail={(day) => `${day.value}분`} />;
      break;
  }

  return (
    <section
      aria-labelledby="record-graph-title"
      className="rounded-[28px] bg-white p-5 shadow-[0_8px_24px_rgb(31_51_71/0.06)] sm:p-8"
    >
      <div className="flex flex-wrap items-start justify-between gap-5">
        <div className="min-w-36">
          <h2 id="record-graph-title" className="flex items-center gap-2 text-xl font-bold">
            <Image src={meta.icon} alt="" width={26} height={26} />
            {meta.title}
          </h2>
          <p className="mt-1 text-[13px] text-[#55656f]">{summary.period}</p>
        </div>
        {!empty && (
          <>
            <div className="flex w-full animate-fade-in items-center gap-3.5 rounded-2xl sm:w-auto border border-[#cfe5ec] bg-[#f3f9fb] py-3 pr-5 pl-3.5 [animation-delay:200ms]">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[linear-gradient(160deg,#6cc3d6,#3a7fab)] shadow-[0_4px_10px_rgb(58_127_171/0.3)]">
                <svg
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                  className="size-5 fill-none stroke-white stroke-2 [stroke-linecap:round] [stroke-linejoin:round]"
                >
                  <path d={ICON_PATHS[summary.insight.icon]} />
                </svg>
              </span>
              <div>
                <p className="text-[15px] font-bold">{summary.insight.title}</p>
                {summary.insight.detail && (
                  <p className="text-[13px] text-[#55656f]">{summary.insight.detail}</p>
                )}
              </div>
            </div>
            <dl className="grid w-full grid-cols-3 gap-2 sm:flex sm:w-auto sm:gap-2.5">
              {summary.stats.map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-[14px] bg-[#f2f7f8] px-2.5 py-2.5 text-right transition hover:bg-[#e8f1f4] sm:px-4"
                >
                  <dt className="text-xs text-[#55656f]">{stat.label}</dt>
                  <dd className="text-[15px] font-bold whitespace-nowrap sm:text-lg">
                    {stat.value}
                  </dd>
                </div>
              ))}
            </dl>
          </>
        )}
      </div>
      <div className="mt-6">{chart}</div>
      {peer && !empty && (
        <aside
          aria-label="나이대 평균과 비교"
          className="mt-5 animate-fade-in rounded-2xl bg-[#f2f7f8] px-4 py-3.5 [animation-delay:500ms] sm:px-5"
        >
          <p className="text-[15px] font-bold">나이대 평균과 비교</p>
          <p className="mt-1 text-sm text-[#1b2a31]">{peer.feedback}</p>
          <p className="mt-1.5 text-xs text-[#55656f]">
            점선: {peer.line.label} · 출처: {peer.source}
          </p>
        </aside>
      )}
    </section>
  );
}
