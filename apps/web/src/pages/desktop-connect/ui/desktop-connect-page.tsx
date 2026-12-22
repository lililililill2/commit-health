import { DesktopConnect } from '@/features/connect-desktop-widget';

export function DesktopConnectPage({ port, challenge }: { port?: string; challenge?: string }) {
  return (
    <main className="mx-auto w-full max-w-md">
      <h1 className="mt-8 text-2xl font-medium">데스크톱 위젯 연결</h1>
      <div className="mt-8">
        <DesktopConnect port={port} challenge={challenge} />
      </div>
    </main>
  );
}
