// @ts-check
// Keeps Jarvis's own voice out of a Live call's microphone. Echo cancellation (livemic.swift) takes most of it away, but
// short bursts come through, and Gemini, quick to hear somebody, stops its reply for them and begins again, over and over.
// So while the voice is heard, silence goes in instead, unless the sound is loud enough to be the user. What was held just
// before that goes in first, so their first word keeps its start. The sound itself never stops: a call needs it.

/** level: as loud as somebody talking (RMS, a fraction of full scale), for at least needMs. Then it stays open for openMs.
 *  beforeMs: how much from before goes in too. Measured on a MacBook Air, its own speakers at 56% (28 December 2026): a quiet
 *  room 0.004, the echo up to 0.017; the owner's voice peaks near 0.2. Other speakers, or louder ones, may need another level:
 *  `echoHeld` in the log's live_end says how loud it got. */
export const ECHO = { level: 0.03, needMs: 40, openMs: 600, beforeMs: 200 };

const silence = (/** @type {string} */ data) => Buffer.alloc(Buffer.byteLength(data, 'base64')).toString('base64');

/** One per call. send: a frame (base64 PCM16) into the call. @param {(data: string) => void} send */
export function createEchoGate(send, o = ECHO) {
  /** @type {{ data: string, level: number, ms: number }[]} */ let waiting = [];
  let waitingMs = 0, loudMs = 0, openMs = 0, held = 0;
  const flush = () => { for (const f of waiting) send(f.data); waiting = []; waitingMs = 0; };
  return {
    /** A frame of the microphone. speaking: Jarvis is heard now.
     *  @param {string} data @param {number} level @param {number} ms @param {boolean} speaking */
    push(data, level, ms, speaking) {
      if (!speaking) { flush(); loudMs = openMs = 0; return send(data); }
      loudMs = level >= o.level ? loudMs + ms : 0;
      if (loudMs >= o.needMs) openMs = o.openMs;
      if (openMs > 0) { flush(); openMs -= ms; return send(data); }
      waiting.push({ data, level, ms }); waitingMs += ms;
      while (waiting.length && waitingMs > o.beforeMs) {
        const f = /** @type {{ data: string, level: number, ms: number }} */ (waiting.shift());
        waitingMs -= f.ms; held = Math.max(held, f.level);
        send(silence(f.data));
      }
    },
    /** The loudest that was kept back. */
    held: () => held,
  };
}
