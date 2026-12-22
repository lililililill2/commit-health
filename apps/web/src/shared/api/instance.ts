import axios from 'axios';

export const apiBaseUrl =
  process.env.NEXT_PUBLIC_API_BASE_URL ??
  (process.env.NODE_ENV === 'production' ? '/api' : 'http://localhost:8080/api');

export const apiClient = axios.create({
  baseURL: apiBaseUrl,
  withCredentials: true,
  timeout: 5_000,
  headers: { Accept: 'application/json' },
});

const saveListeners = new Set<() => void>();

/**
 * Calls the listener after any successful write except sign-in, shop and timer heartbeats, so
 * values derived from records (like coins) can refresh right after a save.
 */
export function onSaved(listener: () => void) {
  saveListeners.add(listener);
  return () => {
    saveListeners.delete(listener);
  };
}

apiClient.interceptors.response.use((response) => {
  const method = response.config.method?.toLowerCase();
  const url = response.config.url ?? '';
  if (method && method !== 'get' && !/^\/?(auth|shop)\/|heartbeat/.test(url))
    for (const listener of saveListeners) listener();
  return response;
});
