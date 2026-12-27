// @ts-check
// Gemini's limit per minute. The free tier allows so many words and requests a minute, and a task of many steps runs
// into that halfway. It is over within a minute, but Google words it like an empty account ("check your plan and billing
// details"), so the library gave up at once. Here such a refusal is said in plain words, which makes the library wait and
// try again, and for a while less of the conversation is sent, so the next steps fit. A limit per day stays a refusal.

import { forGemini } from './geminisees.mjs';

/** Tokens of conversation sent with each step while the limit is near (else up to 120k). */
export const TIGHT_TOKENS = 20_000;
const TIGHT_MS = 10 * 60_000;

/** Whether an error is Gemini's limit per minute, which passes by itself. @param {any} err */
export function perMinute(err) {
  const text = String(err?.message ?? '');
  return err?.statusCode === 429 && /PerMinute/i.test(text) && !/PerDay/i.test(text);
}

/** @param {{ list(): string[], get(name: string): any, register(name: string, entry: any): void }} registry gg-ai's providers
 *  @param {() => void} onLimit called each time the limit per minute is hit */
export function paceGemini(registry, onLimit) {
  if (!registry.list().includes('gemini')) return;
  const entry = registry.get('gemini');
  registry.register('gemini', { ...entry, stream: (/** @type {any} */ o) => {
    const result = entry.stream(Array.isArray(o?.messages) ? { ...o, messages: forGemini(o.messages) } : o), read = result[Symbol.asyncIterator].bind(result);
    result[Symbol.asyncIterator] = async function* () {
      try { yield* read(); } catch (e) {
        // The same error object, so whoever else waits for this reply sees the same words.
        if (perMinute(e)) { onLimit(); /** @type {any} */ (e).message = 'Gemini API error (429): rate limit, too many requests or tokens per minute'; }
        throw e;
      }
    };
    return result;
  } });
}

/** How much of a conversation to send: all that fits, or less for ten minutes after the limit was hit. */
export function createPace({ now = Date.now } = {}) {
  let until = 0;
  return {
    hit() { until = now() + TIGHT_MS; },
    /** @param {number} tokens */
    budget: (tokens) => (now() < until ? Math.min(tokens, TIGHT_TOKENS) : tokens),
  };
}
