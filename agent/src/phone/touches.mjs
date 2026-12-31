// @ts-check
// Whether a finger on the phone's view of the screen is on one of Jarvis's own cards. Only the overlay's page knows where
// those are (it covers the whole screen, mostly see-through), so it is asked, and does what the finger did there
// (overlay/touch.js). It answers at once; no answer means nothing of Jarvis's is there.
const WAIT_MS = 250;

/** @param {{ send: (m: any) => void, waitMs?: number }} o */
export function createTouches({ send, waitMs = WAIT_MS }) {
  /** @type {Map<number, (on: boolean) => void>} */ const open = new Map();
  let next = 0;
  return {
    /** @param {{ x: number, y: number, how?: string, dx?: number, dy?: number }} a in screen points @returns {Promise<boolean>} */
    at(a) {
      const id = ++next;
      return new Promise((resolve) => {
        const done = (/** @type {boolean} */ on) => { clearTimeout(late); open.delete(id); resolve(on); }, late = setTimeout(() => done(false), waitMs);
        open.set(id, done); send({ id, ...a });
      });
    },
    /** @param {number} id @param {boolean} on */
    said(id, on) { open.get(id)?.(on); },
  };
}
