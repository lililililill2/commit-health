import Link from 'next/link';

/** Settings entry that goes through the first-login setup again. */
export function ReplayOnboardingLink() {
  return (
    <section aria-labelledby="onboarding-heading" className="mb-8 space-y-3">
      <h2 id="onboarding-heading" className="text-sm font-medium text-[#4a5f69]">
        처음 설정
      </h2>
      <Link
        href="/onboarding"
        className="flex min-h-12 w-full items-center justify-center rounded-lg border border-[#d9e3e6] px-5 py-3 text-sm font-medium hover:bg-[#e8f0f2] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#397ea9]"
      >
        온보딩 다시 하기
      </Link>
      <p className="text-[13px] break-keep text-[#6d828b]">
        끝까지 마치면 닉네임, 목표, 캐릭터가 새로 바뀌어요. 기록과 코인은 그대로예요.
      </p>
    </section>
  );
}
