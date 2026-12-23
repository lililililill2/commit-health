'use client';

import Image from 'next/image';
import { useEffect, useState } from 'react';

import { cn } from '@/shared/lib';

import { loadAvatarAssets } from '../model/avatar-builder';
import {
  AVATAR_OPTIONS,
  BOTTOM_PALETTE,
  HAIR_PALETTE,
  SKIN_PALETTE,
  TOP_PALETTE,
  randomAvatar,
  withBody,
  type Avatar,
  type PaletteCell,
} from '../model/avatar-options';
import { characterItem } from '../model/character-items';
import { renderAvatarThumbnails, type AvatarThumbnails } from '../model/avatar-thumbnails';
import { AvatarPreview } from './avatar-preview';

type Tab =
  | {
      part: 'skin' | 'hcol' | 'top' | 'bot';
      label: string;
      palette: readonly (PaletteCell | null)[];
    }
  | { part: 'eye' | 'mouth' | 'nose' | 'beard' | 'hair' | 'body'; label: string }
  | { part: 'prop'; label: string };

const TABS: Tab[] = [
  { part: 'skin', label: '피부색', palette: SKIN_PALETTE },
  { part: 'eye', label: '눈' },
  { part: 'mouth', label: '입' },
  { part: 'nose', label: '코' },
  { part: 'beard', label: '수염' },
  { part: 'hair', label: '머리 모양' },
  { part: 'hcol', label: '머리색', palette: HAIR_PALETTE },
  { part: 'body', label: '옷' },
  { part: 'top', label: '상의 색', palette: TOP_PALETTE },
  { part: 'bot', label: '하의 색', palette: BOTTOM_PALETTE },
  { part: 'prop', label: '소품' },
];
const PROP_LABEL: Record<Avatar['prop'], string> = {
  none: '없음',
  glasses: '안경',
  sunglasses: '선글라스',
  'santa-hat': '산타 모자',
};
const ghostButtonClass =
  'flex h-11 cursor-pointer items-center gap-2 rounded-xl border border-[#d9e3e6] bg-white px-4 text-sm font-medium text-[#1b2a31] hover:bg-[#f4f8f9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#397ea9] disabled:cursor-not-allowed disabled:opacity-50';

/**
 * 3D preview plus part tabs. Every option is available from the start, except props sold in the
 * shop: those are locked until bought, and left out while `owned` is unknown (as in onboarding).
 */
