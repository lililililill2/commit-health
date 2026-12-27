'use client';

import type { Profile } from '@/entities/profile';
import { cn } from '@/shared/lib';
import { SettingRow } from '@/shared/ui';

import { useVillageVisibility } from '../model/use-save-profile';

/** Settings entry that puts the user's house into other people's village or takes it out. */
export function VillageVisibilitySwitch({ userId, profile }: { userId: string; profile: Profile }) {
  const visibility = useVillageVisibility(userId);
  const on = profile.showInVillage;

  return (
    <SettingRow
      icon="/room/menu-friends.svg"
      title="내 집 보이기"
      action={
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label="내 집 보이기"
          onClick={() => !visibility.isPending && visibility.mutate(!on)}
          className={cn(
            'relative h-8 w-14 shrink-0 cursor-pointer rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#397ea9]',
            on ? 'bg-[#397ea9]' : 'bg-[#c3d0d5]',
          )}
        >
          <span
            className={cn(
              'absolute top-1 left-1 size-6 rounded-full bg-white shadow-[0_2px_6px_rgb(31_51_71/0.25)] transition-transform',
              on && 'translate-x-6',
            )}
          />
        </button>
      }
    >
      {visibility.isError ? (
        <span role="alert" className="text-[#9a3324]">
          바꾸지 못했어요. 다시 시도해 주세요.
        </span>
      ) : on ? (
        '다른 사람의 마을에 내 집이 보여요. 내 캐릭터, 방, 기록 개수를 구경할 수 있어요.'
      ) : (
        '친구가 아닌 사람에게는 내 집과 방이 보이지 않아요.'
      )}
    </SettingRow>
  );
}
