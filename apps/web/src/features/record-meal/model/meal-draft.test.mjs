import assert from 'node:assert/strict';
import test from 'node:test';

import {
  canSaveSlot,
  dayInput,
  savedKinds,
  draftSlot,
  hasMeal,
  mainMealKinds,
  mealAt,
  openingMeal,
  readDayDraft,
  slotEnergy,
  writeDayDraft,
} from './meal-draft.ts';

test('skipped is explicit and unfinished manual input cannot be saved', () => {
  const empty = draftSlot();
  const slots = {
    BREAKFAST: { ...empty, skipped: true },
    LUNCH: {
      ...empty,
      items: [
        {
          key: 'x',
          name: '김밥',
          source: 'MANUAL',
          input: { name: '김밥' },
          portions: 1,
          kcal: '',
        },
      ],
    },
    DINNER: { ...empty, skipped: true },
    SNACK: empty,
  };
  assert.equal(mainMealKinds.filter((kind) => hasMeal(slots[kind])).length, 3);
  assert.equal(canSaveSlot({ ...empty, manualName: '간식' }), false);
  const request = dayInput('2026-11-25', { requestId: 'stable-retry-id', slots }, slots);
  assert.equal(request.meals.length, 3);
  assert.equal(request.meals[0].skipped, true);
  assert.equal(request.meals[1].items[0].name, '김밥');
  assert.equal(request.requestId, 'stable-retry-id');
});

test('only answered or already saved meals are sent', () => {
  const empty = draftSlot();
  const lunch = {
    ...empty,
    items: [
      { key: 'x', name: '김밥', source: 'MANUAL', input: { name: '김밥' }, portions: 1, kcal: '' },
    ],
  };
  const slots = { BREAKFAST: empty, LUNCH: lunch, DINNER: empty, SNACK: empty };
  assert.deepEqual(savedKinds(slots), ['LUNCH']);
  const cleared = { ...slots, DINNER: { ...empty, previous: { id: 'd', revision: 2 } } };
  const request = dayInput('2026-11-25', { requestId: 'r', slots: cleared }, cleared);
  assert.deepEqual(
    request.meals.map(({ kind, items }) => [kind, items.length]),
    [
      ['LUNCH', 1],
      ['DINNER', 0],
    ],
  );
  assert.deepEqual(savedKinds({ ...slots, LUNCH: empty }), []);
});

test('a browser draft survives reopening and carries no state into another date key', (context) => {
  const data = new Map();
  globalThis.window = {
    localStorage: {
      setItem: (key, value) => data.set(key, value),
      getItem: (key) => data.get(key) ?? null,
      removeItem: (key) => data.delete(key),
    },
  };
  context.after(() => {
    delete globalThis.window;
  });
  const draft = {
    requestId: 'same-on-retry',
    slots: { BREAKFAST: { ...draftSlot(), manualName: '계란' } },
  };
  assert.equal(writeDayDraft('user:today', draft), true);
  assert.deepEqual(readDayDraft('user:today'), JSON.parse(JSON.stringify(draft)));
  assert.equal(readDayDraft('user:yesterday'), undefined);
  assert.equal(readDayDraft('another-user:today'), undefined);
  writeDayDraft('user:today');
  assert.equal(readDayDraft('user:today'), undefined);
});

test('a draft from the old food catalog becomes typed foods the server accepts', (context) => {
  const data = new Map();
  globalThis.window = {
    localStorage: {
      setItem: (key, value) => data.set(key, value),
      getItem: (key) => data.get(key) ?? null,
      removeItem: (key) => data.delete(key),
    },
  };
  context.after(() => {
    delete globalThis.window;
  });
  const old = {
    key: 'k',
    name: '김치찌개',
    source: 'CATALOG',
    input: { foodId: 'D000123' },
    portions: 2,
    kcal: '210',
    referenceUrl: 'https://example.com',
  };
  writeDayDraft('user:today', {
    requestId: 'r',
    slots: { LUNCH: { items: [old], skipped: false } },
  });
  const draft = readDayDraft('user:today');
  const [item] = draft.slots.LUNCH.items;
  assert.equal(item.source, 'MANUAL');
  assert.deepEqual(item.input, { name: '김치찌개' });
  const slots = {
    BREAKFAST: draftSlot(),
    LUNCH: draft.slots.LUNCH,
    DINNER: draftSlot(),
    SNACK: draftSlot(),
  };
  const [lunch] = dayInput('2026-12-22', draft, slots).meals;
  assert.deepEqual(lunch.items, [{ name: '김치찌개', portions: 2, kcalPerPortion: 210 }]);
});

const dish = (name, source, extra = {}) => ({
  key: name,
  name,
  source,
  input: { name },
  portions: 1,
  kcal: '',
  ...extra,
});

test('a picked school meal adds its whole-meal kcal to the total', () => {
  const energy = slotEnergy({
    items: [dish('바나나우유', 'MANUAL', { kcal: '200' })],
    school: { officeCode: 'B10', schoolCode: '1', menu: ['밥', '국', '김치'], mealKcal: 750.5 },
  });
  assert.deepEqual(energy, { total: 950.5, counted: 4, dishes: 4, schoolKcal: 750.5 });
});

test('saved school dishes count once through their shared meal kcal', () => {
  const energy = slotEnergy({
    items: [
      dish('밥', 'SCHOOL', { schoolMealKcal: 680 }),
      dish('국', 'SCHOOL', { schoolMealKcal: 680 }),
      dish('사과', 'MANUAL', { kcal: '50', portions: 2 }),
      dish('과자', 'MANUAL'),
    ],
  });
  assert.deepEqual(energy, { total: 780, counted: 3, dishes: 4, schoolKcal: 680 });
});

test('a school meal without kcal from NEIS leaves its dishes out of the total', () => {
  const energy = slotEnergy({
    items: [],
    school: { officeCode: 'B10', schoolCode: '1', menu: ['밥', '국'], mealKcal: null },
  });
  assert.deepEqual(energy, { total: 0, counted: 0, dishes: 2, schoolKcal: null });
});

test('the meal card follows the time in Korea', () => {
  // Korea is UTC+9: 01:29Z is 10:29 and 06:59Z is 15:59 there.
  assert.equal(mealAt(new Date('2026-12-21T01:29:00Z')), 'BREAKFAST');
  assert.equal(mealAt(new Date('2026-12-21T01:30:00Z')), 'LUNCH');
  assert.equal(mealAt(new Date('2026-12-21T06:59:00Z')), 'LUNCH');
  assert.equal(mealAt(new Date('2026-12-21T07:00:00Z')), 'DINNER');
  assert.equal(mealAt(new Date('2026-12-20T15:30:00Z')), 'BREAKFAST');
});

test('a past day opens on its first unanswered meal', () => {
  const now = new Date('2026-12-21T12:00:00Z');
  const empty = draftSlot();
  const done = { ...empty, skipped: true };
  const slots = { BREAKFAST: done, LUNCH: empty, DINNER: empty };
  assert.equal(openingMeal('2026-12-21', '2026-12-21', now, slots), 'DINNER');
  assert.equal(openingMeal('2026-12-20', '2026-12-21', now, slots), 'LUNCH');
  assert.equal(
    openingMeal('2026-12-20', '2026-12-21', now, { BREAKFAST: done, LUNCH: done, DINNER: done }),
    'BREAKFAST',
  );
});
