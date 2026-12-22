'use client';

import { useState } from 'react';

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
import { mealAlert, mealButton, mealInput, mealMuted, mealPrimary } from './meal-styles';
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
}: {
  userId: string;
  date: string;
  kind: MealKind;
  draft: DraftSlot;
  busy: boolean;
  onChange: (draft: DraftSlot) => void;
}) {
  const { items, school, manualName: name = '', manualKcal = '' } = draft;
  const [mode, setMode] = useState<(typeof modes)[number]['id']>('manual');
  const estimate = useCalorieEstimate();
  const [estimateNote, setEstimateNote] = useState('');
  const history = useMealHistory(userId, mode === 'manual');
  const usedNames = new Set(items.map((item) => normalizeFoodName(item.name)));
  const availableSlots = 40 - items.length - (school?.menu.length ?? 0);
  const full = availableSlots <= 0;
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

  /** Fills the kcal box from the shared food table, or from the AI when the food is new. */
  function findKcal(foodName: string) {
    setEstimateNote('');
    estimate.mutate(foodName, {
      onSuccess: (found) => {
        onChange({
          ...draft,
          skipped: false,
          manualName: foodName,
          manualKcal: String(found.kcal),
        });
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
      className="space-y-4 rounded-xl border border-[#d9e3e6] bg-[#f2f6f5] p-5 sm:p-6"
      aria-labelledby="meal-editor-title"
    >
      <h4 id="meal-editor-title" className="font-medium">
        {mealLabels[kind]} 음식 담기
      </h4>
      <fieldset disabled={busy} className="space-y-4">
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
          <div className="space-y-3">
            <form
              className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2 sm:grid-cols-[minmax(0,1fr)_9rem_auto]"
              onSubmit={(event) => {
                event.preventDefault();
                if (!name.trim() || Number.isNaN(readKcal(manualKcal))) return;
                add([manualItem(name.trim(), manualKcal.trim())], true);
                setEstimateNote('');
                estimate.reset();
              }}
            >
              <label className="col-span-2 min-w-0 space-y-1 text-sm sm:col-span-1">
                <span>음식 이름</span>
                <input
                  className={mealInput}
                  value={name}
                  maxLength={120}
                  onChange={(event) => {
                    onChange({ ...draft, skipped: false, manualName: event.target.value });
                    setEstimateNote('');
                    estimate.reset();
                  }}
                />
              </label>
              <label className="min-w-0 space-y-1 text-sm">
                <span>
                  1인분 kcal <span className={mealMuted}>(선택)</span>
                </span>
                <input
                  className={mealInput}
                  inputMode="decimal"
                  value={manualKcal}
                  maxLength={8}
                  aria-invalid={Number.isNaN(readKcal(manualKcal))}
                  onChange={(event) => {
                    onChange({ ...draft, skipped: false, manualKcal: event.target.value });
                    setEstimateNote('');
                  }}
                />
              </label>
              <button
                type="submit"
                className={mealButton}
                disabled={
                  full ||
                  !name.trim() ||
                  usedNames.has(normalizeFoodName(name)) ||
                  Number.isNaN(readKcal(manualKcal))
                }
              >
                담기
              </button>
              <div className="col-span-2 flex flex-wrap items-center gap-2 sm:col-span-3">
                <button
                  type="button"
                  className={mealButton}
                  disabled={!name.trim() || estimate.isPending}
                  onClick={() => findKcal(name.trim())}
                >
                  {estimate.isPending ? '칼로리 찾는 중…' : '1인분 칼로리 찾기'}
                </button>
                <p role="status" className={estimate.isError ? mealAlert : mealMuted}>
                  {estimate.isError
                    ? mealError(estimate.error, '칼로리를 찾지 못했어요. 직접 입력해 주세요.')
                    : estimateNote}
                </p>
              </div>
            </form>
            {(['recent', 'frequent'] as const).map((key) => {
              const entries = history.data?.[key];
              if (!entries?.length) return null;
              return (
                <div key={key} className="space-y-2">
                  <p className={mealMuted}>{key === 'recent' ? '최근 기록' : '자주 먹은 음식'}</p>
                  <ul className="flex max-h-28 flex-wrap gap-2 overflow-y-auto">
                    {entries.map(({ name: recentName }) => (
                      <li key={recentName}>
                        <button
                          type="button"
                          className={mealButton}
                          disabled={
                            full ||
                            estimate.isPending ||
                            usedNames.has(normalizeFoodName(recentName))
                          }
                          onClick={() => findKcal(recentName)}
                        >
                          {recentName}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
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
          <h3 className="mb-2 font-medium">
            담은 음식 <span className={mealMuted}>{items.length}/40</span>
          </h3>
          {items.length ? (
            <ul className="max-h-[min(34dvh,16rem)] divide-y divide-[#d9e3e6] overflow-y-auto pr-1">
              {items.map((item, index) => (
                <li key={item.key} className="space-y-1 py-2">
                  <div className="flex items-center justify-between gap-3">
                    <span className="min-w-0 break-words text-sm">{item.name}</span>
                    <button
                      type="button"
                      className={cn(mealButton, 'shrink-0 border-0')}
                      aria-label={`${item.name} 빼기`}
                      onClick={() =>
                        onChange({ ...draft, items: items.filter(({ key }) => key !== item.key) })
                      }
                    >
                      빼기
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {item.source !== 'SCHOOL' && item.legacyEnergy === undefined && (
                      <>
                        <select
                          aria-label={`${item.name} 인분 수`}
                          className={cn(mealInput, 'w-auto')}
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
                            className={cn(mealInput, 'w-28')}
                            inputMode="decimal"
                            value={item.kcal}
                            maxLength={8}
                            placeholder="1인분 kcal"
                            aria-invalid={Number.isNaN(readKcal(item.kcal))}
                            onChange={(event) => update(item.key, { kcal: event.target.value })}
                          />
                        )}
                      </>
                    )}
                    <span className={mealMuted}>
                      {item.source === 'SCHOOL'
                        ? energy.schoolKcal == null
                          ? '급식 열량 정보 없음'
                          : '급식 한 끼 열량에 포함'
                        : energies[index] == null
                          ? '열량 미입력'
                          : `약 ${energies[index]} kcal`}
                    </span>
                    {item.referenceUrl && (
                      <a
                        className={cn(mealMuted, 'underline')}
                        href={item.referenceUrl}
                        target="_blank"
                        rel="noreferrer"
                      >
                        기준 출처
                      </a>
                    )}
                  </div>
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
