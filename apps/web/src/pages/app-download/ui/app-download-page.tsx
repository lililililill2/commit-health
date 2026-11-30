import Image from 'next/image';
import Link from 'next/link';

import { APP_DOWNLOAD_URL } from '@/entities/app-device';

import { IosNotice } from './ios-notice';

const steps = [
  '아래 버튼을 누르거나 QR을 찍어 파일을 내려받아요.',
  '내려받은 파일을 열고, "출처를 알 수 없는 앱" 설치를 허용해요.',
  '"안전하지 않을 수 있음" 경고가 뜨면 "무시하고 설치"를 눌러요. 플레이스토어 앱이 아니라서 떠요.',
  '앱을 열고 웹과 같은 Google 계정으로 로그인해요.',
  '걸음 수·이동 거리 읽기 권한을 허용하면 웹에서 기록을 볼 수 있어요.',
];

export function AppDownloadPage() {
  return (
    <main className="min-h-dvh bg-[#111113] px-6 py-8 text-white">
      <div className="mx-auto w-full max-w-xl">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center text-sm text-white/70 transition-colors hover:text-[#7db8ff] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#7db8ff]"
        >
          ← 메인으로
        </Link>
        <h1 className="mt-8 text-2xl font-medium">Commit Health 앱</h1>
        <p className="mt-3 text-sm leading-6 text-white/60">
          안드로이드 폰의 걸음 수와 이동 거리를 웹으로 보내 줘요. 안드로이드 14 이상에서 설치할 수
          있어요.
        </p>
        <IosNotice />
        <div className="mt-8 hidden items-center gap-6 rounded-xl border border-white/20 bg-white/5 p-6 sm:flex">
          <Image
            src="/app/download-qr.svg"
            alt="앱 내려받기 QR 코드"
            width={160}
            height={160}
            className="size-40 shrink-0 rounded-lg"
          />
          <p className="text-sm leading-6 text-white/70">
            폰 카메라로 QR을 찍으면 바로 내려받아져요.
          </p>
        </div>
        <a
          href={APP_DOWNLOAD_URL}
          className="mt-6 flex min-h-12 w-full items-center justify-center rounded-lg bg-[#7db8ff] px-5 py-3 text-sm font-medium text-[#111113] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#7db8ff]"
        >
          안드로이드 앱 내려받기
        </a>
        <h2 className="mt-10 text-base font-medium">설치 방법</h2>
        <ol className="mt-4 list-decimal space-y-3 pl-5 text-sm leading-6 text-white/70">
          {steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </div>
    </main>
  );
}
