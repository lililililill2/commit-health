'use client';

import { useRef, useState, type PointerEvent } from 'react';

import {
  mealKinds,
  mealLabels,
  useMeals,
  useSchool,
  useSchoolMenus,
  type MealKind,
} from '@/entities/meal';
import { useSession } from '@/entities/session';
import { cn } from '@/shared/lib';

import { mealError, useSaveMealDay } from '../model/meal-actions';
import {
  canSaveSlot,
  dayInput,
  draftSlot,
  hasMeal,
  mainMealKinds,
  savedKinds,
  openingMeal,
  pendingInput,
  readDayDraft,
  slotEnergy,
  writeDayDraft,
  type DayDraft,
  type DraftSlot,
  type MainMealKind,
} from '../model/meal-draft';
import { MealEditor } from './meal-editor';
import { mealAlert, mealButton, mealInput, mealMuted, mealPrimary } from './meal-styles';

const koreanDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' });

/** Each meal card takes this share of the row, so the neighbouring meals peek in at the sides. */
const SLIDE_WIDTH = 86;
const slideTransform = (index: number) =>
  `translateX(${(100 - SLIDE_WIDTH) / 2 - index * SLIDE_WIDTH}%)`;

function DayMeals({ userId, date, today }: { userId: string; date: string; today: string }) {
  const meals = useMeals(userId, date);
  const change = useSaveMealDay(userId);
  const school = useSchool(userId);
  const schoolMenus = useSchoolMenus(userId, date, school.data);
  const storageKey = `commit-health:meal-draft:v1:${userId}:${date}`;
  const [draft, setDraft] = useState(() => readDayDraft(storageKey));
  // The draft as last stored, for answers that arrive after later edits (calorie lookups).
  const latestDraft = useRef(draft);
  const [editor, setEditor] = useState<MealKind>();
  const [message, setMessage] = useState('');
  const [storageAvailable, setStorageAvailable] = useState(true);
  const records = new Map(meals.data?.map((record) => [record.kind, record]));
  const slots = {
    BREAKFAST: draft?.slots.BREAKFAST ?? draftSlot(records.get('BREAKFAST')),
    LUNCH: draft?.slots.LUNCH ?? draftSlot(records.get('LUNCH')),
    DINNER: draft?.slots.DINNER ?? draftSlot(records.get('DINNER')),
    SNACK: draft?.slots.SNACK ?? draftSlot(records.get('SNACK')),
  };
  const completed = mainMealKinds.filter((kind) => hasMeal(slots[kind])).length;
  // Opened at the meal for the current time (or the first unanswered one on a past day).
  const [openedAt] = useState(() => new Date());
  const [picked, setPicked] = useState<MainMealKind>();
  const current = picked ?? openingMeal(date, today, openedAt, slots);
  const swipe = useRef<{ id: number; x: number; y: number; dragging: boolean } | null>(null);
  const track = useRef<HTMLDivElement>(null);
  const index = mainMealKinds.indexOf(current);
  const hasPendingInput = mealKinds.some((kind) => pendingInput(slots[kind]));
  const allValid = mealKinds.every((kind) => canSaveSlot(slots[kind]));
  const canSave = Boolean(
    draft && meals.data && savedKinds(slots).length && allValid && !change.isPending,
  );

  function store(next?: DayDraft) {
    latestDraft.current = next;
    setDraft(next);
    setStorageAvailable(writeDayDraft(storageKey, next));
  }

  function editSlot(kind: MealKind, slot: DraftSlot) {
    change.reset();
    setMessage('');
    store({
      requestId: crypto.randomUUID(),
      slots: { ...latestDraft.current?.slots, [kind]: slot },
    });
  }

  /** Changes a meal from its newest state, so edits made while waiting are kept. */
  function updateSlot(kind: MealKind, update: (slot: DraftSlot) => DraftSlot) {
    const current = latestDraft.current?.slots[kind] ?? draftSlot(records.get(kind));
    const next = update(current);
    if (next !== current) editSlot(kind, next);
  }

  function saveDay() {
    if (!draft || !canSave) return;
    setMessage('');
    change.mutate(dayInput(date, draft, slots), {
      onSuccess: () => {
        setEditor(undefined);
        store();
        setMessage('식사를 저장했어요.');
      },
    });
  }

  function revertDraft() {
    if (!window.confirm('이 날짜의 임시저장 내용을 지울까요?')) return;
    change.reset();
    store();
    setEditor(undefined);
    setMessage('');
  }

  function renderSlot(kind: MealKind) {
    const slot = slots[kind];
    const ready = hasMeal(slot);
    const snacks = kind === 'SNACK';
    const count = slot.items.length + (slot.school?.menu.length ?? 0);
    const energy = slotEnergy(slot);
    const schoolKcal = energy.schoolKcal;
    const menu = snacks ? undefined : schoolMenus.data?.meals.find((meal) => meal.kind === kind);
    const schoolRecorded =
      Boolean(slot.school) || slot.items.some((item) => item.source === 'SCHOOL');
    // One-tap add, only while this meal has no school menu yet and the dishes still fit.
    const quickSchool =
      school.data && menu?.items.length && !schoolRecorded && menu.items.length <= 40 - count
        ? { ...school.data, menu }
        : undefined;
    return (
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-medium">
            {mealLabels[kind]} {snacks && <span className={mealMuted}>선택</span>}
          </h3>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              className={mealButton}
              disabled={change.isPending}
              aria-expanded={editor === kind}
              onClick={() => setEditor(editor === kind ? undefined : kind)}
            >
              {editor === kind ? '닫기' : count ? '음식 수정' : '음식 담기'}
            </button>
            {!snacks && (
              <button
                type="button"
                aria-pressed={slot.skipped}
                className={slot.skipped ? mealPrimary : mealButton}
                disabled={change.isPending}
                onClick={() =>
                  editSlot(kind, {
                    previous: slot.previous,
                    items: [],
                    skipped: !slot.skipped,
                  })
                }
              >
                안 먹었어요
              </button>
            )}
            {snacks && (count > 0 || pendingInput(slot)) && (
              <button
                type="button"
                className={mealButton}
                disabled={change.isPending}
                onClick={() =>
                  editSlot(kind, { previous: slot.previous, items: [], skipped: false })
                }
              >
                간식 비우기
              </button>
            )}
            {quickSchool && (
              <button
                type="button"
                className={cn(mealButton, 'px-3')}
                disabled={change.isPending}
                title={`${mealLabels[kind]} 급식 바로 담기`}
                aria-label={`${mealLabels[kind]} 급식 바로 담기: ${quickSchool.menu.items.join(', ')}`}
                onClick={() =>
                  editSlot(kind, {
                    ...slot,
                    skipped: false,
                    school: {
                      officeCode: quickSchool.officeCode,
                      schoolCode: quickSchool.schoolCode,
                      menu: quickSchool.menu.items,
                      mealKcal: quickSchool.menu.mealKcal,
                    },
                  })
                }
              >
                <span aria-hidden="true" className="font-bold">
                  +
                </span>{' '}
                급식
              </button>
            )}
          </div>
        </div>
        {slot.skipped ? (
          <p className={mealMuted}>안 먹었어요</p>
        ) : ready ? (
          <>
            {schoolKcal != null && (
              <p className={mealMuted}>
                학교 제공 한 끼 열량 · {schoolKcal.toLocaleString('ko-KR')} kcal
              </p>
            )}
            {energy.counted > 0 && (
              <p className={mealMuted}>
                계산한 에너지 합계 {energy.total} kcal
                {schoolKcal != null && ' (급식 포함)'}
              </p>
            )}
            <ul className="max-h-32 space-y-1 overflow-y-auto text-sm">
              {slot.items.map((item) => (
                <li key={item.key} className="break-words">
                  {item.name}
                  {item.source !== 'SCHOOL' && item.legacyEnergy === undefined && (
                    <span className={mealMuted}> · {item.portions}인분</span>
                  )}
                </li>
              ))}
              {slot.school && <li className={mealMuted}>급식 · {slot.school.menu.join(' · ')}</li>}
            </ul>
          </>
        ) : (
          <p className={mealMuted}>
            {pendingInput(slot) ? '입력 중인 음식이 있어요.' : '아직 입력하지 않았어요.'}
          </p>
        )}
        {editor === kind && (
          <MealEditor
            key={kind}
            userId={userId}
            date={date}
            kind={kind}
            draft={slot}
            busy={change.isPending}
            onChange={(next) => editSlot(kind, next)}
            onUpdate={(update) => updateSlot(kind, update)}
          />
        )}
      </div>
    );
  }

  function show(kind: MainMealKind) {
    setPicked(kind);
    // An editor open on another main meal would keep the row tall while hidden beside it.
    if (editor && editor !== 'SNACK' && editor !== kind) setEditor(undefined);
  }

  function move(step: number, focusTab = false) {
    const next = mainMealKinds[index + step];
    if (!next) return;
    show(next);
    if (focusTab) document.getElementById(`meal-tab-${next}`)?.focus();
  }

  // Drag (mouse) or swipe (touch) the row of meal cards sideways. Gestures that start on inputs,
  // buttons or links stay with those controls.
  function startSwipe(event: PointerEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement;
    if (event.button !== 0 || target.closest('input, select, textarea, button, a')) return;
    swipe.current = { id: event.pointerId, x: event.clientX, y: event.clientY, dragging: false };
  }

  function dragSwipe(event: PointerEvent<HTMLDivElement>) {
    const start = swipe.current;
    const row = track.current;
    if (!start || !row || start.id !== event.pointerId) return;
    const dx = event.clientX - start.x;
    if (!start.dragging) {
      if (Math.abs(dx) < 6 || Math.abs(dx) < Math.abs(event.clientY - start.y)) return;
      start.dragging = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      event.currentTarget.dataset.dragging = 'true';
    }
    // The row follows the pointer one to one, with resistance past the first and last meal.
    const edge = (dx > 0 && index === 0) || (dx < 0 && index === mainMealKinds.length - 1);
    row.style.transform = `${slideTransform(index)} translateX(${edge ? dx * 0.25 : dx}px)`;
  }

  function endSwipe(event: PointerEvent<HTMLDivElement>) {
    const start = swipe.current;
    if (!start || start.id !== event.pointerId) return;
    swipe.current = null;
    delete event.currentTarget.dataset.dragging;
    if (track.current) track.current.style.transform = slideTransform(index);
    const dx = event.clientX - start.x;
    const width = event.currentTarget.clientWidth;
    // A quarter of the card, or a short flick, is enough to change meals.
    if (start.dragging && Math.abs(dx) > Math.min(80, width * 0.25)) move(dx < 0 ? 1 : -1);
  }

  return (
    <section aria-labelledby="meal-records-title" className="space-y-3">
      <h2 id="meal-records-title" className="text-lg font-semibold">
        식사 기록
      </h2>
      {meals.isPending && (
        <p role="status" className={mealMuted}>
          식사 기록을 불러오는 중…
        </p>
      )}
      {meals.isError && (
        <p role="alert" className={mealAlert}>
          식사 기록을 불러오지 못했어요.
          <button className={mealButton} type="button" onClick={() => void meals.refetch()}>
            다시 시도
          </button>
        </p>
      )}
      {meals.data && (
        <>
          <p className={mealMuted}>아침·점심·저녁 {completed}/3</p>
          <div className="space-y-3">
            <div
              role="tablist"
              aria-label="끼니 선택"
              className="grid grid-cols-3 gap-1 rounded-xl bg-[#e8f0f2] p-1"
              onKeyDown={(event) => {
                const step = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
                if (!step) return;
                event.preventDefault();
                move(step, true);
              }}
            >
              {mainMealKinds.map((kind) => (
                <button
                  key={kind}
                  id={`meal-tab-${kind}`}
                  type="button"
                  role="tab"
                  aria-selected={kind === current}
                  aria-controls="meal-card"
                  tabIndex={kind === current ? 0 : -1}
                  onClick={() => show(kind)}
                  className={cn(
                    'flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-lg text-sm font-medium focus-visible:outline-2 focus-visible:outline-[#397ea9]',
                    kind === current
                      ? 'bg-white font-bold text-[#1b2a31] shadow-sm'
                      : 'text-[#4a5f69] hover:bg-white/60',
                  )}
                >
                  {mealLabels[kind]}
                  {hasMeal(slots[kind]) && (
                    <span aria-label="입력함" className="text-[#2f7d57]">
                      ✓
                    </span>
                  )}
                </button>
              ))}
            </div>
            <div
              id="meal-card"
              role="tabpanel"
              aria-labelledby={`meal-tab-${current}`}
              aria-roledescription="넘길 수 있는 끼니 카드"
              onPointerDown={startSwipe}
              onPointerMove={dragSwipe}
              onPointerUp={endSwipe}
              onPointerCancel={endSwipe}
              className="group/row -mx-1 cursor-grab touch-pan-y overflow-hidden py-1 data-[dragging=true]:cursor-grabbing data-[dragging=true]:select-none"
            >
              <div
                ref={track}
                className="flex items-start transition-transform duration-300 ease-out group-data-[dragging=true]/row:transition-none motion-reduce:transition-none"
                style={{ transform: slideTransform(index) }}
              >
                {mainMealKinds.map((kind) => {
                  const active = kind === current;
                  return (
                    <div
                      key={kind}
                      className="relative shrink-0 px-1"
                      style={{ width: `${SLIDE_WIDTH}%` }}
                    >
                      <div
                        inert={!active}
                        className={cn(
                          'rounded-xl border bg-white p-4 transition duration-300 motion-reduce:transition-none',
                          active
                            ? 'border-[#c9d6da] shadow-[0_4px_14px_rgb(31_51_71/0.08)]'
                            : 'scale-[0.96] border-[#d9e3e6] opacity-55',
                        )}
                      >
                        {renderSlot(kind)}
                      </div>
                      {!active && (
                        // The visible edge of a neighbouring meal also moves to it when clicked.
                        <button
                          type="button"
                          tabIndex={-1}
                          aria-label={`${mealLabels[kind]}으로 넘기기`}
                          onClick={() => show(kind)}
                          className="absolute inset-0 cursor-pointer rounded-xl"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
            <div aria-hidden="true" className="flex justify-center gap-1.5">
              {mainMealKinds.map((kind) => (
                <span
                  key={kind}
                  className={cn(
                    'h-1.5 rounded-full transition-all duration-300',
                    kind === current ? 'w-5 bg-[#397ea9]' : 'w-1.5 bg-[#c9d6da]',
                  )}
                />
              ))}
            </div>
          </div>
          <div className="rounded-xl border border-[#d9e3e6] bg-white p-4">
            {renderSlot('SNACK')}
          </div>
          <div className="space-y-2 border-t border-[#d9e3e6] pt-4">
            {message && (
              <p role="status" className="text-sm text-[#2f7d57]">
                {message}
              </p>
            )}
            {change.isError && (
              <p role="alert" className={mealAlert}>
                {mealError(
                  change.error,
                  '저장 결과를 확인하지 못했어요. 초안이 남아 있으니 다시 시도해 주세요.',
                )}
              </p>
            )}
            {hasPendingInput && <p className={mealMuted}>직접 입력한 음식은 담기를 눌러 주세요.</p>}
            {!hasPendingInput && !allValid && (
              <p className={mealAlert}>입력한 열량 값을 확인해 주세요.</p>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className={mealPrimary} disabled={!canSave} onClick={saveDay}>
                {change.isPending ? '저장 중…' : '식사 저장'}
              </button>
              {draft && (
                <button
                  type="button"
                  className={mealButton}
                  disabled={change.isPending}
                  onClick={revertDraft}
                >
                  초안 되돌리기
                </button>
              )}
            </div>
            {draft && (
              <p role="status" className={mealMuted}>
                {storageAvailable
                  ? '이 브라우저에 임시저장됨'
                  : '임시저장할 수 없어요. 페이지를 닫으면 입력이 사라질 수 있어요.'}
              </p>
            )}
          </div>
        </>
      )}
    </section>
  );
}

export function MealPanel() {
  const session = useSession();
  const today = koreanDate.format(new Date());
  const [selectedDate, setSelectedDate] = useState<string>();
  const date = selectedDate ?? today;

  return (
    <div className="mt-8 max-w-2xl space-y-6 scheme-light">
      <label className="inline-flex flex-wrap items-center gap-3 text-sm font-medium">
        기록 날짜
        <input
          type="date"
          className={cn(mealInput, 'w-auto')}
          value={date}
          max={today}
          min="1900-01-01"
          onChange={(event) => {
            const input = event.currentTarget;
            if (input.validity.valid && input.value) setSelectedDate(input.value);
          }}
        />
      </label>
      {session.data && (
        <DayMeals
          key={`${session.data.user.id}:${date}`}
          userId={session.data.user.id}
          date={date}
          today={today}
        />
      )}
      <footer className="flex flex-wrap gap-x-4 gap-y-2 border-t border-current/15 pt-4 text-xs">
        <a
          href="https://various.foodsafetykorea.go.kr/nutrient/"
          className="underline underline-offset-4"
          target="_blank"
          rel="noreferrer"
        >
          식품영양성분 데이터베이스(K-FCDB)
        </a>
      </footer>
    </div>
  );
}
