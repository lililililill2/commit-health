'use client';

import { useRouter } from 'next/navigation';

import { useSession } from '@/entities/session';

import { resetTutorial } from '../model/tutorial';

/** Settings entry that sends the user back to the room with the tutorial showing. */
export function ReplayTutorialButton() {
  const { data: session } = useSession();
  const router = useRouter();

  return (
    <section aria-labelledby="tutorial-heading" className="mb-8 space-y-3">
      <h2 id="tutorial-heading" className="text-sm font-medium text-[#4a5f69]">
        방 사용법
      </h2>
      <button
        type="button"
        disabled={!session}
        onClick={() => {
          if (!session) return;
          resetTutorial(window.localStorage, session.user.id);
          router.push('/');
        }}
        className="min-h-12 w-full cursor-pointer rounded-lg border border-[#d9e3e6] px-5 py-3 text-sm font-medium hover:bg-[#e8f0f2] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#397ea9] disabled:opacity-50"
      >
        튜토리얼 다시 보기
      </button>
    </section>
  );
}
