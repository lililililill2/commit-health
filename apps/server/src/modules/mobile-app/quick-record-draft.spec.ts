import { describe, expect, it } from '@jest/globals';

import { parseDraft } from './quick-record-draft.js';

// 14:20 in Korea.
const now = new Date('2026-12-27T05:20:00.000Z');
const parse = (value: unknown, at = now) => parseDraft(JSON.stringify(value), at);

describe('parseDraft', () => {
  it('keeps what was said and leaves the rest empty', () => {
    expect(
      parse({
        sleep: { bed: '00:10', wake: '07:05' },
        meals: [{ kind: 'LUNCH', name: ' 김치찌개 ', portions: 1, kcal: 400.4 }],
        drinks: [{ id: null, name: '아메리카노', mg: 150, count: 2, time: '13:00' }],
        condition: null,
      }),
    ).toEqual({
      sleep: { bedtime: '00:15', wakeTime: '07:00' },
      meals: [{ kind: 'LUNCH', name: '김치찌개', portions: 1, kcal: 400 }],
      drinks: [
        { catalogId: null, name: '아메리카노', caffeineMg: 150, time: '13:00' },
        { catalogId: null, name: '아메리카노', caffeineMg: 150, time: '13:00' },
      ],
      caffeineFree: false,
      condition: null,
      question: null,
    });
  });

  it('asks for the missing side of the sleep', () => {
    expect(parse({ sleep: { bed: '23:00', wake: null } })?.question).toBe('몇 시에 일어났어요?');
    expect(parse({ sleep: { bed: null, wake: '07:00' } })?.question).toBe('몇 시에 잠들었어요?');
    // Waking up later than now cannot be right.
    expect(parse({ sleep: { bed: '23:00', wake: '18:00' } })).toMatchObject({
      sleep: { bedtime: null, wakeTime: null },
      question: '몇 시에 자서 몇 시에 일어났어요?',
    });
  });

  it('does not round a wake time into the future', () => {
    const morning = new Date('2026-12-26T22:10:00.000Z'); // 07:10
    expect(parse({ sleep: { bed: '00:00', wake: '07:09' } }, morning)?.sleep?.wakeTime).toBe(
      '07:00',
    );
  });

  it('takes the catalog amount and never a drink time after now', () => {
    expect(
      parse({ drinks: [{ id: 'starbucks-americano-iced-tall', mg: 5, time: '20:00' }] })?.drinks,
    ).toEqual([
      {
        catalogId: 'starbucks-americano-iced-tall',
        name: '스타벅스 카페 아메리카노',
        caffeineMg: 150,
        time: '14:20',
      },
    ]);
  });

  it('drops broken values and rejects an unusable answer', () => {
    expect(
      parse({
        meals: [{ kind: 'BRUNCH', name: '빵' }, { kind: 'SNACK', name: '' }, 'x'],
        drinks: [{ name: '콜라', mg: -3 }],
        condition: { score: 300 },
      }),
    ).toMatchObject({ meals: [], drinks: [], condition: null, sleep: null });
    expect(parseDraft('미안해요', now)).toBeNull();
    expect(parseDraft('{broken}', now)).toBeNull();
  });
});
