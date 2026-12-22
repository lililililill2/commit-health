'use client';

import { useState, type FormEvent } from 'react';

import { NICKNAME_PATTERN } from '@/entities/profile';

import { friendErrorMessage } from '../model/error-message';
import { useFriendActions } from '../model/use-friend-actions';

export function AddFriendForm({ userId }: { userId: string }) {
  const { request } = useFriendActions();
  const [nickname, setNickname] = useState('');
  const [invalid, setInvalid] = useState(false);
  const [done, setDone] = useState<string>();

  function submit(event: FormEvent) {
    event.preventDefault();
    const name = nickname.trim();
    setDone(undefined);
    if (!NICKNAME_PATTERN.test(name)) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    request.mutate(
      { userId, nickname: name },
      {
        onSuccess: ({ status }) => {
          setNickname('');
          setDone(
            status === 'ACCEPTED'
              ? `${name}님이 먼저 보낸 요청이 있어서 바로 친구가 됐어요.`
              : `${name}님에게 친구 요청을 보냈어요.`,
          );
        },
      },
    );
  }

  const error = invalid
    ? '이름은 한글, 영어, 숫자로 2~10자예요.'
    : request.isError
      ? friendErrorMessage(request.error, '요청을 보내지 못했어요. 다시 시도해 주세요.')
      : undefined;

  return (
    <form onSubmit={submit} noValidate className="space-y-2">
      <label htmlFor="friend-nickname" className="text-sm font-medium text-[#55656f]">
        친구 이름
      </label>
      <div className="flex gap-2">
        <input
          id="friend-nickname"
          value={nickname}
          onChange={(event) => setNickname(event.target.value)}
          maxLength={10}
          autoComplete="off"
          autoFocus
          placeholder="친구 이름을 정확히 입력해요"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'friend-nickname-message' : undefined}
          className="min-h-12 min-w-0 flex-1 rounded-[14px] border border-[#dbe6ea] bg-white px-4 text-sm outline-none placeholder:text-[#8a9ba3] focus-visible:border-[#397ea9] focus-visible:ring-2 focus-visible:ring-[#397ea9]/30 aria-invalid:border-[#9a3324]"
        />
        <button
          type="submit"
          disabled={request.isPending}
          className="min-h-12 shrink-0 cursor-pointer rounded-[14px] bg-[#397ea9] px-5 text-sm font-bold text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#397ea9] disabled:opacity-50"
        >
          {request.isPending ? '보내는 중…' : '요청'}
        </button>
      </div>
      {error ? (
        <p id="friend-nickname-message" role="alert" className="text-sm text-[#9a3324]">
          {error}
        </p>
      ) : (
        done && (
          <p role="status" className="text-sm text-[#397ea9]">
            {done}
          </p>
        )
      )}
    </form>
  );
}
