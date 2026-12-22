const KEY = 'commit-health:gift-message';
export const DEFAULT_GIFT_MESSAGE = '오늘도 화이팅!';

/** The line sent with a gift: the user's own if they changed it in this browser, else the default. */
export function readGiftMessage() {
  try {
    return window.localStorage.getItem(KEY)?.trim() || DEFAULT_GIFT_MESSAGE;
  } catch {
    return DEFAULT_GIFT_MESSAGE;
  }
}

export function writeGiftMessage(message: string) {
  try {
    const text = message.trim();
    if (!text || text === DEFAULT_GIFT_MESSAGE) window.localStorage.removeItem(KEY);
    else window.localStorage.setItem(KEY, text);
  } catch {
    // An unavailable browser store just keeps the default line.
  }
}
