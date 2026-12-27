'use client';

import { useRouter } from 'next/navigation';

import { useSession } from '@/entities/session';
import { SettingRow, settingActionClass } from '@/shared/ui';

import { resetTutorial } from '../model/tutorial';

/** Settings entry that sends the user back to the room with the tutorial showing; the friends page shows its own again too. */
export function ReplayTutorialButton() {
  const { data: session } = useSession();
  const router = useRouter();

  return (
    <SettingRow
      icon="/room/menu-home.svg"
      title="사용법"
      action={
        <button
          type="button"
          disabled={!session}
          onClick={() => {
            if (!session) return;
            resetTutorial(window.localStorage, session.user.id);
            router.push('/');
          }}
          className={settingActionClass}
        >
          튜토리얼 다시 보기
        </button>
      }
    >
      캐릭터가 방과 친구 화면 쓰는 법을 처음부터 알려 줘요.
    </SettingRow>
  );
}
