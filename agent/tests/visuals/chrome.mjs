// Runs visuals in the Chrome that is installed, without a window, and gives back what a probe found in each: for the
// kit's tests, which are about what really fits on a page. Several run in one Chrome, each in a frame of its own size.
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';

const PLACES = ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium', '/usr/bin/google-chrome', '/usr/bin/chromium', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'];
export const CHROME = process.env.CHROME_PATH ?? PLACES.find((p) => existsSync(p)) ?? null;

export const ui = (f) => readFileSync(new URL(`../../../apps/desktop/ui/visual/${f}`, import.meta.url), 'utf8');
const host = ui('visual.js'), list = (name) => [...host.match(new RegExp(`${name} = \\[([^\\]]*)\\]`))[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
/** The kit's files, as visual.js loads them. */
export const KIT = list('KIT'), CSS = list('CSS');

const window = { Jarvis: {} };
vm.runInNewContext(ui('frame.js'), { window });
// The app gives the page its own fonts; these tests go by the computer's. Windows' Arabic is too wide for that, so there the
// page gets the app's Arabic one.
const FONTS = process.platform !== 'win32' ? '' : [...host.matchAll(/\['([^']+)', '([^']+)', '([^']*)'\]/g)].filter(([, name]) => name === 'Jarvis Arabic').map(([, name, file, more]) => `@font-face{font-family:"${name}";src:url(data:font/woff2;base64,${readFileSync(new URL(`../../../apps/desktop/ui/shared/fonts/${file}.woff2`, import.meta.url)).toString('base64')}) format("woff2");${more}}`).join('');
/** Ends Chrome with everything it started, and removes its folder. Windows keeps files locked until the last one is gone,
 *  and a while after: a folder that stays then is only a leftover in the temp folder. @param {any} chrome @param {string} dir */
export async function endChrome(chrome, dir) {
  if (chrome?.pid && chrome.exitCode === null) {
    const gone = new Promise((r) => { chrome.on('close', r); });
    if (process.platform === 'win32') { try { execFileSync('taskkill', ['/PID', String(chrome.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { chrome.kill('SIGKILL'); } } else chrome.kill('SIGKILL');
    await gone;
  }
  for (let n = 0; ; n++) {
    try { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); return; } catch (e) {
      if (process.platform !== 'win32') throw e;
      if (n >= 10) return;
      await new Promise((r) => { setTimeout(r, 200); });
    }
  }
}

/** The sealed page for a program, with a probe run after it. probe: the text of an async function; its result comes back. */
export function pageFor(program, { lang = 'en', reduced = false, probe = 'async () => null' } = {}) {
  const html = window.Jarvis.visualFrame.page({ kit: KIT.map(ui).join('\n'), css: CSS.map(ui).join('\n'), program, lang, reduced, fonts: FONTS });
  const ask = `<script>(async () => { let r; try { await JarvisKit.checked; r = { ok: await (${probe})() }; } catch (e) { r = { error: String(e && e.stack || e) }; } parent.postMessage({ probe: r }, '*'); })();</script>`;
  return html.replace('</body>', () => `${ask}</body>`);
}

/** Opens a page in Chrome and resolves with what it posts to /found. serve(url) → { type, body }, or null for nothing there.
 *  The page comes from this process and sends its answer back to it, in real time: Chrome's own fast-forwarded clock
 *  (--virtual-time-budget) can run out before the frames have answered when the computer is busy. The pretend keychain is
 *  for the test runner's empty home folder: without it Chrome waits for one before it opens a page. Movement is on
 *  whatever the computer's setting (GitHub's Windows has it off); a case that wants stillness says so (reduced). */
async function openIn(serve) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'jarvis-chrome-'));
  let chrome, server, late;
  try {
    return await new Promise((resolve, reject) => {
      late = setTimeout(() => reject(new Error('no result: a probe never finished')), 20_000);
      server = createServer((req, res) => {
        if (req.method === 'POST') { let s = ''; req.on('data', (d) => { s += d; }).on('end', () => { res.end(); resolve(JSON.parse(s)); }); return; }
        const r = serve(req.url);
        res.writeHead(r ? 200 : 404, { 'content-type': r?.type ?? 'text/plain' }); res.end(r?.body ?? '');
      }).listen(0, '127.0.0.1', () => {
        chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--use-mock-keychain', '--no-first-run', '--force-prefers-no-reduced-motion', '--no-default-browser-check', '--window-size=1800,1000', `--user-data-dir=${dir}/profile`, `http://127.0.0.1:${server.address().port}/`], { stdio: 'ignore' });
        chrome.on('error', reject);
      });
    });
  } finally {
    clearTimeout(late);
    server?.closeAllConnections(); server?.close();
    await endChrome(chrome, dir);
  }
}

/** cases: [{ program, probe, width, height, lang, reduced }] → what each probe found, in order; null without a Chrome. */
export async function runInChrome(cases) {
  if (!CHROME) return null;
  const pages = cases.map((c) => ({ html: pageFor(c.program, c), w: c.width ?? 760, h: c.height ?? 480 }));
  const body = `<!doctype html><meta charset="utf-8"><body style="margin:0"><script>
    const pages = ${JSON.stringify(pages).replace(/</g, '\\u003c')}, out = [], frames = [];
    addEventListener('message', (e) => { const i = frames.findIndex((f) => f.contentWindow === e.source); if (i < 0 || !e.data.probe) return; out[i] = e.data.probe;
      if (out.filter(Boolean).length === pages.length) fetch('/found', { method: 'POST', body: JSON.stringify(out) }); });
    // On top of each other, so that none is out of sight and slowed down.
    pages.forEach((p, i) => { const f = frames[i] = document.createElement('iframe'); f.width = p.w; f.height = p.h; f.style.cssText = 'border:0;position:absolute;left:0;top:0'; f.srcdoc = p.html; document.body.append(f); });
  </script>`;
  const found = await openIn((url) => (url === '/' ? { type: 'text/html', body } : null));
  return found.map((r) => { if (r.error) throw new Error(r.error); return r.ok; });
}

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
/** The window's own page (ui/visual/index.html) with a stand-in for the shell: what it says is in window.said, as
 *  [command, arguments]. probe: the text of an async function run in it → what it found; null without a Chrome.
 *  at: another window's page. extra: pages of the test's own, by address. */
export async function openPage(probe, { at = '/visual/index.html', extra = {} } = {}) {
  if (!CHROME) return null;
  const shell = '<script>window.said = []; window.__TAURI__ = { core: { invoke: async (c, a) => { said.push([c, a]); } } };</script>';
  const ask = `<script>addEventListener('load', async () => { let r; try { r = { ok: await (${probe})() }; } catch (e) { r = { error: String(e && e.stack || e) }; } fetch('/found', { method: 'POST', body: JSON.stringify(r) }); });</script>`;
  const r = await openIn((url) => {
    if (url === '/') return { type: 'text/html', body: `<meta http-equiv="refresh" content="0;url=${at}">` };
    if (extra[url]) return { type: 'text/html', body: extra[url] };
    try {
      const file = new URL(`../../../apps/desktop/ui${url}`, import.meta.url), body = readFileSync(file), type = TYPES[path.extname(url)];
      return { type, body: url === at ? String(body).replace('<head>', () => `<head>${shell}`).replace('</body>', () => `${ask}</body>`) : body };
    } catch { return null; }
  });
  if (r.error) throw new Error(r.error);
  return r.ok;
}
