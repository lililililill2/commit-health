'use client';

import Image from 'next/image';
import { useEffect, useRef, type FormEvent, type ReactNode } from 'react';

import { cn } from '@/shared/lib';

export const primaryButtonClass =
  'flex h-12 w-full cursor-pointer items-center justify-center rounded-[14px] bg-[#397ea9] text-base font-bold text-white hover:bg-[#2f6c92] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#397ea9] disabled:cursor-default disabled:opacity-50';

/** Centered modal for one profile change; Esc, the X or the backdrop close it. */
export function EditDialog({
  title,
  description,
  onClose,
  onSubmit,
  wide = false,
  children,
}: {
  title: string;
  description: string;
  /** Room for the character editor; the default fits one stepper or field. */
  wide?: boolean;
  onClose: () => void;
  onSubmit: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSubmit();
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="edit-dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className={cn(
        'm-auto rounded-[24px] bg-white p-0 text-[#1b2a31] shadow-[0_20px_50px_rgb(15_31_46/0.25)] backdrop:bg-[#1b2a31]/35',
        wide ? 'w-[min(1040px,calc(100%-2rem))]' : 'w-[min(420px,calc(100%-2rem))]',
      )}
    >
      <form onSubmit={submit} className="space-y-5 p-8">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1.5">
            <h2 id="edit-dialog-title" className="text-xl font-bold">
              {title}
            </h2>
            <p className="text-sm text-[#55656f]">{description}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="-mt-1 -mr-2 cursor-pointer rounded-lg p-2 hover:bg-[#f2f6f5] focus-visible:outline-2 focus-visible:outline-[#397ea9]"
          >
            <Image src="/room/close.svg" alt="" width={20} height={20} />
          </button>
        </div>
        {children}
      </form>
    </dialog>
  );
}
