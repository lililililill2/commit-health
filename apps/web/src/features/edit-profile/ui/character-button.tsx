'use client';

import { useState } from 'react';

import { AvatarPreview, CharacterEditor, type Profile } from '@/entities/profile';
import { ErrorAlert } from '@/shared/ui';

import { useSaveProfile } from '../model/use-save-profile';
import { EditDialog, primaryButtonClass } from './edit-dialog';

function CharacterDialog({
  userId,
  profile,
  owned,
  onClose,
}: {
  userId: string;
  profile: Profile;
  owned?: readonly string[];
  onClose: () => void;
}) {
  const [avatar, setAvatar] = useState(profile.avatar);
  const save = useSaveProfile(userId, profile);
  const changed = JSON.stringify(avatar) !== JSON.stringify(profile.avatar);

  return (
    <EditDialog
      wide
      title="캐릭터 꾸미기"
      description="자유롭게 바꿔 보세요. 방의 캐릭터도 같이 바뀌어요."
      onClose={onClose}
      onSubmit={() => save.mutate({ avatar }, { onSuccess: onClose })}
    >
      <CharacterEditor
        avatar={avatar}
        owned={owned}
        onChange={(next) => {
          setAvatar(next);
          save.reset();
        }}
      />
      {save.isError && (
        <ErrorAlert title="저장하지 못했어요">잠시 후 다시 시도해 주세요.</ErrorAlert>
      )}
      <div className="flex justify-end gap-3">
        <button
          type="button"
          onClick={onClose}
          className="h-12 shrink-0 cursor-pointer rounded-[14px] border whitespace-nowrap border-[#d9e3e6] px-6 text-base font-medium transition hover:bg-[#f4f8f9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#397ea9]"
        >
          취소
        </button>
        <button
          type="submit"
          disabled={!changed || save.isPending}
          className={primaryButtonClass.replace('w-full', 'w-40')}
        >
          {save.isPending ? '저장 중…' : '저장'}
        </button>
      </div>
    </EditDialog>
  );
}

/** The character on the my page; clicking it opens the character editor. */
export function CharacterButton({
  userId,
  profile,
  owned,
}: {
  userId: string;
  profile: Profile;
  /** Shop item ids the user has bought; unset until they are known. */
  owned?: readonly string[];
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="캐릭터 꾸미기"
        className="group relative size-[84px] shrink-0 cursor-pointer rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#397ea9]"
      >
        <span className="pointer-events-none block size-full overflow-hidden rounded-full bg-[#d4e8ed] transition duration-200 group-hover:brightness-95">
          {/* The editor has its own preview; this one pauses while the dialog is open. */}
          {!open && (
            <AvatarPreview avatar={profile.avatar} label={`${profile.nickname}님의 캐릭터`} />
          )}
        </span>
        <span
          aria-hidden="true"
          className="absolute -right-0.5 -bottom-0.5 grid size-7 place-items-center rounded-full border-2 border-white bg-[#397ea9] text-white shadow-md transition-transform duration-200 group-hover:scale-110"
        >
          <svg
            viewBox="0 0 24 24"
            className="size-3.5 fill-none stroke-current stroke-[2.5] [stroke-linecap:round] [stroke-linejoin:round]"
          >
            <path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" />
          </svg>
        </span>
      </button>
      {open && (
        <CharacterDialog
          userId={userId}
          profile={profile}
          owned={owned}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
