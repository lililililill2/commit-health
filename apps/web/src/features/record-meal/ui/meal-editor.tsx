'use client';

import { useEffect, useRef, useState } from 'react';

import { mealLabels, normalizeFoodName, useMealHistory, type MealKind } from '@/entities/meal';
import { cn } from '@/shared/lib';

import { mealError, useCalorieEstimate } from '../model/meal-actions';
import {
  itemEnergy,
  readKcal,
  slotEnergy,
  type DraftItem,
  type DraftSlot,
} from '../model/meal-draft';
import { mealAlert, mealButton, mealChip, mealInput, mealMuted, mealPrimary } from './meal-styles';
import { SchoolPanel } from './school-panel';

const modes = [
  { id: 'school', label: '급식' },
  { id: 'manual', label: '음식 추가' },
] as const;

const portionChoices = [0.25, 0.5, 0.75, 1, 1.5, 2, 2.5, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15, 20];

function manualItem(name: string, kcal = ''): DraftItem {
  return {
    key: `manual:${normalizeFoodName(name)}`,
    name,
    input: { name },
    source: 'MANUAL',
    portions: 1,
    kcal,
  };
}

export function MealEditor({
  userId,
  date,
  kind,
  draft,
  busy,
  onChange,
  onUpdate,
}: {
  userId: string;
  date: string;
  kind: MealKind;
  draft: DraftSlot;
  busy: boolean;
  onChange: (draft: DraftSlot) => void;
  /** Applies a change to the meal's newest state, for answers that arrive later. */
  onUpdate: (update: (draft: DraftSlot) => DraftSlot) => void;
}) {
  const { items, school, manualName: name = '', manualKcal = '' } = draft;
  const [mode, setMode] = useState<(typeof modes)[number]['id']>('manual');
  const sectionRef = useRef<HTMLElement>(null);
  // Bring the editor into view once when it opens. The browser's own smooth scroll stops as
  // soon as the person scrolls, so it never fights their input.
  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    sectionRef.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'nearest' });
  }, []);
  const estimate = useCalorieEstimate();
  const [estimateNote, setEstimateNote] = useState('');
  const history = useMealHistory(userId, mode === 'manual');
  const usedNames = new Set(items.map((item) => normalizeFoodName(item.name)));
  const availableSlots = 40 - items.length - (school?.menu.length ?? 0);
  const full = availableSlots <= 0;
  const recentNames = [
    ...new Set(
      [...(history.data?.recent ?? []), ...(history.data?.frequent ?? [])].map(
        ({ name: food }) => food,
      ),
    ),
  ].slice(0, 8);
  const estimateText = estimate.isError
    ? mealError(estimate.error, '칼로리를 찾지 못했어요. 직접 입력해 주세요.')
    : estimateNote;
  const energies = items.map(itemEnergy);
  const energy = slotEnergy({ items, school });
  const invalidKcal = items.some((item) => Number.isNaN(readKcal(item.kcal)));

  function add(newItems: DraftItem[], clearManual = false) {
    const names = new Set(usedNames);
    const additions: DraftItem[] = [];
    for (const item of newItems) {
      const key = normalizeFoodName(item.name);
      if (names.has(key) || additions.length >= availableSlots) continue;
      names.add(key);
      additions.push(item);
    }
    if (!additions.length) return;
    onChange({
      ...draft,
      skipped: false,
      items: [...items, ...additions],
      ...(clearManual ? { manualName: '', manualKcal: '' } : {}),
    });
  }

  /**
   * Fills the kcal box from the shared food table, or from the AI when the food is new. The name
   * is already in the box, so a failed lookup still leaves the food ready to add without kcal.
   */
  function findKcal(foodName: string) {
    setEstimateNote('');
    estimate.mutate(foodName, {
      onSuccess: (found) => {
        let applied = false;
        // Only the kcal box changes, and only if the name was not changed while waiting.
        onUpdate((latest) => {
          if (normalizeFoodName(latest.manualName ?? '') !== normalizeFoodName(foodName))
            return latest;
          applied = true;
          return { ...latest, skipped: false, manualKcal: String(found.kcal) };
        });
        if (applied)
          setEstimateNote(`AI 추정 · ${found.serving} 기준이에요. 실제와 다를 수 있어요.`);
      },
    });
  }

  function update(key: string, patch: Partial<Pick<DraftItem, 'portions' | 'kcal'>>) {
    onChange({
      ...draft,
      items: items.map((item) => (item.key === key ? { ...item, ...patch } : item)),
    });
  }

  return (
    <section
      ref={sectionRef}
      className="space-y-3 rounded-xl border border-[#d9e3e6] bg-[#f2f6f5] p-4 transition duration-300 ease-out motion-reduce:transition-none starting:-translate-y-2 starting:opacity-0 sm:p-5"
      aria-labelledby="meal-editor-title"
    >
      <h4 id="meal-editor-title" className="font-medium">
        {mealLabels[kind]} 음식 담기
      </h4>
      <fieldset disabled={busy} className="space-y-3">
        <div className="grid grid-cols-3 gap-2" role="group" aria-label="음식 추가 방식">
          {modes.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-pressed={id === mode}
              className={cn(id === mode ? mealPrimary : mealButton, 'px-1 sm:px-4')}
              onClick={() => setMode(id)}
            >
              {label}
            </button>
          ))}
        </div>

        {mode === 'school' &&
          (kind === 'SNACK' ? (
            <p className={mealMuted}>급식은 아침·점심·저녁에 기록할 수 있어요.</p>
          ) : (
            <SchoolPanel
              userId={userId}
              date={date}
              kind={kind}
              disabled={busy}
              recorded={Boolean(school) || items.some((item) => item.source === 'SCHOOL')}
              availableSlots={availableSlots}
              onSelect={(selected, menu) =>
                onChange({
                  ...draft,
                  skipped: false,
                  school: {
                    officeCode: selected.officeCode,
                    schoolCode: selected.schoolCode,
                    menu: menu.items,
                    mealKcal: menu.mealKcal,
                  },
                })
              }
            />
          ))}

        {mode === 'manual' && (
          <div className="space-y-2">
            <form
              className="space-y-2"
              onSubmit={(event) => {
                event.preventDefault();
                if (!name.trim() || Number.isNaN(readKcal(manualKcal))) return;
                add([manualItem(name.trim(), manualKcal.trim())], true);
                setEstimateNote('');
                estimate.reset();
              }}
            >
              <div className="flex gap-2">
                <input
                  aria-label="음식 이름"
                  placeholder="음식 이름 (예: 김치찌개)"
                  className={cn(mealInput, 'min-w-0 flex-1')}
                  value={name}
                  maxLength={120}
                  onChange={(event) => {
                    onChange({ ...draft, skipped: false, manualName: event.target.value });
                    setEstimateNote('');
                    estimate.reset();
                  }}
                />
                <button
                  type="button"
                  className={cn(mealButton, 'shrink-0 px-3')}
                  disabled={!name.trim() || estimate.isPending}
                  onClick={() => findKcal(name.trim())}
                >
                  {estimate.isPending ? '찾는 중…' : '칼로리 찾기'}
                </button>
              </div>
              <div className="flex gap-2">
                <input
                  aria-label="1인분 kcal"
                  placeholder="1인분 kcal (선택)"
                  className={cn(mealInput, 'min-w-0 flex-1')}
                  inputMode="decimal"
                  value={manualKcal}
                  maxLength={8}
                  aria-invalid={Number.isNaN(readKcal(manualKcal))}
                  onChange={(event) => {
                    onChange({ ...draft, skipped: false, manualKcal: event.target.value });
                    setEstimateNote('');
                  }}
                />
                <button
                  type="submit"
                  className={cn(mealPrimary, 'shrink-0 px-6')}
                  disabled={
                    full ||
                    !name.trim() ||
                    usedNames.has(normalizeFoodName(name)) ||
                    Number.isNaN(readKcal(manualKcal))
                  }
                >
                  담기
                </button>
              </div>
              <p
                role="status"
                hidden={!estimateText}
                className={cn('text-xs', estimate.isError ? 'text-[#9a3324]' : 'text-[#55656f]')}
              >
                {estimateText}
              </p>
            </form>
            {recentNames.length > 0 && (
              <ul className="flex flex-wrap items-center gap-1.5" aria-label="최근 먹은 음식">
                <li className="mr-0.5 text-xs text-[#55656f]">최근</li>
                {recentNames.map((recentName) => (
                  <li key={recentName}>
                    <button
                      type="button"
                      className={mealChip}
                      disabled={
                        full || estimate.isPending || usedNames.has(normalizeFoodName(recentName))
                      }
                      onClick={() => {
                        onChange({
                          ...draft,
                          skipped: false,
                          manualName: recentName,
                          manualKcal: '',
                        });
                        findKcal(recentName);
                      }}
                    >
                      {recentName}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className="border-t border-[#d9e3e6] pt-3">
          {school && (
            <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <p className="text-sm">담은 급식</p>
                <p className={mealMuted}>{school.menu.join(' · ')}</p>
              </div>
              <button
                type="button"
                className={mealButton}
                onClick={() => onChange({ ...draft, school: undefined })}
              >
                급식 빼기
              </button>
            </div>
          )}
          <h3 className="mb-1 text-sm font-medium">
            담은 음식 <span className="font-normal text-[#55656f]">{items.length}/40</span>
          </h3>
          {items.length ? (
            <ul className="max-h-[min(34dvh,16rem)] divide-y divide-[#d9e3e6] overflow-y-auto pr-1">
              {items.map((item, index) => (
                <li key={item.key} className="flex flex-wrap items-center gap-2 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-sm">{item.name}</p>
                    <p className="text-xs text-[#55656f]">
                      {item.source === 'SCHOOL'
                        ? energy.schoolKcal == null
                          ? '급식 열량 정보 없음'
                          : '급식 한 끼 열량에 포함'
                        : energies[index] == null
                          ? '열량 미입력'
                          : `약 ${energies[index]} kcal`}
                      {item.referenceUrl && (
                        <>
                          {' · '}
                          <a
                            className="underline"
                            href={item.referenceUrl}
                            target="_blank"
                            rel="noreferrer"
                          >
                            기준 출처
                          </a>
                        </>
                      )}
                    </p>
                  </div>
                  {item.source !== 'SCHOOL' && item.legacyEnergy === undefined && (
                    <>
                      <select
                        aria-label={`${item.name} 인분 수`}
                        className={cn(mealInput, 'min-h-10 w-auto py-1')}
                        value={item.portions}
                        onChange={(event) =>
                          update(item.key, { portions: Number(event.target.value) })
                        }
                      >
                        {[...new Set([...portionChoices, item.portions])]
                          .sort((a, b) => a - b)
                          .map((servings) => (
                            <option key={servings} value={servings}>
                              {servings}인분
                            </option>
                          ))}
                      </select>
                      {!item.referenceUrl && (
                        <input
                          aria-label={`${item.name} 1인분 kcal`}
                          className={cn(mealInput, 'min-h-10 w-20 py-1')}
                          inputMode="decimal"
                          value={item.kcal}
                          maxLength={8}
                          placeholder="kcal"
                          aria-invalid={Number.isNaN(readKcal(item.kcal))}
                          onChange={(event) => update(item.key, { kcal: event.target.value })}
                        />
                      )}
                    </>
                  )}
                  <button
                    type="button"
                    className="min-h-10 shrink-0 cursor-pointer rounded-lg px-2 text-sm text-[#55656f] hover:bg-[#e8f0f2] hover:text-[#1b2a31] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#397ea9]"
                    aria-label={`${item.name} 빼기`}
                    onClick={() =>
                      onChange({ ...draft, items: items.filter(({ key }) => key !== item.key) })
                    }
                  >
                    빼기
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            !school && <p className={mealMuted}>아직 담은 음식이 없어요.</p>
          )}
        </div>

        {(invalidKcal || Number.isNaN(readKcal(manualKcal))) && (
          <p role="alert" className={mealAlert}>
            kcal는 0~10,000 사이 숫자로 입력해 주세요.
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#d9e3e6] pt-3">
          <p className="text-sm font-medium" aria-live="polite">
            {energy.counted
              ? `합계 약 ${energy.total} kcal (${energy.counted}/${energy.dishes}개)`
              : '합계 — kcal'}
          </p>
        </div>
      </fieldset>
    </section>
  );
}
