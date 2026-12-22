'use client';

import { useRef, useState, type FormEvent } from 'react';

import {
  formatCaffeineMg,
  useCaffeineCatalog,
  useTodayCaffeine,
  type CaffeineCategory,
  type CaffeineDay,
  type CaffeineRecord,
} from '@/entities/caffeine';
import { useSession } from '@/entities/session';
import { cn } from '@/shared/lib';

import {
  MAX_PICK_QUANTITY,
  remainingPicks,
  setPickQuantity,
  togglePick,
  type CaffeinePick,
} from '../model/caffeine-picks';
import {
  CaffeineQuantitySaveError,
  caffeineSaveError,
  useRecordCaffeine,
  type CaffeineChange,
} from '../model/use-record-caffeine';
import { CaffeineProductGrid } from './caffeine-product-grid';

const koreanTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Seoul',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const panel = 'rounded-xl border border-[#d9e3e6] bg-[#f2f6f5] p-5 sm:p-6';
const field =
  'min-h-11 w-full rounded-lg border border-[#c9d6da] bg-white px-3 py-2 text-sm text-[#1b2a31] placeholder:text-[#8a9aa2] focus-visible:border-[#397ea9] focus-visible:outline-2 focus-visible:outline-[#397ea9] aria-invalid:border-[#c4553f] disabled:bg-[#f2f6f5] disabled:text-[#6d828b]';
const button =
  'min-h-11 cursor-pointer rounded-lg border border-[#c9d6da] bg-white px-4 py-2 text-sm text-[#1b2a31] hover:bg-[#e8f0f2] focus-visible:outline-2 focus-visible:outline-[#397ea9] disabled:cursor-default disabled:opacity-50';
const selected = 'border-[#397ea9] bg-[#e3eef5] font-medium text-[#1f5577] hover:bg-[#d6e6f0]';
const categories: { value: CaffeineCategory | 'all'; label: string }[] = [
  { value: 'all', label: '전체' },
  { value: 'coffee', label: '커피' },
  { value: 'energy', label: '에너지 음료' },
];

function savedCount(change: CaffeineChange | undefined) {
  return change?.kind === 'save' ? change.items.reduce((sum, item) => sum + item.quantity, 0) : 0;
}

function drinkSearch(value: string) {
  return value.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
}

function CaffeineEditor({ day, userId }: { day: CaffeineDay; userId: string }) {
  const catalog = useCaffeineCatalog(userId);
  const change = useRecordCaffeine(userId);
  const heading = useRef<HTMLHeadingElement>(null);
  const [mode, setMode] = useState<'catalog' | 'manual'>('catalog');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<CaffeineCategory | 'all'>('all');
  const [picks, setPicks] = useState<CaffeinePick[]>([]);
  const [drinkName, setDrinkName] = useState('');
  const [mg, setMg] = useState('');
  const [editId, setEditId] = useState<string>();

  const terms = search.trim().split(/\s+/).map(drinkSearch);
  const matching = (catalog.data ?? []).filter((product) => {
    if (category !== 'all' && product.category !== category) return false;
    const label = drinkSearch(`${product.brand} ${product.name} ${product.servingLabel}`);
    return terms.every((term) => label.includes(term));
  });
  // Chosen drinks in the order they were picked, skipping any no longer in the catalog.
  const chosen = picks.flatMap((pick) => {
    const product = catalog.data?.find((item) => item.id === pick.id);
    return product ? [{ ...pick, product }] : [];
  });
  const canSave = mode === 'catalog' ? chosen.length > 0 : Boolean(drinkName.trim() && mg !== '');
  const saveCount =
    mode === 'catalog' && !editId ? chosen.reduce((sum, pick) => sum + pick.quantity, 0) : 1;
  const chosenMg = chosen.reduce((sum, pick) => sum + pick.product.caffeineMg * pick.quantity, 0);

  function resetForm() {
    setEditId(undefined);
    setSearch('');
    setPicks([]);
    setDrinkName('');
    setMg('');
  }

  function startEdit(record: CaffeineRecord) {
    const hasProduct = catalog.data?.some((item) => item.id === record.catalogId);
    change.reset();
    setEditId(record.id);
    setMode(hasProduct ? 'catalog' : 'manual');
    setSearch('');
    setPicks(hasProduct && record.catalogId ? [{ id: record.catalogId, quantity: 1 }] : []);
    setDrinkName(record.drinkName);
    setMg(String(record.caffeineMg));
    heading.current?.focus();
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSave || change.isPending) return;
    const editedRecord = day.records.find((record) => record.id === editId);
    const consumedTime = editedRecord
      ? koreanTime.format(new Date(editedRecord.consumedAt))
      : undefined;
    const base = { recordDate: day.recordDate, consumedTime };
    const sent = mode === 'catalog' ? chosen.map(({ id, quantity }) => ({ id, quantity })) : [];
    const items =
      mode === 'catalog'
        ? sent.map(({ id, quantity }) => ({
            input: { catalogId: id, ...base },
            quantity: editId ? 1 : quantity,
          }))
        : [
            {
              input: { drinkName: drinkName.trim(), caffeineMg: Number(mg), ...base },
              quantity: 1,
            },
          ];
    change.mutate(
      { kind: 'save', id: editId, items },
      {
        onSuccess: resetForm,
        onError: (error) => {
          if (!(error instanceof CaffeineQuantitySaveError)) return;
          if (error.uncertain) resetForm();
          else setPicks(remainingPicks(sent, error.savedByItem));
        },
      },
    );
  }

  function setCaffeineFree(caffeineFree: boolean) {
    change.mutate({ kind: 'caffeine-free', recordDate: day.recordDate, caffeineFree });
  }

  const freeChange = change.variables?.kind === 'caffeine-free';

  function remove(record: CaffeineRecord) {
    if (!window.confirm(`‘${record.drinkName}’ 기록을 삭제할까요?`)) return;
    change.mutate(
      { kind: 'remove', id: record.id, recordDate: day.recordDate },
      {
        onSuccess: () => {
          if (record.id === editId) resetForm();
        },
      },
    );
  }

  return (
    <div className="mt-8 max-w-3xl space-y-5">
      <section className={panel} aria-labelledby="caffeine-total-heading">
        <h2 id="caffeine-total-heading" className="text-sm text-[#4a5f69]">
          오늘 마신 카페인
        </h2>
        <p aria-live="polite" className="mt-2 text-3xl font-medium tabular-nums">
          {formatCaffeineMg(day.totalMg)}
        </p>
        <p className="mt-2 text-sm text-[#4a5f69]">{day.recordDate} · 한국 시간</p>
        {day.caffeineFree ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#d9e3e6] pt-4">
            <p className="text-sm">
              오늘은 카페인을 마시지 않았어요.
              <span className="mt-1 block text-xs text-[#4a5f69]">
                음료를 기록하면 이 표시는 사라져요.
              </span>
            </p>
            <button
              type="button"
              disabled={change.isPending}
              className={button}
              onClick={() => setCaffeineFree(false)}
            >
              취소
            </button>
          </div>
        ) : (
          !day.records.length && (
            <div className="mt-4 border-t border-[#d9e3e6] pt-4">
              <button
                type="button"
                disabled={change.isPending}
                className={button}
                onClick={() => setCaffeineFree(true)}
              >
                {change.isPending && freeChange ? '저장 중…' : '오늘은 안 마셨어요'}
              </button>
            </div>
          )
        )}
        {freeChange && change.isError && (
          <p role="alert" className="mt-3 text-sm text-[#9a3324]">
            {caffeineSaveError(change.error)}
          </p>
        )}
      </section>

      <form onSubmit={submit} className={panel}>
        <h2 ref={heading} tabIndex={-1} className="text-lg font-medium">
          {editId ? '카페인 기록 수정' : '음료 추가'}
        </h2>
        <fieldset disabled={change.isPending} className="mt-4 min-w-0 space-y-4">
          <div role="group" aria-label="입력 방식" className="flex flex-wrap gap-2">
            <button
              type="button"
              aria-pressed={mode === 'catalog'}
              className={cn(button, mode === 'catalog' && selected)}
              onClick={() => setMode('catalog')}
            >
              제품 찾기
            </button>
            <button
              type="button"
              aria-pressed={mode === 'manual'}
              className={cn(button, mode === 'manual' && selected)}
              onClick={() => setMode('manual')}
            >
              직접 입력
            </button>
          </div>

          {mode === 'catalog' ? (
            <div className="space-y-3">
              <div role="group" aria-label="음료 종류" className="flex flex-wrap gap-2">
                {categories.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={category === option.value}
                    className={cn(
                      button,
                      'min-h-9 rounded-full px-3 py-1.5',
                      category === option.value && selected,
                    )}
                    onClick={() => setCategory(option.value)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              <label htmlFor="caffeine-search" className="block text-sm">
                브랜드 또는 음료명
              </label>
              <input
                id="caffeine-search"
                type="search"
                className={field}
                placeholder="예: 핫식스, 몬스터, 아메리카노"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
              {catalog.isPending ? (
                <p role="status" className="text-sm text-[#4a5f69]">
                  제품 목록을 불러오는 중…
                </p>
              ) : catalog.isError && !catalog.data ? (
                <p role="alert" className="text-sm text-[#9a3324]">
                  제품 목록을 불러오지 못했어요. 직접 입력하거나{' '}
                  <button
                    type="button"
                    className="underline"
                    onClick={() => void catalog.refetch()}
                  >
                    다시 시도
                  </button>
                  해 주세요.
                </p>
              ) : matching.length ? (
                <CaffeineProductGrid
                  products={matching}
                  selectedIds={picks.map((pick) => pick.id)}
                  onToggle={(id) => setPicks(togglePick(picks, id, Boolean(editId)))}
                />
              ) : (
                <p className="text-sm text-[#4a5f69]">
                  검색 결과가 없어요. 직접 입력으로 추가할 수 있어요.
                </p>
              )}
              {chosen.length > 0 && (
                <div className="space-y-3 rounded-xl border border-[#397ea9]/30 bg-[#397ea9]/5 p-4 text-sm">
                  <ul aria-label="고른 음료" className="space-y-3">
                    {chosen.map(({ id, quantity, product }) => (
                      <li key={id} className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-medium break-keep">
                            {product.brand} {product.name}
                          </p>
                          <p className="mt-1 text-xs text-[#4a5f69]">
                            {product.servingLabel}당 {formatCaffeineMg(product.caffeineMg)} ·{' '}
                            <a
                              href={product.sourceUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="text-[#2f6c92] underline"
                            >
                              공식 출처<span className="sr-only"> (새 탭)</span>
                            </a>
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          {!editId && (
                            <div
                              role="group"
                              aria-label={`${product.name} 수량`}
                              className="flex items-center gap-2"
                            >
                              <button
                                type="button"
                                disabled={quantity === 1}
                                aria-label="수량 줄이기"
                                className={cn(button, 'min-w-11 px-0 text-base')}
                                onClick={() => setPicks(setPickQuantity(picks, id, quantity - 1))}
                              >
                                −
                              </button>
                              <output className="min-w-10 text-center tabular-nums">
                                {quantity}개
                              </output>
                              <button
                                type="button"
                                disabled={quantity === MAX_PICK_QUANTITY}
                                aria-label="수량 늘리기"
                                className={cn(button, 'min-w-11 px-0 text-base')}
                                onClick={() => setPicks(setPickQuantity(picks, id, quantity + 1))}
                              >
                                +
                              </button>
                            </div>
                          )}
                          <button
                            type="button"
                            aria-label={`${product.name} 빼기`}
                            className={cn(button, 'min-w-11 px-0 text-base text-[#4a5f69]')}
                            onClick={() => setPicks(togglePick(picks, id, Boolean(editId)))}
                          >
                            ×
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                  <p className="flex flex-wrap items-baseline justify-between gap-2 border-t border-[#d9e3e6] pt-3">
                    <span className="text-[#4a5f69]">
                      {editId ? '카페인 함량' : '추가할 카페인'}
                    </span>
                    <span
                      aria-live="polite"
                      className="text-xl font-semibold text-[#2f6c92] tabular-nums"
                    >
                      {formatCaffeineMg(chosenMg)}
                    </span>
                  </p>
                  <p className="text-xs text-[#4a5f69]">
                    용량이나 샷을 바꿨다면 직접 입력해 주세요.
                  </p>
                </div>
              )}
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-[1fr_10rem]">
              <label className="space-y-2 text-sm">
                <span className="block">음료 이름</span>
                <input
                  className={field}
                  required
                  maxLength={100}
                  value={drinkName}
                  onChange={(event) => setDrinkName(event.target.value)}
                  placeholder="예: 편의점 카페라떼"
                />
              </label>
              <label className="space-y-2 text-sm">
                <span className="block">카페인 함량 (mg)</span>
                <input
                  className={field}
                  type="number"
                  inputMode="decimal"
                  required
                  min={0}
                  max={9999.99}
                  step={0.01}
                  value={mg}
                  onChange={(event) => setMg(event.target.value)}
                />
              </label>
              <p className="text-xs text-[#4a5f69] sm:col-span-2">
                포장지에 적힌 함량을 참고해서 실제 마신 양에 해당하는 mg을 입력해 주세요.
              </p>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              className={cn(button, selected)}
              disabled={!canSave || change.isPending}
            >
              {change.isPending && change.variables?.kind === 'save'
                ? '저장 중…'
                : editId
                  ? '수정 저장'
                  : saveCount > 1
                    ? `${saveCount}개 기록하기`
                    : '음료 기록하기'}
            </button>
            {editId && (
              <button
                type="button"
                className={button}
                onClick={() => {
                  resetForm();
                  change.reset();
                }}
              >
                취소
              </button>
            )}
          </div>
        </fieldset>
        {!freeChange && change.isError && (
          <p role="alert" className="mt-3 text-sm text-[#9a3324]">
            {caffeineSaveError(change.error)}
          </p>
        )}
        {!freeChange && change.isSuccess && (
          <p role="status" className="mt-3 text-sm text-[#2f7d57]">
            {change.variables?.kind === 'remove'
              ? '음료 기록을 삭제했어요.'
              : savedCount(change.variables) > 1
                ? `음료 ${savedCount(change.variables)}개를 기록했어요.`
                : '음료 기록을 저장했어요.'}
          </p>
        )}
      </form>

      <section className={panel} aria-labelledby="caffeine-records-heading">
        <h2 id="caffeine-records-heading" className="text-lg font-medium">
          오늘의 음료 기록
        </h2>
        <p className="mt-2 text-sm text-[#4a5f69]">
          한국 시간 자정까지 수정하거나 삭제할 수 있어요.
        </p>
        {day.records.length ? (
          <ul className="mt-3 divide-y divide-[#d9e3e6]">
            {day.records.map((record) => (
              <li
                key={record.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div className="min-w-0">
                  <p className="break-words">
                    {record.drinkName} · {formatCaffeineMg(record.caffeineMg)}
                  </p>
                  <p className="mt-1 text-sm text-[#4a5f69]">
                    {record.servingLabel ?? '직접 입력'}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={change.isPending}
                    className={button}
                    aria-label={`${record.drinkName} 기록 수정`}
                    onClick={() => startEdit(record)}
                  >
                    수정
                  </button>
                  <button
                    type="button"
                    disabled={change.isPending}
                    className={cn(button, 'text-[#9a3324]')}
                    aria-label={`${record.drinkName} 기록 삭제`}
                    onClick={() => remove(record)}
                  >
                    삭제
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 text-sm text-[#4a5f69]">아직 오늘 기록한 음료가 없어요.</p>
        )}
      </section>
    </div>
  );
}

export function CaffeineRecordForm() {
  const session = useSession();
  const userId = session.data?.user.id;
  const today = useTodayCaffeine(userId);
  if (today.isPending || !userId) {
    return (
      <p role="status" className="mt-8 text-sm text-[#4a5f69]">
        오늘 기록을 불러오는 중…
      </p>
    );
  }
  if (!today.data) {
    return (
      <p role="alert" className="mt-8 text-sm text-[#9a3324]">
        오늘 기록을 불러오지 못했어요.{' '}
        <button type="button" className="underline" onClick={() => void today.refetch()}>
          다시 시도
        </button>
      </p>
    );
  }
  return (
    <CaffeineEditor key={`${userId}:${today.data.recordDate}`} day={today.data} userId={userId} />
  );
}
