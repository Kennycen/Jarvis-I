// gg-agent also rejects a stream's result promise when a request fails. Nothing awaits it while we iterate,
// so Node treats it as unhandled and exits. The error still reaches the caller through the events.
export function agentEvents(stream) {
  const events = stream[Symbol.asyncIterator](); // claim the events first so then() doesn't drain them
  stream.then(undefined, () => {});
  return events;
}

/** Calls onStall once nothing has arrived for `ms`. A tool running (it may be waiting on the user) pauses it. */
export function stallWatch(ms, onStall) {
  const tools = new Set();
  let timer = null, done = false;
  const arm = () => {
    clearTimeout(timer); timer = null;
    if (!done && !tools.size) timer = setTimeout(() => { done = true; onStall(); }, ms);
  };
  arm();
  return {
    event(e) {
      if (e?.type === 'tool_call_start') tools.add(e.toolCallId);
      else if (e?.type === 'tool_call_end') tools.delete(e.toolCallId);
      arm();
    },
    stop() { done = true; clearTimeout(timer); },
  };
}

/** What to say when an AI kept us waiting too long; limits.mjs reads these words too. */
const GAVE_UP = { rate_limit: 'The AI is getting too many requests right now (rate limit), so it gave up waiting', other: "The AI is overloaded or doesn't answer right now, so it gave up waiting" };
/**
 * The AI is busy, over its limit for this minute, or silent: the library tries again by itself, up to ten times over
 * minutes, and says so only in its events. onRetry hears each try, onOver once when it goes on. patience (ms since the
 * last sign of life, with the next wait): event() throws when it is used up; left out, it waits as long as the library does.
 */
export function retryWatch({ now = Date.now, patience = null, onRetry = () => {}, onOver = () => {} } = {}) {
  let alive = now(), waiting = false;
  return {
    event(e) {
      if (e?.type !== 'retry') { alive = now(); if (waiting) { waiting = false; onOver(); } return; }
      waiting = true;
      onRetry({ reason: e.reason, attempt: e.attempt, delayMs: e.delayMs });
      const limit = e.reason === 'rate_limit', most = limit ? patience?.limit : patience?.busy;
      if (most && now() - alive + (e.delayMs ?? 0) > most) throw new Error(limit ? GAVE_UP.rate_limit : GAVE_UP.other);
    },
  };
}