export function CharacterEditor({
  avatar,
  owned,
  onChange,
}: {
  avatar: Avatar;
  /** Shop item ids the user has bought. */
  owned?: readonly string[];
  onChange: (avatar: Avatar) => void;
}) {
  const [tab, setTab] = useState<Tab>(TABS[0]);
  const [history, setHistory] = useState<Avatar[]>([]);
  const [thumbnails, setThumbnails] = useState<AvatarThumbnails>({});

  useEffect(() => {
    let active = true;
    loadAvatarAssets()
      .then((assets) => {
        if (active) setThumbnails(renderAvatarThumbnails(assets));
      })
      // The preview shows the load error; tiles fall back to numbered labels.
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const change = (next: Avatar) => {
    setHistory((previous) => [...previous.slice(-19), avatar]);
    onChange(next);
  };
  const select = (value: string) => {
    if (tab.part === 'body') change(withBody(avatar, value as Avatar['body']));
    else change({ ...avatar, [tab.part]: value });
  };
  const undo = () => {
    const previous = history.at(-1);
    if (!previous) return;
    setHistory(history.slice(0, -1));
    onChange(previous);
  };

  const usable = (prop: Avatar['prop']) =>
    !characterItem(prop) || prop === avatar.prop || Boolean(owned?.includes(prop));
  const props = AVATAR_OPTIONS.prop.filter((prop) => owned || usable(prop));
  const values = AVATAR_OPTIONS[tab.part] as readonly string[];
  const current = avatar[tab.part];

  return (
    <div className="flex flex-col gap-8 md:flex-row md:items-start">
      <div className="relative aspect-square w-full shrink-0 overflow-hidden rounded-3xl bg-[#d4e8ed] md:w-95">
        <AvatarPreview avatar={avatar} label="내 캐릭터 미리보기" />
        <p className="pointer-events-none absolute inset-x-0 bottom-4 text-center text-[13px] leading-none font-medium text-[#4a5f69]">
          드래그해서 돌려 볼 수 있어요
        </p>
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-6">
        <div role="tablist" aria-label="꾸밀 부분" className="flex flex-wrap gap-2">
          {TABS.map((item) => (
            <button
              key={item.part}
              type="button"
              role="tab"
              aria-selected={item.part === tab.part}
              onClick={() => setTab(item)}
              className={cn(
                'cursor-pointer rounded-full px-3.5 py-2.25 text-sm leading-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#397ea9]',
                item.part === tab.part
                  ? 'bg-[#397ea9] font-bold text-white'
                  : 'border border-[#d9e3e6] bg-white font-medium text-[#4a5f69]',
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div role="tabpanel" aria-label={tab.label} className="space-y-3">
          <p className="text-sm leading-none font-bold text-[#1b2a31]">{tab.label}</p>
          {'palette' in tab ? (
            <div role="radiogroup" aria-label={tab.label} className="flex flex-wrap gap-3">
              {tab.palette.map((cell, index) => (
                <button
                  key={index}
                  type="button"
                  role="radio"
                  aria-checked={String(index) === current}
                  aria-label={cell ? `${tab.label} ${index}` : '원래 색'}
                  onClick={() => select(String(index))}
                  style={cell ? { background: cell[2] } : undefined}
                  className={cn(
                    'size-13 cursor-pointer rounded-full border border-[#d9e3e6] text-xs text-[#4a5f69] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#397ea9]',
                    String(index) === current && 'ring-2 ring-[#397ea9] ring-offset-2',
                    !cell && 'bg-white',
                  )}
                >
                  {cell ? null : '원래'}
                </button>
              ))}
            </div>
          ) : tab.part === 'prop' ? (
            <div role="radiogroup" aria-label={tab.label} className="flex flex-wrap gap-2">
              {props.map((value) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={value === current}
                  disabled={!usable(value)}
                  onClick={() => select(value)}
                  className={cn(
                    'h-10 cursor-pointer rounded-full px-4 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#397ea9] disabled:cursor-not-allowed disabled:opacity-60',
                    value === current
                      ? 'border-2 border-[#397ea9] bg-[#f2f6f5] font-bold text-[#1b2a31]'
                      : 'border border-[#d9e3e6] bg-white text-[#4a5f69]',
                  )}
                >
                  {PROP_LABEL[value]}
                  {!usable(value) && ' · 상점에서 구매'}
                </button>
              ))}
            </div>
          ) : (
            <div
              role="radiogroup"
              aria-label={tab.label}
              className="grid grid-cols-[repeat(auto-fill,minmax(56px,1fr))] gap-2"
            >
              {values.map((value, index) => {
                const image = thumbnails[tab.part]?.[index];
                const label = value === 'none' ? '없음' : `${index + 1}번`;
                return (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={value === current}
                    aria-label={`${tab.label} ${label}`}
                    onClick={() => select(value)}
                    className={cn(
                      'aspect-square cursor-pointer overflow-hidden rounded-xl bg-[#eef3f4] text-xs text-[#4a5f69] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#397ea9]',
                      value === current ? 'border-2 border-[#397ea9]' : 'border border-[#d9e3e6]',
                    )}
                  >
                    {image && value !== 'none' ? (
                      // Generated data URLs; next/image adds nothing for these.
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={image} alt="" className="size-full object-cover" />
                    ) : (
                      label
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            className={ghostButtonClass}
            onClick={() => change(randomAvatar(props.filter(usable)))}
          >
            <Image src="/onboarding/random.svg" alt="" width={18} height={18} />
            랜덤
          </button>
          <button
            type="button"
            className={ghostButtonClass}
            onClick={undo}
            disabled={history.length === 0}
          >
            <Image src="/onboarding/undo.svg" alt="" width={18} height={18} />
            되돌리기
          </button>
        </div>
      </div>
    </div>
  );
}
