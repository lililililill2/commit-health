import type { ConfigService } from '@nestjs/config';

export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash';

/** The configured Vertex AI key, or undefined when AI features are off. */
export const geminiKey = (config: ConfigService) =>
  config.get<string>('GEMINI_API_KEY')?.trim() || undefined;

/**
 * One text answer from Gemini on Vertex AI. Throws on any failure; callers map that to their own
 * message and never pass the error on, since it can carry request details.
 */
export async function generateText(
  config: ConfigService,
  prompt: string,
  {
    search = false,
    timeoutMs = 20_000,
    temperature = 0,
    // Thinking is billed as output and is most of the cost; rewording known facts needs little.
    thinking = 'low',
    json = false,
  }: {
    search?: boolean;
    timeoutMs?: number;
    temperature?: number;
    thinking?: 'minimal' | 'low';
    json?: boolean;
  } = {},
): Promise<string> {
  const key = geminiKey(config);
  if (!key) throw new Error('Gemini is not configured');
  const model = config.get<string>('GEMINI_MODEL')?.trim() || DEFAULT_GEMINI_MODEL;
  const response = await fetch(
    `https://aiplatform.googleapis.com/v1/publishers/google/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: 'POST',
      signal: AbortSignal.timeout(timeoutMs),
      redirect: 'error',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        ...(search ? { tools: [{ googleSearch: {} }] } : {}),
        generationConfig: {
          temperature,
          thinkingConfig: { thinkingLevel: thinking },
          ...(json ? { responseMimeType: 'application/json' } : {}),
        },
      }),
    },
  );
  if (!response.ok) throw new Error('Gemini request failed');
  const body = (await response.json()) as {
    candidates?: { content?: { parts?: { text?: unknown }[] } }[];
  };
  return (body.candidates?.[0]?.content?.parts ?? [])
    .map((part) => (typeof part.text === 'string' ? part.text : ''))
    .join('');
}
