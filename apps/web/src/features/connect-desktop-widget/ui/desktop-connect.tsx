'use client';

import { useState } from 'react';

import { useSession } from '@/entities/session';

import { usePairingCode } from '../model/desktop-device';
import { desktopHandoffUrl, parseDesktopHandoff } from '../model/desktop-handoff';

const primaryButton =
  'flex h-14 w-full cursor-pointer items-center justify-center rounded-[14px] bg-[#397ea9] font-bold text-white hover:bg-[#2f6d95] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#397ea9] disabled:cursor-not-allowed disabled:opacity-50';

/** Browser half of the widget sign-in: the signed-in user approves and the code goes back. */
export function DesktopConnect({ port, challenge }: { port?: string; challenge?: string }) {
  const session = useSession();
  const pairing = usePairingCode(session.data?.user.id);
  const [sent, setSent] = useState(false);
  const handoff = parseDesktopHandoff(port, challenge);

  if (!handoff)
    return (
      <p role="alert" className="text-sm text-[#4a5f69]">
        연결 정보가 올바르지 않아요. 위젯에서 다시 로그인을 눌러 주세요.
      </p>
    );

  async function approve() {
    if (!handoff) return;
    const { code } = await pairing.mutateAsync(handoff.challenge);
    setSent(true);
    window.location.assign(desktopHandoffUrl(handoff, code));
  }

  return (
    <div className="space-y-4">
      <p className="text-[15px] leading-relaxed text-[#4a5f69]">
        이 컴퓨터의 컨디션 위젯을 지금 로그인한 계정과 연결할까요? 연결하면 위젯에서 오늘 컨디션과
        한마디를 바로 기록할 수 있어요.
      </p>
      {sent ? (
        <p role="status" className="rounded-xl bg-[#eaf6ef] px-4 py-3 text-sm text-[#2f7d57]">
          위젯으로 연결 정보를 보냈어요. 이 창은 닫아도 돼요.
        </p>
      ) : (
        <button
          type="button"
          onClick={() => void approve().catch(() => undefined)}
          disabled={pairing.isPending}
          className={primaryButton}
        >
          {pairing.isPending ? '연결하는 중…' : '위젯 연결하기'}
        </button>
      )}
      {pairing.isError && (
        <p role="alert" className="text-sm text-[#9a3324]">
          연결하지 못했어요. 잠시 후 다시 시도해 주세요.
        </p>
      )}
    </div>
  );
}
