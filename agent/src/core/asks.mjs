// @ts-check
// Questions waiting for the user's answer. A yes/no waits only so long: the prompt counts down, and no answer means no.

/** How long a yes/no waits, in seconds. */
export const ASK_SECONDS = 45;

/**
 * @typedef {{ choices?: string[], placeholder?: string, [k: string]: any }} AskOptions
 * @param {{ place: () => (msg: Record<string, any>) => void, timed?: () => boolean, seconds?: number }} o
 *   place: where a question shows now (the overlay or the setup guide); it is taken away from the same place.
 *   timed: whether yes/no questions count down now.
 */
export function createAsks({ place, timed = () => true, seconds = ASK_SECONDS }) {
  /** @type {Map<string, (answer: string | null, tidy?: boolean) => void>} */
  const waiting = new Map();
  let seq = 0;

  /** Shows a question; resolves with the answer, or null for no answer. @param {AskOptions} opts @param {AbortSignal} [signal] @returns {Promise<string | null>} */
  function ask(opts, signal) {
    if (signal?.aborted) return Promise.resolve(null);
    const id = `a${++seq}`, to = place(), counts = !!opts.choices && timed();
    return new Promise((resolve) => {
      const gone = () => finish(null, true);
      /** @type {ReturnType<typeof setTimeout> | undefined} */
      let timer;
      const finish = (/** @type {string | null} */ answer, tidy = false) => {
        if (!waiting.delete(id)) return;
        clearTimeout(timer);
        signal?.removeEventListener('abort', gone);
        if (tidy) to({ kind: 'cancel_ask', id });
        resolve(answer);
      };
      waiting.set(id, finish);
      signal?.addEventListener('abort', gone, { once: true });
      to({ kind: 'ask', id, ...opts, ...(counts ? { seconds } : {}) });
      if (counts) timer = setTimeout(gone, seconds * 1000);
    });
  }

  return {
    ask,
    has: (/** @type {string} */ id) => waiting.has(id),
    /** An answer came in. tidy: it came from somewhere else, so the prompt is taken away too. @param {string} id @param {string | null} text */
    answer(id, text, { tidy = false } = {}) { waiting.get(id)?.(text, tidy); },
    /** Answers no to everything that waits. */
    cancelAll() { for (const finish of [...waiting.values()]) finish(null, true); },
    get size() { return waiting.size; },
  };
}
