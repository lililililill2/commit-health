'use client';

import { useState } from 'react';

import { NICKNAME_PATTERN, type Profile } from '@/entities/profile';
import { ErrorAlert } from '@/shared/ui';

import { isNicknameTaken, useSaveProfile } from '../model/use-save-profile';
import { EditDialog, primaryButtonClass } from './edit-dialog';

function NicknameDialog({
  userId,
  profile,
  onClose,
}: {
  userId: string;
  profile: Profile;
  onClose: () => void;
}) {
  const [nickname, setNickname] = useState(profile.nickname);
  const save = useSaveProfile(userId, profile);
  const valid = NICKNAME_PATTERN.test(nickname);
  const taken = save.isError && isNicknameTaken(save.error);

  return (
    <EditDialog
      title="닉네임"
      description="방과 마이페이지에 보이는 이름이에요"
      onClose={onClose}
      onSubmit={() => {
        if (valid) save.mutate({ nickname }, { onSuccess: onClose });
      }}
    >
      <div className="space-y-2">
        <label htmlFor="nickname-input" className="sr-only">
          닉네임
        </label>
        <input
          id="nickname-input"
          value={nickname}
          maxLength={10}
          autoComplete="off"
          aria-invalid={!valid || taken}
          aria-describedby="nickname-hint"
          onChange={(event) => {
            setNickname(event.target.value.trim());
            save.reset();
          }}
          className="h-14 w-full rounded-[14px] border border-[#d9e3e6] px-4 text-lg font-bold outline-none focus:border-[#397ea9] aria-invalid:border-[#d27a6c]"
        />
        <p id="nickname-hint" className="text-[13px] text-[#55656f]">
          한글·영문·숫자로 2~10자
        </p>
      </div>
      {taken ? (
        <ErrorAlert title="이미 사용 중인 닉네임이에요">다른 이름을 입력해 주세요.</ErrorAlert>
      ) : (
        save.isError && (
          <ErrorAlert title="저장하지 못했어요">잠시 후 다시 시도해 주세요.</ErrorAlert>
        )
      )}
      <button
        type="submit"
        disabled={!valid || save.isPending || nickname === profile.nickname}
        className={primaryButtonClass}
      >
        {save.isPending ? '저장 중…' : '저장'}
      </button>
    </EditDialog>
  );
}

/** Pencil next to the name on the my page; opens the nickname dialog. */
export function NicknameButton({ userId, profile }: { userId: string; profile: Profile }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="닉네임 바꾸기"
        className="cursor-pointer rounded-md p-1 text-[#55656f] hover:bg-[#f2f6f5] hover:text-[#397ea9] focus-visible:outline-2 focus-visible:outline-[#397ea9]"
      >
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          className="size-4 fill-none stroke-current stroke-2 [stroke-linecap:round] [stroke-linejoin:round]"
        >
          <path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" />
        </svg>
      </button>
      {open && <NicknameDialog userId={userId} profile={profile} onClose={() => setOpen(false)} />}
    </>
  );
}
