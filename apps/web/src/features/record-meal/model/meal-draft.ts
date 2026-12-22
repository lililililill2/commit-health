import type { MealKind, MealRecord } from '@/entities/meal';

import type { FoodInput, MealDayInput, SchoolRef } from './meal-actions';

export type DraftItem = {
  key: string;
  name: string;
  source: MealRecord['items'][number]['source'];
  input: FoodInput;
  portions: number;
  kcal: string;
  referenceUrl?: string;
  legacyEnergy?: number | null;
  schoolMealKcal?: number | null;
};

export type DraftSlot = {
  items: DraftItem[];
  skipped: boolean;
  school?: SchoolRef & { menu: string[]; mealKcal: number | null };
  previous?: { id: string; revision: number };
  manualName?: string;
  manualKcal?: string;
};

export type DraftSlots = Partial<Record<MealKind, DraftSlot>>;
export type DayDraft = { requestId: string; slots: DraftSlots };
export const mainMealKinds = ['BREAKFAST', 'LUNCH', 'DINNER'] as const;
export type MainMealKind = (typeof mainMealKinds)[number];

const koreanClock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Seoul',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** The main meal for a moment in Korea: until 10:30 breakfast, until 16:00 lunch, then dinner. */
export function mealAt(now: Date): MainMealKind {
  const [hour, minute] = koreanClock.format(now).split(':').map(Number);
  const minutes = hour * 60 + minute;
  if (minutes < 10 * 60 + 30) return 'BREAKFAST';
  if (minutes < 16 * 60) return 'LUNCH';
  return 'DINNER';
}

/**
 * The meal card to show first: today follows the clock; a past day opens on its first meal
 * that still needs an answer, or breakfast when all three are done.
 */
export function openingMeal(
  date: string,
  today: string,
  now: Date,
  slots: Record<MainMealKind, DraftSlot>,
): MainMealKind {
  if (date === today) return mealAt(now);
  return mainMealKinds.find((kind) => !hasMeal(slots[kind])) ?? 'BREAKFAST';
}

export function draftSlot(record?: MealRecord): DraftSlot {
  return {
    previous: record && { id: record.id, revision: record.revision },
    skipped: Boolean(record && record.kind !== 'SNACK' && !record.items.length),
    items: (record?.items ?? []).map((item) => ({
      key: item.id,
      name: item.name,
      source: item.source,
      input: { savedId: item.id },
      portions: item.source === 'SCHOOL' ? 1 : (item.portions ?? 1),
      kcal: item.source === 'SCHOOL' ? '' : String(item.kcalPerPortion ?? ''),
      referenceUrl: item.source === 'CATALOG' ? item.servingSourceUrl : undefined,
      legacyEnergy:
        item.source === 'CATALOG' && item.portions == null ? (item.energyKcal ?? null) : undefined,
      schoolMealKcal: item.source === 'SCHOOL' ? item.schoolMealKcal : undefined,
    })),
  };
}

export function readKcal(value: string) {
  if (!value.trim()) return null;
  const kcal = Number(value);
  return /^(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/u.test(value.trim()) && kcal <= 10000 ? kcal : NaN;
}

export function itemEnergy(item: DraftItem) {
  if (item.legacyEnergy !== undefined) return item.legacyEnergy;
  const kcal = readKcal(item.kcal);
  return kcal == null || Number.isNaN(kcal) ? null : Math.round(kcal * item.portions * 100) / 100;
}

/**
 * Energy of one meal. NEIS gives a school lunch one kcal for the whole meal, not per dish, so the
 * school dishes count as covered by that meal kcal instead of being left out of the total.
 */
export function slotEnergy(slot: Pick<DraftSlot, 'items' | 'school'>) {
  const schoolItems = slot.items.filter((item) => item.source === 'SCHOOL');
  const schoolCount = slot.school ? slot.school.menu.length : schoolItems.length;
  const schoolKcal =
    slot.school?.mealKcal ??
    schoolItems.find((item) => item.schoolMealKcal != null)?.schoolMealKcal;
  const energies = slot.items
    .filter((item) => item.source !== 'SCHOOL')
    .map(itemEnergy)
    .filter((energy) => energy !== null);
  const total = energies.reduce((sum, energy) => sum + energy, schoolKcal ?? 0);
  return {
    total: Math.round(total * 100) / 100,
    /** Dishes whose energy is in the total. */
    counted: energies.length + (schoolKcal != null ? schoolCount : 0),
    dishes: slot.items.length - schoolItems.length + schoolCount,
    schoolKcal: schoolKcal ?? null,
  };
}

export function hasMeal(slot: DraftSlot) {
  return slot.skipped || Boolean(slot.items.length || slot.school);
}

export function pendingInput(slot: DraftSlot) {
  return Boolean(slot.manualName?.trim() || slot.manualKcal?.trim());
}

export function canSaveSlot(slot: DraftSlot) {
  return !pendingInput(slot) && slot.items.every((item) => !Number.isNaN(readKcal(item.kcal)));
}

/** Meals to send: ones answered now, and saved ones (sent empty they are cleared). */
export function savedKinds(slots: Record<MealKind, DraftSlot>): MealKind[] {
  return ([...mainMealKinds, 'SNACK'] as const).filter(
    (kind) => hasMeal(slots[kind]) || Boolean(slots[kind].previous),
  );
}

export function dayInput(
  date: string,
  draft: DayDraft,
  slots: Record<MealKind, DraftSlot>,
): MealDayInput {
  const kinds = savedKinds(slots);
  return {
    date,
    requestId: draft.requestId,
    meals: kinds.map((kind) => {
      const { school, items, previous, skipped } = slots[kind];
      return {
        kind,
        previous,
        skipped,
        school: school && {
          officeCode: school.officeCode,
          schoolCode: school.schoolCode,
          menu: school.menu,
        },
        items: items.map((item) => {
          if (item.source === 'SCHOOL' || item.legacyEnergy !== undefined) return item.input;
          return {
            ...item.input,
            portions: item.portions,
            ...(item.referenceUrl ? {} : { kcalPerPortion: readKcal(item.kcal) }),
          };
        }),
      };
    }),
  };
}

/**
 * Drafts saved before the food catalog was removed may hold `{ foodId }` items, which the server
 * now refuses; they become typed foods with the kcal they showed.
 */
function withoutCatalogFoods(draft: DayDraft): DayDraft {
  const slots: DraftSlots = {};
  for (const [kind, slot] of Object.entries(draft.slots) as [MealKind, DraftSlot][]) {
    slots[kind] = slot && {
      ...slot,
      items: slot.items.map((item) =>
        'foodId' in item.input
          ? {
              ...item,
              source: 'MANUAL',
              input: { name: item.name },
              referenceUrl: undefined,
            }
          : item,
      ),
    };
  }
  return { ...draft, slots };
}

export function readDayDraft(key: string): DayDraft | undefined {
  try {
    const value = window.localStorage.getItem(key);
    if (!value) return;
    const parsed = JSON.parse(value) as { expires: number; draft: DayDraft };
    if (parsed.expires > Date.now() && parsed.draft?.requestId && parsed.draft.slots)
      return withoutCatalogFoods(parsed.draft);
    window.localStorage.removeItem(key);
  } catch {
    // An unavailable browser store must not stop editing.
  }
}

export function writeDayDraft(key: string, draft?: DayDraft) {
  try {
    if (draft) {
      window.localStorage.setItem(
        key,
        JSON.stringify({
          draft,
          expires: Date.now() + 7 * 86_400_000,
        }),
      );
    } else {
      window.localStorage.removeItem(key);
    }
    return true;
  } catch {
    return false;
  }
}
