'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';

import { getSession, sessionQueryKey, useSession } from '@/entities/session';
import { apiClient } from '@/shared/api';

import {
  ACCOUNT_RESTORE_DAYS,
  DELETE_CONFIRM_TEXT,
  confirmsDeletion,
  purgeDayLabel,
} from '../model/account-deletion';

const dangerButton =
  'min-h-12 w-full cursor-pointer rounded-lg border border-[#e0a69b] px-5 py-3 text-sm font-medium text-[#9a3324] transition-colors hover:bg-[#fdf0ee] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#9a3324] disabled:cursor-default disabled:opacity-50';

/** Settings card that asks to delete the account, behind a dialog that needs a typed word. */
export function DeleteAccountSection() {
  const { data: session } = useSession();
  const [open, setOpen] = useState(false);

  return (
    <section aria-labelledby="delete-account-heading" className="space-y-3">
      <h3 id="delete-account-heading" className="text-lg font-bold">
        회원 탈퇴
      </h3>
      <p className="text-sm text-[#4a5f69]">
        탈퇴하면 바로 로그아웃돼요. {ACCOUNT_RESTORE_DAYS}일 안에 다시 로그인하면 기록이 그대로
        돌아오고, 그 뒤에는 모두 지워져요.
      </p>
      <button
        type="button"
        disabled={!session}
        onClick={() => setOpen(true)}
        className={dangerButton}
      >
        회원 탈퇴
      </button>
      {open && <DeleteAccountDialog onClose={() => setOpen(false)} />}
    </section>
  );
}

function DeleteAccountDialog({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const inputId = useId();
  const [typed, setTyped] = useState('');
  const [purgeDay] = useState(() => purgeDayLabel(new Date()));
  const queryClient = useQueryClient();
  const router = useRouter();

  const remove = useMutation({
    mutationFn: async () => {
      const current = await getSession();
      if (!current) throw new Error('Signed out');
      await apiClient.delete('auth/account', { headers: { 'X-CSRF-Token': current.csrfToken } });
    },
    onSuccess: async () => {
      // The server already ended every session; drop everything this tab cached for the account.
      await queryClient.cancelQueries();
      queryClient.clear();
      queryClient.setQueryData(sessionQueryKey, null);
      router.replace('/?account=deleted');
      router.refresh();
    },
  });

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  function close() {
    if (!remove.isPending) onClose();
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (confirmsDeletion(typed) && !remove.isPending) remove.mutate();
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
      className="m-auto w-[min(440px,calc(100%-2rem))] rounded-[24px] bg-white p-0 text-[#1b2a31] shadow-[0_20px_50px_rgb(15_31_46/0.25)] backdrop:bg-[#1b2a31]/35"
    >
      <form onSubmit={submit} className="space-y-5 p-8">
        <div className="flex items-start justify-between gap-4">
          <h2 id={titleId} className="text-xl font-bold">
            정말 탈퇴할까요?
          </h2>
          <button
            type="button"
            onClick={close}
            aria-label="닫기"
            className="-mt-1 -mr-2 cursor-pointer rounded-lg p-2 hover:bg-[#f2f6f5] focus-visible:outline-2 focus-visible:outline-[#397ea9]"
          >
            <Image src="/room/close.svg" alt="" width={20} height={20} />
          </button>
        </div>

        <ul className="list-disc space-y-1.5 pl-5 text-sm text-[#4a5f69]">
          <li>모든 기기에서 로그아웃되고, 폰 연결이 끊겨요.</li>
          <li>친구 목록과 이름 검색에서 내가 보이지 않아요.</li>
          <li>
            <strong className="font-bold text-[#1b2a31]">{purgeDay}</strong> 전에 같은 Google
            계정으로 다시 로그인하면 기록과 방이 그대로 돌아와요.
          </li>
          <li className="text-[#9a3324]">그날이 지나면 모든 기록이 지워지고 되돌릴 수 없어요.</li>
        </ul>

        <div className="space-y-2">
          <label htmlFor={inputId} className="block text-sm font-medium">
            확인을 위해 <span className="font-bold text-[#9a3324]">{DELETE_CONFIRM_TEXT}</span>를
            입력해 주세요
          </label>
          <input
            id={inputId}
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            autoComplete="off"
            disabled={remove.isPending}
            className="h-12 w-full rounded-[14px] border border-[#d9e3e6] px-4 text-base focus-visible:border-[#9a3324] focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[#9a3324]/30"
          />
        </div>

        {remove.isError && (
          <p role="alert" className="text-sm text-[#9a3324]">
            탈퇴하지 못했어요. 잠시 후 다시 시도해 주세요.
          </p>
        )}

        <div className="flex flex-col-reverse gap-3 sm:flex-row">
          <button
            type="button"
            onClick={close}
            disabled={remove.isPending}
            className="h-12 flex-1 cursor-pointer rounded-[14px] border border-[#d9e3e6] text-base font-medium hover:bg-[#e8f0f2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#397ea9] disabled:cursor-default disabled:opacity-50"
          >
            취소
          </button>
          <button
            type="submit"
            disabled={!confirmsDeletion(typed) || remove.isPending}
            className="h-12 flex-1 cursor-pointer rounded-[14px] bg-[#b23a2a] text-base font-bold text-white hover:bg-[#9a3324] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9a3324] disabled:cursor-default disabled:opacity-40"
          >
            {remove.isPending ? '탈퇴하는 중…' : '탈퇴하기'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
