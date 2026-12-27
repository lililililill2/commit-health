import Link from 'next/link';

import { SettingRow, settingActionClass } from '@/shared/ui';

/** Settings entry that goes through the first-login setup again. */
export function ReplayOnboardingLink() {
  return (
    <SettingRow
      icon="/room/menu-user.svg"
      title="처음 설정"
      action={
        <Link href="/onboarding" className={settingActionClass}>
          온보딩 다시 하기
        </Link>
      }
    >
      끝까지 마치면 닉네임, 목표, 캐릭터가 새로 바뀌어요. 기록과 코인은 그대로예요.
    </SettingRow>
  );
}
