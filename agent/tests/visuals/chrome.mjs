// Runs visuals in the Chrome that is installed, without a window, and gives back what a probe found in each: for the
// kit's tests, which are about what really fits on a page. Several run in one Chrome, each in a frame of its own size.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
/** The sealed page for a program, with a probe run after it. probe: the text of an async function; its result comes back. */
export function pageFor(program, { lang = 'en', reduced = false, probe = 'async () => null' } = {}) {
  const html = window.Jarvis.visualFrame.page({ kit: KIT.map(ui).join('\n'), css: CSS.map(ui).join('\n'), program, lang, reduced, fonts: '' });
  const ask = `<script>(async () => { let r; try { await JarvisKit.checked; r = { ok: await (${probe})() }; } catch (e) { r = { error: String(e && e.stack || e) }; } parent.postMessage({ probe: r }, '*'); })();</script>`;
  return html.replace('</body>', () => `${ask}</body>`);
}

/** cases: [{ program, probe, width, height, lang, reduced }] → what each probe found, in order; null without a Chrome. */
export async function runInChrome(cases) {
  if (!CHROME) return null;
  const dir = mkdtempSync(path.join(os.tmpdir(), 'jarvis-chrome-')), file = path.join(dir, 'page.html');
  const pages = cases.map((c) => ({ html: pageFor(c.program, c), w: c.width ?? 760, h: c.height ?? 480 }));
  writeFileSync(file, `<!doctype html><meta charset="utf-8"><body><script>
    const pages = ${JSON.stringify(pages).replace(/</g, '\\u003c')}, out = [], frames = [];
    addEventListener('message', (e) => { const i = frames.findIndex((f) => f.contentWindow === e.source); if (i < 0 || !e.data.probe) return; out[i] = e.data.probe;
      if (out.filter(Boolean).length === pages.length) { const p = document.createElement('pre'); p.id = 'result'; p.textContent = JSON.stringify(out); document.body.append(p); } });
    pages.forEach((p, i) => { const f = frames[i] = document.createElement('iframe'); f.width = p.w; f.height = p.h; f.style.border = 0; f.srcdoc = p.html; document.body.append(f); });
  </script>`);
  try {
    const text = await new Promise((resolve, reject) => {
      const p = spawn(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--dump-dom', '--window-size=1400,1000', '--virtual-time-budget=20000', `--user-data-dir=${dir}/profile`, `file://${file}`], { stdio: ['ignore', 'pipe', 'ignore'] });
      let s = '';
      const t = setTimeout(() => { p.kill('SIGKILL'); reject(new Error('Chrome took too long')); }, 45_000);
      p.stdout.on('data', (d) => { s += d; if (/<\/html>\s*$/.test(s)) p.kill('SIGKILL'); }); // it can stay on for seconds after printing the page
      p.on('error', reject);
      p.on('close', () => { clearTimeout(t); resolve(s); });
    });
    const found = text.match(/<pre id="result">([\s\S]*?)<\/pre>/);
    if (!found) throw new Error('no result: a probe never finished');
    return JSON.parse(found[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')).map((r) => { if (r.error) throw new Error(r.error); return r.ok; });
  } finally { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
}
