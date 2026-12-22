/**
 * The server's Korean message for an expected 4xx (not found, duplicate, limit), else the
 * fallback. Validation errors arrive as arrays of English text, so they use the fallback too.
 */
export function friendErrorMessage(error: unknown, fallback: string) {
  const response = (error as { response?: { status?: unknown; data?: unknown } } | null)?.response;
  const status = typeof response?.status === 'number' ? response.status : 0;
  const message = (response?.data as { message?: unknown } | undefined)?.message;
  if (status >= 400 && status < 500 && status !== 401 && typeof message === 'string')
    return message;
  return fallback;
}
