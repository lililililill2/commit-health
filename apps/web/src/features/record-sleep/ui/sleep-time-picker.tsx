import { useLayoutEffect, useRef, type KeyboardEvent, type PointerEvent } from 'react';

import { shiftSleepTime } from '@/entities/sleep';
import { cn } from '@/shared/lib';

const hours = Array.from({ length: 24 }, (_, hour) => String(hour).padStart(2, '0'));
const minutes = ['00', '15', '30', '45'];

// The viewport is three rows tall with a row of padding at each end.
function rowHeight(viewport: HTMLDivElement) {
  return viewport.clientHeight / 3;
}

function centeredIndex(viewport: HTMLDivElement, lastIndex: number) {
  return Math.max(0, Math.min(lastIndex, Math.round(viewport.scrollTop / rowHeight(viewport))));
}

function TimeWheel({
  label,
  unit,
  options,
  value,
  previewValue = options[0],
  disabled = false,
  onChange,
}: {
  label: string;
  unit: string;
  options: string[];
  value: string;
  previewValue?: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const drag = useRef<{ pointerId: number; y: number; top: number; moved: boolean } | null>(null);
  const ignoreClick = useRef(false);
  const index = options.indexOf(value);
  const wheelIndex = index < 0 ? options.indexOf(previewValue) : index;
  const lastIndex = options.length - 1;

  useLayoutEffect(() => {
    const element = viewport.current;
    if (element && centeredIndex(element, lastIndex) !== wheelIndex)
      element.scrollTop = wheelIndex * rowHeight(element);
  }, [wheelIndex, lastIndex]);

  function select(element: HTMLDivElement, next: number) {
    const clamped = Math.max(0, Math.min(lastIndex, next));
    element.scrollTop = clamped * rowHeight(element);
    if (clamped !== index) onChange(options[clamped]);
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (disabled) return;
    const move = {
      ArrowUp: wheelIndex + 1,
      ArrowDown: wheelIndex - 1,
      Home: 0,
      End: lastIndex,
      Enter: wheelIndex,
      ' ': wheelIndex,
    };
    if (!Object.hasOwn(move, event.key)) return;
    event.preventDefault();
    select(event.currentTarget, move[event.key as keyof typeof move]);
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    ignoreClick.current = false;
    if (disabled || event.pointerType !== 'mouse' || event.button !== 0) return;
    drag.current = {
      pointerId: event.pointerId,
      y: event.clientY,
      top: event.currentTarget.scrollTop,
      moved: false,
    };
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId || !(event.buttons & 1)) return;
    const distance = event.clientY - current.y;
    if (!current.moved && Math.abs(distance) < 5) return;
    const element = event.currentTarget;
    if (!current.moved) {
      current.moved = true;
      ignoreClick.current = true;
      element.dataset.dragging = 'true';
      element.setPointerCapture(event.pointerId);
    }
    element.scrollTop = current.top - distance;
  }

  function finishDrag(event: PointerEvent<HTMLDivElement>) {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    drag.current = null;
    if (!current.moved) return;
    const element = event.currentTarget;
    const next = centeredIndex(element, lastIndex);
    element.scrollTop = next * rowHeight(element);
    delete element.dataset.dragging;
    if (next !== wheelIndex) onChange(options[next]);
  }

  return (
    <div className="relative min-w-0 flex-1 rounded-xl border border-[#d9e3e6] bg-white">
      <div
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute inset-x-1 top-11 h-11 rounded-lg border',
          index < 0 ? 'border-dashed border-[#d9e3e6]' : 'border-[#397ea9]/40 bg-[#397ea9]/10',
        )}
      />
      <div
        ref={viewport}
        role="spinbutton"
        aria-label={`${label} ${unit}`}
        aria-valuemin={0}
        aria-valuemax={Number(options[lastIndex])}
        aria-valuenow={index < 0 ? undefined : Number(value)}
        aria-valuetext={
          index < 0 ? `선택 안 함, ${previewValue}${unit}부터 표시` : `${value}${unit}`
        }
        aria-disabled={disabled}
        tabIndex={disabled ? -1 : 0}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onLostPointerCapture={finishDrag}
        onPointerLeave={() => {
          if (!drag.current?.moved) drag.current = null;
        }}
        onScroll={(event) => {
          if (disabled) return;
          const next = centeredIndex(event.currentTarget, lastIndex);
          if (next !== wheelIndex) onChange(options[next]);
        }}
        className={cn(
          'relative h-[8.25rem] snap-y snap-mandatory rounded-xl py-11 select-none [scrollbar-width:none]',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#397ea9]',
          disabled
            ? 'overflow-hidden opacity-50'
            : 'touch-pan-y cursor-grab overflow-y-auto overscroll-y-contain data-[dragging=true]:cursor-grabbing data-[dragging=true]:snap-none',
        )}
      >
        {options.map((option, i) => (
          <div
            key={option}
            aria-hidden="true"
            onClick={() => {
              if (disabled || ignoreClick.current || !viewport.current) return;
              viewport.current.focus({ preventScroll: true });
              select(viewport.current, i);
            }}
            className={cn(
              'flex h-11 snap-center items-center justify-center text-sm tabular-nums',
              i === index ? 'font-semibold text-[#1b2a31]' : 'text-[#4a5f69]',
            )}
          >
            {option}
            {unit}
          </div>
        ))}
      </div>
    </div>
  );
}

export function SleepTimePicker({
  label,
  date,
  previewHour,
  value,
  onChange,
}: {
  label: string;
  date?: string;
  previewHour: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const hour = value.slice(0, 2),
    minute = value.slice(3);
  return (
    <fieldset className="space-y-3 rounded-lg border border-[#d9e3e6] p-4">
      <legend className="px-1 text-sm">{label}</legend>
      <p className="text-sm text-[#4a5f69]">{date ?? '시각을 선택하면 날짜가 표시돼요.'}</p>
      <div className="flex items-center gap-2">
        <TimeWheel
          label={label}
          unit="시"
          options={hours}
          value={hour}
          previewValue={previewHour}
          onChange={(nextHour) => onChange(`${nextHour}:${minute || '00'}`)}
        />
        <span aria-hidden="true">:</span>
        <TimeWheel
          label={label}
          unit="분"
          options={minutes}
          value={minute}
          disabled={!hour}
          onChange={(nextMinute) => onChange(`${hour}:${nextMinute}`)}
        />
      </div>
      <div className="flex justify-center gap-2">
        {[-15, 15].map((delta) => (
          <button
            key={delta}
            type="button"
            disabled={!value}
            onClick={() => onChange(shiftSleepTime(value, delta))}
            aria-label={`${label} 15분 ${delta < 0 ? '앞당기기' : '늦추기'}`}
            className="min-h-11 rounded-lg border border-[#d9e3e6] px-3 text-sm hover:bg-[#e8f0f2] disabled:opacity-40"
          >
            {delta < 0 ? '−' : '+'}15분
          </button>
        ))}
      </div>
    </fieldset>
  );
}
