// The Mac's screen as live video: the pictures that come in (agent/src/phone/film.mjs says how they are packed) are
// decoded by the phone's video chip and drawn at once. The Mac hears of each one shown, so it never sends more than
// this phone can keep up with.
'use strict';
(() => {
  const J = (window.Jarvis ??= {}), HEAD = 13; // kind (1 byte), number (4), when it was on the Mac's screen (8)
  const bytes = (b64) => { const s = atob(b64), out = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i); return out; };
  /** shown(): a picture is on the canvas. seen(n): number n is. broken(): this phone couldn't play it. */
  J.film = ({ canvas, shown, seen, broken }) => {
    const ctx = canvas.getContext('2d', { alpha: false });
    let player = null, whole = false;
    function stop() { const p = player; player = null; whole = false; if (p && p.state !== 'closed') p.close(); }
    return {
      /** Before the first picture, and when what the video is like changes. */
      config(m) {
        stop();
        const mine = new VideoDecoder({
          output(f) {
            if (mine !== player) return f.close();
            if (canvas.width !== f.displayWidth || canvas.height !== f.displayHeight) { canvas.width = f.displayWidth; canvas.height = f.displayHeight; }
            ctx.drawImage(f, 0, 0); const n = f.timestamp; f.close();
            shown(); seen(n);
          },
          error() { if (mine === player) { stop(); broken(); } },
        });
        player = mine;
        try { mine.configure({ codec: m.codec, description: bytes(m.desc), codedWidth: m.w, codedHeight: m.h, optimizeForLatency: true }); } catch { stop(); broken(); }
      },
      /** @param {ArrayBuffer} buf */
      frame(buf) {
        const v = new DataView(buf), key = v.getUint8(0) === 2, n = v.getUint32(1);
        if (!player || (!whole && !key)) return seen(n); // nothing to build on: a whole one follows
        whole = true;
        try { player.decode(new EncodedVideoChunk({ type: key ? 'key' : 'delta', timestamp: n, data: new Uint8Array(buf, HEAD) })); } catch { stop(); broken(); }
      },
      stop,
    };
  };
  /** Whether this browser can (Safari from iOS 16.4, Chrome). */
  J.film.can = () => typeof VideoDecoder === 'function' && typeof EncodedVideoChunk === 'function';
})();
