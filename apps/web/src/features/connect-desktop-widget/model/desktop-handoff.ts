/**
 * The desktop widget opens /desktop/connect?port=…&challenge=… and listens on 127.0.0.1:port.
 * Only a loopback port and a PKCE challenge are accepted, so the page can never send a pairing
 * code anywhere but the user's own machine, and the code only works with the widget's verifier.
 */
export interface DesktopHandoff {
  port: number;
  challenge: string;
}

export function parseDesktopHandoff(
  port: string | undefined,
  challenge: string | undefined,
): DesktopHandoff | null {
  if (!port || !/^\d{4,5}$/.test(port) || !challenge || !/^[A-Za-z0-9_-]{43}$/.test(challenge))
    return null;
  const value = Number(port);
  return value >= 1024 && value <= 65535 ? { port: value, challenge } : null;
}

export function desktopHandoffUrl({ port }: DesktopHandoff, code: string) {
  const url = new URL(`http://127.0.0.1:${port}/callback`);
  url.searchParams.set('code', code);
  return url.href;
}
