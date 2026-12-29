// @ts-check
// Where Jarvis's voice plays: an answer to something asked on a phone goes to that phone, and the Mac stays quiet. All
// other speech goes on to the overlay as before (sidekick.mjs ui()).

/** @typedef {{ kind: string, id?: string, pcm?: string, rate?: number, end?: boolean, stop?: boolean, own?: boolean }} Speech */

/** tell(device, message): to that phone, if it is connected. @param {{ tell: (device: string, msg: Speech) => void }} o */
export function createVoiceRoute({ tell }) {
  /** @type {Map<string, string>} */ const at = new Map(); // speech id → the phone that asked. The last few: sound can come late
  /** @type {string | null} */ let playing = null; // the phone the voice is going to now
  /** @type {string | null} */ let now = null;
  return {
    /** The speech with this id is an answer to that phone. @param {string} id @param {string} device */
    to(id, device) { at.set(id, device); playing = device; now = id; if (at.size > 20) at.delete([...at.keys()][0]); },
    /** True when a message is only for a phone, and has gone there. @param {Speech & Record<string, unknown>} m */
    take(m) {
      if (m.stop) { if (playing) tell(playing, { kind: 'speech', stop: true }); playing = null; now = null; return false; }
      const device = m.id && at.get(m.id);
      if (!device) return false;
      if (m.id !== now) return true;
      if (m.pcm) tell(device, { kind: 'speech', id: m.id, pcm: m.pcm, rate: m.rate });
      if (m.end) { tell(device, { kind: 'speech', id: m.id, end: true }); playing = null; now = null; }
      return true;
    },
    /** The voice doesn't work: the phone it was for uses its own. Returns that phone. */
    failed() { const d = playing; if (d) tell(d, { kind: 'speech', own: true }); return d; },
  };
}
