'use client';

import Image from 'next/image';
import { useEffect, useRef } from 'react';

import { AddFriendForm } from './add-friend-form';

/** Modal with the nickname form, opened from the "친구 추가" buttons. */
export function AddFriendDialog({
  userId,
  open,
  onClose,
}: {
  userId: string;
  open: boolean;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      aria-labelledby="add-friend-heading"
      className="m-auto w-[min(26rem,calc(100%-2rem))] rounded-[20px] bg-white p-0 text-[#1f2d3a] shadow-[0_16px_40px_rgb(31_51_71/0.18)] backdrop:bg-[#1f2d3a]/30"
    >
      <div className="p-6">
        <div className="mb-5 flex items-center justify-between">
          <h2 id="add-friend-heading" className="flex items-center gap-2 text-lg font-bold">
            <Image src="/friends/user-add-large.svg" alt="" width={18} height={18} />
            친구 추가
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="flex size-8 cursor-pointer items-center justify-center rounded-full hover:bg-[#f5f9fa] focus-visible:outline-2 focus-visible:outline-[#397ea9]"
          >
            <Image src="/room/close.svg" alt="" width={14} height={14} />
          </button>
        </div>
        {open && <AddFriendForm userId={userId} />}
      </div>
    </dialog>
  );
}
