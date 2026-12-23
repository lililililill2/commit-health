import Image from 'next/image';
import Link from 'next/link';

import { APP_DOWNLOAD_URL } from '@/entities/app-device';
import { RoomBackdrop } from '@/widgets/room-backdrop';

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
    <main className="min-h-dvh bg-[linear-gradient(180deg,#f8fbfa,#dcebee)] px-6 py-8 text-[#1b2a31]">
      <div className="relative isolate mx-auto w-full max-w-xl">
        <RoomBackdrop />
        <Link
          href="/"
          className="inline-flex min-h-11 items-center text-sm text-[#4a5f69] transition-colors hover:text-[#397ea9] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#397ea9]"
        >
          ← 메인으로
        </Link>
        <h1 className="mt-8 text-2xl font-medium">Commit Health 앱</h1>
        <p className="mt-3 text-sm leading-6 text-[#4a5f69]">
          안드로이드 폰의 걸음 수와 이동 거리를 웹으로 보내 줘요. 안드로이드 14 이상에서 설치할 수
          있어요.
        </p>
        <IosNotice />
        <div className="mt-8 hidden items-center gap-6 rounded-xl border border-[#d9e3e6] bg-[#f2f6f5] p-6 sm:flex">
          <Image
            src="/app/download-qr.svg"
            alt="앱 내려받기 QR 코드"
            width={160}
            height={160}
            className="size-40 shrink-0 rounded-lg"
          />
          <p className="text-sm leading-6 text-[#4a5f69]">
            폰 카메라로 QR을 찍으면 바로 내려받아져요.
          </p>
        </div>
        <a
          href={APP_DOWNLOAD_URL}
          className="mt-6 flex min-h-12 w-full items-center justify-center rounded-lg bg-[#397ea9] px-5 py-3 text-sm font-medium text-[#1b2a31] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#397ea9]"
        >
          안드로이드 앱 내려받기
        </a>
        <h2 className="mt-10 text-base font-medium">설치 방법</h2>
        <ol className="mt-4 list-decimal space-y-3 pl-5 text-sm leading-6 text-[#4a5f69]">
          {steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </div>
    </main>
  );
}
