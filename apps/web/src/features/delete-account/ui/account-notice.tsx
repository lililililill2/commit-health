'use client';

import Image from 'next/image';
import { useEffect, useState } from 'react';

import {
  ACCOUNT_RESTORE_DAYS,
  accountNoticeFrom,
  withoutAccountNotice,
  type AccountNotice as Notice,
} from '../model/account-deletion';

const MESSAGES: Record<Notice, { title: string; body: string }> = {
  deleted: {
    title: '탈퇴 요청을 받았어요',
    body: `${ACCOUNT_RESTORE_DAYS}일 안에 같은 Google 계정으로 로그인하면 계정과 기록이 그대로 돌아와요.`,
  },
  restored: {
    title: '다시 오신 걸 환영해요',
    body: '탈퇴 요청을 취소하고 계정과 기록을 그대로 되살렸어요.',
  },
};

const SHOW_MS = 10_000;

/**
 * One-time toast after a deletion request or a sign-in that restored the account.
 * `value` is the page's `?account=` parameter.
 */
export function AccountNotice({ value }: { value: unknown }) {
  const [notice, setNotice] = useState(() => accountNoticeFrom(value));

  useEffect(() => {
    const { pathname, search, hash } = window.location;
    if (!accountNoticeFrom(new URLSearchParams(search).get('account'))) return;
    // Drop the flag at once, so a reload or a copied link does not show it again.
    window.history.replaceState(
      window.history.state,
      '',
      withoutAccountNotice(pathname, search, hash),
    );
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), SHOW_MS);
    return () => window.clearTimeout(timer);
  }, [notice]);

  if (!notice) return null;
  const message = MESSAGES[notice];
  return (
    <div className="pointer-events-none fixed inset-x-0 top-4 z-50 flex justify-center px-4">
      <div
        role="status"
        className="pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-[20px] bg-white p-4 pl-5 text-[#1b2a31] shadow-[0_12px_32px_rgb(15_31_46/0.18)]"
      >
        <div className="flex-1 space-y-1">
          <p className="font-bold">{message.title}</p>
          <p className="text-sm text-[#4a5f69]">{message.body}</p>
        </div>
        <button
          type="button"
          onClick={() => setNotice(null)}
          aria-label="알림 닫기"
          className="-mt-1 -mr-1 cursor-pointer rounded-lg p-2 hover:bg-[#f2f6f5] focus-visible:outline-2 focus-visible:outline-[#397ea9]"
        >
          <Image src="/room/close.svg" alt="" width={18} height={18} />
        </button>
      </div>
    </div>
  );
}
