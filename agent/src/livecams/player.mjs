// @ts-check
// The small page a camera's YouTube player lives in, one per camera, inside the cameras' window. YouTube only plays in a page
// with a web address of its own (error 153 otherwise), and the app's pages have none, so this serves one from this computer.
// Only this computer can reach it, and only with the code in the address. It holds nothing but the player.
import { randomBytes } from 'node:crypto';
import http from 'node:http';

// The video's id comes after the #. It tells the window around it { cam, state: playing | recording | blocked | net }, and hears
// { sound: true | false } and { play: true | false }.
const SCRIPT = `
const id = location.hash.slice(1), tell = (state) => parent.postMessage({ cam: id, state }, '*');
let player, up = false;
// A stream that can be wound back now and then starts hours ago, and YouTube still calls it live. The player knows when
// its picture was taken: about 20 seconds ago is live. Without that (it isn't in their manual) it is taken at its word.
const age = () => { const at = player.playerInfo?.mediaReferenceTime; return at > 1e9 ? Date.now() / 1000 - at : 0; };
// By how late it is: the end YouTube gives is only an hour on.
const toLive = () => player.seekTo(player.getCurrentTime() + age(), true);
function look() {
  if (player?.getPlayerState?.() !== 1) return;
  if (age() > 120) return toLive();
  if (!up) { up = true; tell('playing'); }
}
const slow = document.createElement('script');
slow.src = 'https://www.youtube.com/iframe_api'; slow.onerror = () => tell('net');
window.onYouTubeIframeAPIReady = () => {
  if (!/^[\\w-]{11}$/.test(id)) return tell('blocked');
  player = new YT.Player('p', { host: 'https://www.youtube-nocookie.com', width: '100%', height: '100%', videoId: id,
    playerVars: { autoplay: 1, mute: 1, playsinline: 1, rel: 0 },
    events: {
      onReady: () => { const d = player.getVideoData(); if (!d.isLive && player.getDuration() > 0) return tell('recording'); player.mute(); player.playVideo(); },
      onStateChange: (e) => { if (e.data !== 1 || up) return; if (!player.getVideoData().isLive) return tell('recording'); setTimeout(look, 150); },
      onError: () => tell('blocked') } });
};
document.head.append(slow);
setInterval(look, 1000);
addEventListener('message', (e) => {
  if (e.source !== parent || !player?.mute || !e.data) return;
  if (e.data.sound === true) { player.unMute(); player.setVolume(60); } else if (e.data.sound === false) player.mute();
  if (e.data.play === false) player.pauseVideo(); else if (e.data.play === true) { toLive(); player.playVideo(); }
});`;
const page = (/** @type {string} */ nonce) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Live camera</title><style nonce="${nonce}">html,body{margin:0;height:100%;background:#020810;overflow:hidden}iframe{display:block;border:0;width:100%;height:100%}</style></head><body><div id="p"></div><script nonce="${nonce}">${SCRIPT}</script></body></html>`;

/** Starts when the first camera is asked for, and stays until Jarvis quits. */
export function createPlayer() {
  /** @type {Promise<{ url: string, server: http.Server }> | null} */
  let on = null;
  async function start() {
    const code = randomBytes(16).toString('hex'), nonce = randomBytes(16).toString('hex');
    let host = '';
    const server = http.createServer((req, res) => {
      const ok = req.method === 'GET' && req.headers.host === host && req.url === `/${code}/`;
      res.writeHead(ok ? 200 : 404, { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...(ok ? { 'content-type': 'text/html; charset=utf-8', 'referrer-policy': 'strict-origin-when-cross-origin',
        'content-security-policy': `default-src 'none'; script-src 'nonce-${nonce}' https://www.youtube.com; style-src 'nonce-${nonce}'; frame-src https://www.youtube-nocookie.com https://www.youtube.com; base-uri 'none'; form-action 'none'` } : {}) });
      res.end(ok ? page(nonce) : '');
    });
    await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', () => resolve(null)); });
    server.unref(); // it never keeps Jarvis from quitting
    host = `127.0.0.1:${/** @type {import('node:net').AddressInfo} */ (server.address()).port}`;
    return { url: `http://${host}/${code}/`, server };
  }
  return {
    /** Its address; a video's id goes after the #. */
    async url() { on ??= start(); try { return (await on).url; } catch (e) { on = null; throw e; } },
    async close() { const s = (await on?.catch(() => null))?.server; on = null; if (s) await new Promise((r) => { s.closeAllConnections(); s.close(r); }); },
  };
}
