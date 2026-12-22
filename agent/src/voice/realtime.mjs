// @ts-check
// What OpenAI's spoken replies (openaivoice.mjs) and its Live calls (openailive.mjs) share: the Realtime address, the
// voices, the models, and whether a failure is about the key or the quota. The older speech models (tts-1,
// gpt-4o-mini-tts) are switched off on 6 January 2027, so nothing here uses them. It needs an OpenAI API key: a ChatGPT
// sign-in doesn't cover it.
export const OPENAI_API = 'https://api.openai.com/v1';
export const REALTIME_URL = 'wss://api.openai.com/v1/realtime';
export const OPENAI_LIVE_MODEL = 'gpt-realtime-2.1';
export const OPENAI_SPEAK_MODEL = 'gpt-realtime-2.1-mini'; // reads replies out: the cheaper one is plenty for that
export const OPENAI_RATE = 24000;
export const OPENAI_DEFAULT_VOICE = 'cedar';
export const OPENAI_VOICES = ['cedar', 'marin', 'alloy', 'ash', 'ballad', 'coral', 'echo', 'sage', 'shimmer', 'verse'].map((id) => ({ id, name: id[0].toUpperCase() + id.slice(1) }));

/** @param {string} key @param {string} model @param {any} [WebSocketImpl] */
export const openRealtime = (key, model, WebSocketImpl = globalThis.WebSocket) =>
  new WebSocketImpl(`${REALTIME_URL}?model=${encodeURIComponent(model)}`, { headers: { Authorization: `Bearer ${key}` } });

/** What an OpenAI error is about. @param {{ code?: string | null, type?: string, message?: string } | null | undefined} e @returns {'key' | 'quota' | null} */
export function openaiReason(e) {
  const s = `${e?.code ?? ''} ${e?.type ?? ''} ${e?.message ?? ''}`;
  if (/invalid_api_key|authentication|incorrect api key|unauthori[sz]ed|\b401\b/i.test(s)) return 'key';
  if (/insufficient_quota|rate_limit|quota|\b429\b/i.test(s)) return 'quota';
  return null;
}

/**
 * Is the key good? Never throws. A key that may not list models (403) can still be allowed to speak, so it passes here.
 * @param {string} key @param {{ fetchImpl?: any, timeout?: number }} [opts]
 * @returns {Promise<{ ok: true, credit: null } | { ok: false, reason: 'key' | 'network' }>}
 */
export async function openaiAccount(key, { fetchImpl = fetch, timeout = 6000 } = {}) {
  try {
    const r = await fetchImpl(`${OPENAI_API}/models`, { headers: { authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(timeout) });
    if (r.status === 401) return { ok: false, reason: 'key' };
    return r.ok || r.status === 403 ? { ok: true, credit: null } : { ok: false, reason: 'network' };
  } catch { return { ok: false, reason: 'network' }; }
}
