// The phone page in a real browser: with sample data (?demo=fast), at the sizes phones have, and once against the real
// server, where only what the Mac can do today may show. Skipped without Chrome. Run: npm test
/* global window, document, getComputedStyle -- in what is run inside the page */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { ensureCert, readCert } from '../../src/phone/cert.mjs';
import { createPairing, redeem } from '../../src/phone/pairing.mjs';
import { startPhone } from '../../src/phone/server.mjs';
import { askToLetGo, createStarter } from '../../src/phone/starter.mjs';
import { CHROME } from '../visuals/chrome.mjs';

if (!CHROME) { console.log('phonelook skipped: no Chrome here'); process.exit(0); }
// The full name of the temp folder: Chrome wouldn't start with its profile under a short one (GitHub's Windows: RUNNER~1).
if (process.platform === 'win32') process.env.TEMP = process.env.TMP = fs.realpathSync.native(os.tmpdir());
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../..');
let data = null;
const store = { read: async () => (data ? JSON.parse(data) : null), write: async (o) => { data = JSON.stringify(o); } };
const got = { ask: [], hand: [], quick: [], mode: [], more: [], audio: [], forget: [], capture: 0, big: 0 };
const OLD = { id: 'old', title: 'About leeks', at: Date.now() - 3 * 86_400_000, items: [{ kind: 'you', id: 'old.0', text: 'About leeks' }, { kind: 'agent', id: 'old.1', text: 'Butter, slowly.', final: true }] };
// Twelve pictures of 320 x 200 from a Mac's video chip, made as hands/stream.swift makes them: [length][bytes], the description first.
const CLIP = (() => { const b = Buffer.from('AAAAKAFkAB7/4QAVJ2QAHqwTFBEFBv5ZqBAQEDwgEIRgAQAEKO48sP34+AAAAABdAAAAWSW4AEAAhX+1QGufVeAltCX+80ibaUkgvgNnHh53pO7N/BOnV7MM56fBma52jdxWqktInnPeZEAAAuHjXKknHVlX+ZgBZQAAQRjhr/9sTal6GRQfnQq1jjVAAAAALAAAACgh4AIAElZ1j//elsw904ImryKD+Gmku9Y7X3Tp6xJk6vaI0Jz9Aa0gAAAAQgAAAD4h4AQAJaJKQ7wr/++t2hxS7/h/EiPxKMdsORKhzRW77QoMO+bE8aYS6rOKQ0Z0hlxqI0767aplYF2uGvpwUAAAAEgAAABEIeAGADWySlOTCv/8hJxO1zXJopRN20ddsQDh+9PxmqU4LF/aeDszBEMXhXA5Ne5QL68dHMOsqHGOYoHfqkqkulmVyIAAAAA7AAAANyHgCABFkJKY5cK//IScTti6KD9O6O/BiK0uRmvFBjbCPU/uQppBslboj5K17j0jkRRLFd0mtXQAAABJAAAARSHgCgBVlJKc5sK//IScTspB2CfDG16xN40o4WPznu243eNI6wQiOrDS9ku0PiuNO7A4AD++Oi4gyyTxjmxB+kQUTXnOiAAAAEAAAAA8IeAMAGWYkog58K/8hJxOykHYLuiifTy5IfJnJvFRYnQtQhl6FUkkXERKuOS7bpmi6d14aMC8ORewjLeEAAAASQAAAEUh4A4AdZySiTiMK//8hJxOykHXkQ/m8xFazw4O6OGEG3rG14lNjELM6C0MFFXRcFjZI1k4FXKR1xB1dL9nkLlDDckbpUAAAAA8AAAAOCHgEACFiCSijicK//yEnE7KQdeRD+n0Uawkxnxtht9cEMuTJo4+ctdWwy067OTnQrtvwmI+Jo1pAAAASgAAAEYh4BIAlYkkos4rCv/8hJxOykHXkQ8z8wIMRWz8OHurhxAN7FIHiSQ5obwukucmknxXM2vhnkACQrwLo1x3D5Jpac0rxyuYAAAAQQAAAD0h4BQApYokow4vCv/8hJxOykHXkQ8z8wvRxrCXGfNuf7Xg2vbJFEePMPYcZU6k6GwGTk+I/t7DTZHJJloiAAAASQAAAEUh4BYAtYsko04zCv/8hJxOykHXkQ8z7WbS+smi0bu3u7h5BN44NDwQEhdv0tU+2FlnVmdNO7SBaAmXRrrpduOXlCDzEoA=', 'base64'), out = []; for (let i = 0; i < b.length;) { const n = b.readUInt32BE(i); out.push(b.subarray(i + 4, i + 4 + n)); i += 4 + n; } return out; })();
const film = { on: null, got: [], keys: 0, stopped: 0 };
const filmFrame = (i, n = i) => { const h = Buffer.alloc(13); h[0] = i === 1 ? 2 : 1; h.writeUInt32BE(n, 1); h.writeDoubleBE(Date.now(), 5); return Buffer.concat([h, CLIP[i]]); };
let mode = 'background';
const PIXEL = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==', 'base64');
const server = await startPhone({
  port: 0, host: '127.0.0.1', tls: null, store, taps: () => true, frameMs: 100,
  staticDir: path.join(root, 'apps/phone'), fontsDir: path.join(root, 'apps/desktop/ui/shared/fonts'), sharedDir: path.join(root, 'apps/desktop/ui/overlay'),
  hooks: { ask: async (t, _via, more) => { got.ask.push(more?.chat ? [t, more.chat] : t); got.more.push(more); }, audio: async (buf) => { got.audio.push(buf); return 'What time is it?'; }, hand: async (a) => { got.hand.push(a); }, mode: async (m) => { got.mode.push(m); mode = m; server.refresh(); },
    chats: async () => [{ id: 'now', title: 'Good evening', at: Date.now(), now: true }, { id: OLD.id, title: OLD.title, at: OLD.at, items: OLD.items }], chat: async (id) => (id === 'old' ? OLD : null), forget: async (id) => { got.forget.push(id); }, fresh: async () => { await server.switched(); },
    quick: (n) => { got.quick.push(n); }, capture: async ({ big }) => { got.capture++; if (big) got.big++; return PIXEL; }, answer: () => {}, state: () => ({ address: 'sir', mode, can: ['chats', 'mode', 'control', 'hands', 'voice', 'files'] }) },
});
const base = `http://127.0.0.1:${server.port}`;
// What the phone hears: a second and a half of nothing, words (noise that comes and goes, as speech does), and nothing again.
const WAV = path.join(os.tmpdir(), `jarvis-hears-${process.pid}.wav`);
{
  const rate = 16_000, n = rate * 6, b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  let seed = 7; const noise = () => { seed = (seed * 16_807) % 2_147_483_647; return (seed / 2_147_483_647) * 2 - 1; };
  for (let i = 0; i < n; i++) { const t = i / rate, on = t > 1.5 && t < 3.2 ? 0.55 * Math.abs(Math.sin(t * 13)) : 0.0008; b.writeInt16LE(Math.round(noise() * on * 32_000), 44 + i * 2); }
  fs.writeFileSync(WAV, b); process.on('exit', () => fs.rmSync(WAV, { force: true }));
}
const browser = await chromium.launch({ executablePath: CHROME, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${WAV}`] });
const wrong = [];

async function open(width, height, { url = '/?demo=fast', ...more } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, ...more });
  ctx.setDefaultTimeout(8000);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => wrong.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error') wrong.push(m.text()); }); // also what the content policy refuses
  await p.goto(base + url);
  return p;
}
const place = (p, want) => p.waitForFunction((w) => document.getElementById('app').dataset.place === w, want);
const ready = (p) => p.waitForSelector('#ideas button');
const tell = (p, ...msgs) => p.evaluate((l) => { for (const m of l) window.Jarvis.app.message(m); }, msgs);
/** Everything that can be touched is 44 px or more, and nothing makes the page wider than the phone. */
async function fits(p, where) {
  const bad = await p.evaluate(() => {
    const top = document.querySelector('dialog[open]') ?? document.body, out = [];
    for (const e of top.querySelectorAll('button, summary, .pick label, .rows label')) {
      if (!e.checkVisibility() || (top === document.body && e.closest('dialog'))) continue;
      const r = e.getBoundingClientRect();
      if (r.width < 43.5 || r.height < 43.5) out.push(`${e.id || e.textContent.trim() || e.getAttribute('aria-label')} is ${Math.round(r.width)} x ${Math.round(r.height)}`);
    }
    for (const e of [document.documentElement, document.getElementById('log')]) if (e.scrollWidth > e.clientWidth) out.push(`${e.id || 'page'} scrolls sideways`);
    return out;
  });
  assert.deepEqual(bad, [], where);
}

const tests = {
  /** The screen as video: played, told to the Mac picture by picture, tapped in the right spot, and pictures again when the Mac has no more. */
  async film() {
    let mine = null; // its own linked phones: the other tests run at the same time, and one code counts at a time
    const own = { read: async () => (mine ? JSON.parse(mine) : null), write: async (o) => { mine = JSON.stringify(o); } };
    const videos = await startPhone({
      port: 0, host: '127.0.0.1', tls: null, store: own, taps: () => true, frameMs: 100, staticDir: path.join(root, 'apps/phone'), fontsDir: path.join(root, 'apps/desktop/ui/shared/fonts'), sharedDir: path.join(root, 'apps/desktop/ui/overlay'),
      hooks: { ask: async () => {}, audio: async () => '', answer: () => {}, quick: () => {}, hand: async (a) => { film.hand = a; }, capture: async () => PIXEL, state: () => ({ can: ['control'] }),
        film: (on) => { film.on = on; return { key: () => { film.keys++; }, got: (n) => { film.got.push(n); }, stop: () => { film.stopped++; } }; } },
    });
    const { code } = await createPairing(own), { token } = await redeem(own, code, 'Phone');
    const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }), p = await ctx.newPage();
    p.on('pageerror', (e) => wrong.push(e.message));
    await p.addInitScript((t) => localStorage.setItem('jarvis.token', t), token);
    await p.goto(`http://127.0.0.1:${videos.port}/`); await p.waitForSelector('#view-btn:not([disabled])');
    const until2 = async (f, what) => { for (let i = 0; i < 200 && !f(); i++) await p.waitForTimeout(20); assert.ok(f(), what); };
    await p.click('#view-btn'); await until2(() => film.on, 'asked for video');
    const desc = CLIP[0].toString('base64'), config = { codec: `avc1.${CLIP[0].subarray(1, 4).toString('hex')}`, desc, w: 320, h: 200, at: [0, 0, 1440, 900] };
    film.on.config(config);
    for (let i = 1; i < CLIP.length; i++) { film.on.frame(filmFrame(i), { n: i, key: i === 1, at: Date.now() }); await until2(() => film.got.at(-1) === i, `picture ${i} is shown before the next one comes: none is kept back`); }
    await p.waitForSelector('#screen-film:not([hidden])');
    const lit = () => p.evaluate(() => { const c = document.getElementById('screen-film'), n = c.width; return [n, c.height, c.getContext('2d').getImageData(100, 120, 1, 1).data[0], c.getContext('2d').getImageData(300, 10, 1, 1).data[0]]; });
    const [w, h, inside, outside] = await lit(); assert.deepEqual([w, h], [320, 200]); assert.ok(inside > 180 && outside < 60, `the picture itself: ${inside}, ${outside}`);
    if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, 'film.png') });
    await p.click('#full-btn'); await place(p, 'full'); assert.equal(film.keys, 0, 'the same video, only larger');
    const g = await p.locator('#glass').boundingBox(); await p.touchscreen.tap(g.x + g.width / 2, g.y + g.height / 2); await until2(() => film.hand, 'a tap'); assert.ok(Math.abs(film.hand.x - 0.5) < 0.02 && Math.abs(film.hand.y - 0.5) < 0.02);
    // Bytes that make no sense: it asks from the start, and shows pictures after a few times.
    for (let i = 0; i < 3; i++) { const from = film.stopped; film.on.config(config); const bad = filmFrame(1); bad.fill(0xff, 13); film.on.frame(bad, { n: 1, key: true, at: Date.now() }); await until2(() => film.stopped > from, `again ${i}`); }
    await p.waitForSelector('#screen-img[src]'); assert.equal(await p.locator('#screen-film').isVisible(), false);
    // The Mac has no video any more: pictures from then on, without asking.
    await p.reload(); film.on = null; await p.waitForSelector('#view-btn:not([disabled])'); await p.click('#view-btn'); await until2(() => film.on, 'video again');
    film.on.gone(); await p.waitForSelector('#screen-img[src]');
    await ctx.close(); await videos.close();
  },
  async chat() {
    const p = await open(390, 844);
    await ready(p); await place(p, 'home'); await fits(p, 'a new chat');
    assert.match(await p.textContent('#hello-title'), /^Good (morning|afternoon|evening), sir\.$/);
    await p.focus('#say-text'); await place(p, 'dock'); // the keyboard takes room
    await p.fill('#say-text', 'Check my email'); await p.press('#say-text', 'Enter');
    await p.waitForSelector('.steps.now li.now');
    await p.waitForSelector('#screen:not([hidden])');
    await p.waitForSelector('#stop:not([hidden])');
    await p.waitForSelector('.him.last');
    assert.equal(await p.locator('.him .words li').count(), 4, 'a list is a list');
    assert.equal(await p.locator('.steps.now').count(), 0, 'the steps fold into one line');
    await p.waitForSelector('#screen', { state: 'hidden' });
    await fits(p, 'an answer');
    // Text from the Mac is text; his own words may be in any script.
    await tell(p, { kind: 'agent', id: 'x', state: 'start' }, { kind: 'agent', id: 'x', text: '<b>bold</b> <img src=x onerror=alert(1)>', final: true }, { kind: 'you', id: 'ar', text: 'مرحبا' });
    assert.equal(await p.locator('.him b, .him img').count(), 0);
    assert.match(await p.locator('.him .words').last().textContent(), /<b>bold<\/b>/);
    assert.equal(await p.locator('.you').last().evaluate((e) => getComputedStyle(e).direction), 'rtl');
    // Reading further up: new words don't move the page, and a button leads down.
    await tell(p, { kind: 'say', id: 'long', text: 'A line.\n\n'.repeat(60) });
    await p.evaluate(() => { document.getElementById('log').scrollTop = 100; });
    await p.waitForTimeout(80);
    await tell(p, { kind: 'agent', id: 'y', state: 'start' }, { kind: 'agent', id: 'y', delta: 'More.\n\n'.repeat(20) });
    assert.equal(await p.evaluate(() => document.getElementById('log').scrollTop), 100, 'the page stays where it is read');
    await p.click('#jump'); await p.waitForSelector('#jump', { state: 'hidden' });
  },
  async screen() {
    const p = await open(390, 844);
    await ready(p);
    // Closed by hand it stays closed, until the next request.
    await tell(p, { kind: 'agent', id: 'a', state: 'start' }, { kind: 'agent', id: 'a', tool: 'working in Mail' });
    await p.waitForSelector('#screen:not([hidden])'); await p.click('#screen-close');
    await tell(p, { kind: 'agent', id: 'a', tool: 'working in Calendar' });
    assert.equal(await p.isHidden('#screen'), true, 'closed by hand');
    await p.click('#view-btn'); await p.waitForSelector('#screen-img[src]');
    await p.click('#full-btn'); await place(p, 'full'); await fits(p, 'full screen, standing');
    await p.setViewportSize({ width: 844, height: 390 });
    await p.waitForFunction(() => document.getElementById('glass').clientHeight === 390);
    await fits(p, 'full screen, on its side');
    // A question shows on top and is answered there.
    await tell(p, { kind: 'ask', id: 'q1', prompt: 'Send this email?', choices: ['Send', "Don't send"] });
    await p.waitForSelector('#ask[open]'); await fits(p, 'a question');
    await p.keyboard.press('Escape');
    assert.equal(await p.isVisible('#ask-q'), true, 'a question is answered, not brushed aside');
    await p.click('#ask-yes'); await p.waitForSelector('#ask', { state: 'hidden' });
    await tell(p, { kind: 'ask', id: 'q2', prompt: 'Still there?', choices: ['Yes', 'No'] }, { kind: 'ask_done', id: 'q2' });
    assert.equal(await p.isHidden('#ask-q'), true, 'answered on the Mac');
    await p.click('#keys-btn'); await p.waitForSelector('#keys-text'); await fits(p, 'the keys');
    await p.click('#full-close'); await place(p, 'dock');
  },
  async chats() {
    const p = await open(390, 844);
    await ready(p); await p.click('#past-btn');
    await p.waitForSelector('#past-list button'); await fits(p, 'past chats');
    await p.fill('#past-find', 'lisbon');
    const rows = (n) => p.waitForFunction((k) => document.querySelectorAll('#past-list .chat').length === k, n);
    await rows(1);
    await p.fill('#past-find', 'zzzz'); await p.waitForSelector('#past-list >> text=No chat has those words');
    // Found by what was said in it, which shows; opening it goes there.
    await p.fill('#past-find', 'madrid'); await p.waitForSelector('#past-list .chat small'); await rows(1);
    assert.match(await p.textContent('#past-list .chat small'), /Madrid/); await fits(p, 'a chat that was found');
    // Deleting asks first, and leaves the others.
    await p.fill('#past-find', ''); await rows(6);
    await p.locator('#past-list .chat').last().locator('.icon').click(); await p.waitForSelector('#ask[open]'); assert.match(await p.textContent('#ask-q'), /^Delete “What to cook/); await p.click('#ask-no');
    await p.waitForSelector('#past[open]'); await rows(6);
    await p.locator('#past-list .chat').last().locator('.icon').click(); await p.click('#ask-yes'); await p.waitForSelector('#past[open]'); await rows(5);
    await p.fill('#past-find', 'madrid'); await rows(1); await p.click('#past-list .chat button');
    await p.waitForSelector('.him.found, .you.found');
    await p.waitForSelector('text=Write here to carry on with it.');
    assert.match(await p.textContent('.him .words'), /Madrid/);
    await p.fill('#say-text', 'And by bus?'); await p.click('#send');
    await p.waitForFunction(() => document.querySelectorAll('.you').length === 2);
    await p.waitForFunction(() => !document.getElementById('work-note').textContent);
    for (const [btn, sheet] of [['#more-btn', '#more-sheet'], ['#mode-btn', '#mode-sheet'], ['#add-btn', '#add-sheet']]) { await p.click(btn); await p.waitForSelector(`${sheet}[open]`); await fits(p, sheet); await p.keyboard.press('Escape'); await p.waitForSelector(sheet, { state: 'hidden' }); }
  },
  async hands() {
    const p = await open(320, 568);
    await ready(p); await fits(p, 'a small phone');
    // Touched while the keyboard is up, an idea is asked: it doesn't move away first.
    await p.focus('#say-text'); await place(p, 'dock'); await p.locator('#ideas button').last().click(); await p.waitForSelector('.you');
    await p.click('#past-btn'); await p.click('#new-chat'); await place(p, 'home');
    // While the orb glides to another place it passes over other buttons: a touch there is theirs, not the orb's.
    const onOrb = () => p.evaluate(() => { const r = document.getElementById('orb').getBoundingClientRect(); return !!document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('#orb'); });
    await p.waitForTimeout(600); assert.equal(await onOrb(), true);
    assert.equal(await p.evaluate(() => { const o = document.getElementById('orb'); window.Jarvis.app.set({ typed: true }); const a = o.getAnimations()[0]; a.pause(); a.currentTime = 200; const r = o.getBoundingClientRect(), hit = !!document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('#orb'); a.play(); return hit; }), false, 'gliding');
    await p.waitForTimeout(600); assert.equal(await onOrb(), true, 'and there it can be touched again');
    await p.evaluate(() => window.Jarvis.app.set({ typed: false })); await place(p, 'home');
    await p.waitForTimeout(500);
    await p.click('#orb'); await place(p, 'talk'); await fits(p, 'hands-free');
    await p.waitForSelector('.you'); await p.click('#hands-end'); await place(p, 'dock');
    await p.click('#more-btn'); await fits(p, 'the menu on a small phone');
  },
  async off() {
    const p = await open(390, 844, { reducedMotion: 'reduce' });
    await ready(p);
    assert.ok(await p.evaluate(() => { const c = document.querySelector('#orb canvas'); return c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some((v) => v > 200); }), 'the orb stands still, but it is there');
    await p.click('#more-btn'); await p.click('text=Jarvis is off');
    await p.waitForSelector('text=Your Mac is on, but Jarvis is closed.'); await fits(p, 'Jarvis is off');
    assert.equal(await p.isDisabled('#say-text'), true);
    await p.click('#hello-act'); await ready(p); await p.waitForFunction(() => !document.getElementById('say-text').disabled);
    await p.click('#more-btn'); await p.click("text=The Mac doesn't answer"); await p.waitForSelector('text=on the same Wi-Fi.'); await p.click('#hello-act');
    await p.waitForSelector('text=Hold the orb to talk'); await p.click('#more-btn'); await p.click('text=not linked yet'); await p.waitForSelector('#pair-form'); await fits(p, 'linking');
  },
  // The real page with the real server: linked with a code, asking, past chats, the mode, watching, and working the Mac
  // by hand; what this Mac can't do yet isn't offered.
  async real() {
    const { code } = await createPairing(store);
    const p = await open(390, 844, { url: `/?code=${code}` });
    const until = async (fn, what) => { for (let i = 0; i < 120 && !fn(); i++) await p.waitForTimeout(25); assert.ok(fn(), what); };
    await p.click('#pair-go'); await ready(p);
    await p.waitForFunction(() => document.getElementById('mode-name').textContent === 'Background');
    for (const id of ['#power', '#demo-rows']) assert.equal(await p.locator(id).evaluate((e) => e.hidden), true, `${id} isn't offered`);
    await p.fill('#say-text', 'hello'); await p.click('#send');
    await until(() => got.ask.length, 'asked'); assert.deepEqual(got.ask, ['hello']);
    const at = Date.now();
    for (const m of [{ kind: 'you', id: 'u1', text: 'hello', at }, { kind: 'agent', id: 'r1', state: 'start' }, { kind: 'agent', id: 'r1', text: 'Good evening.', final: true, at }]) server.broadcast(m);
    await p.waitForSelector('text=Good evening.');

    // An old chat: what is said meanwhile isn't mixed into it; writing in it carries on with it.
    const oldOne = async () => { await p.click('#past-btn'); await p.click('#past-list >> text=About leeks'); await p.waitForSelector('text=Butter, slowly.'); };
    await oldOne();
    server.broadcast({ kind: 'say', id: 's1', text: 'Said meanwhile.', at: Date.now() });
    await p.waitForTimeout(150); assert.equal(await p.locator('#msgs >> text=Said meanwhile.').count(), 0);
    await p.click('#work-act'); await p.waitForSelector('#msgs >> text=Said meanwhile.'); await p.waitForSelector('#msgs >> text=Good evening.');
    await oldOne(); await p.fill('#say-text', 'and eggs?'); await p.click('#send');
    await until(() => got.ask.length === 2, 'asked there'); assert.deepEqual(got.ask[1], ['and eggs?', 'old']);
    await p.click('#past-btn'); await p.click('#new-chat'); await ready(p);

    // The mode.
    await p.click('#mode-btn'); await p.waitForSelector('#mode-sheet[open]');
    // Touched open, nothing has a ring: that is for a keyboard, and it looks like a choice. With a keyboard, there is one.
    const ring = () => p.evaluate(() => getComputedStyle(document.activeElement).outlineStyle);
    assert.equal(await p.evaluate(() => !!document.activeElement.closest('#modes')), false); assert.equal(await ring(), 'none');
    await p.keyboard.press('Tab'); assert.equal(await p.evaluate(() => document.activeElement.getAttribute('aria-checked')), 'true', 'the one that is on'); assert.equal(await ring(), 'solid');
    await p.keyboard.press('ArrowDown'); assert.match(await p.evaluate(() => document.activeElement.textContent), /^Drive/);
    await p.click('#modes >> text=Guide');
    await p.waitForFunction(() => document.getElementById('mode-name').textContent === 'Guide'); assert.deepEqual(got.mode, ['guide']);

    // The screen: sharper when it fills the phone. A tap, holding, two fingers, words and a key.
    await p.click('#view-btn'); await p.waitForSelector('#screen-img[src]'); assert.equal(got.big, 0);
    await p.click('#full-btn'); await place(p, 'full'); await until(() => got.big, 'a sharper picture');
    const g = await p.locator('#glass').boundingBox(), mid = { x: g.x + g.width / 2, y: g.y + g.height / 2 };
    await p.touchscreen.tap(mid.x, g.y + 10); // beside the picture
    await p.waitForTimeout(350); assert.equal(got.hand.length, 0, 'the black bar is not the Mac');
    await p.touchscreen.tap(mid.x, mid.y);
    await until(() => got.hand.length, 'a tap'); const [t] = got.hand; assert.equal(t.kind, 'tap'); assert.equal(t.how, undefined); assert.ok(Math.abs(t.x - 0.5) < 0.02 && Math.abs(t.y - 0.5) < 0.02);
    got.hand.length = 0;
    const touch = await p.context().newCDPSession(p), two = (type, dy) => touch.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: mid.x - 20, y: mid.y + dy, id: 1 }, { x: mid.x + 20, y: mid.y + dy, id: 2 }] });
    await two('touchStart', 0); for (let k = 1; k <= 8; k++) await two('touchMove', -k * 5); await two('touchEnd', 0);
    await until(() => got.hand.length, 'scrolling'); await p.waitForTimeout(150);
    assert.ok(got.hand.length < 8, 'joined up, not one for every movement');
    const far = got.hand.reduce((n, a) => n + a.dy, 0) * (await p.locator('#screen-img').evaluate((e) => { const k = Math.min(e.parentElement.clientWidth / e.naturalWidth, e.parentElement.clientHeight / e.naturalHeight); return e.naturalHeight * k; }));
    assert.ok(got.hand.every((a) => a.kind === 'scroll' && a.x > 0.3 && a.x < 0.7) && far < -25 && far > -45, `as far as the fingers went: ${far}`);
    got.hand.length = 0;
    await p.click('#keys-btn'); await p.fill('#keys-text', 'Hi there'); await p.press('#keys-text', 'Enter'); await p.click('[data-key="return"]');
    await until(() => got.hand.length === 2, 'typing'); assert.deepEqual(got.hand, [{ kind: 'type', text: 'Hi there' }, { kind: 'key', key: 'return' }]);
    await p.click('#full-close'); await p.click('#screen-close');

    // A photo waits above the message bar, can be taken away, and goes with the question; a file is named in the chat.
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
    const add = async (which, file) => { await p.click('#add-btn'); await p.locator('#add-sheet input').nth(which).setInputFiles(file); await p.waitForSelector('#along:not([hidden])'); };
    await add(1, { name: 'me.png', mimeType: 'image/png', buffer: png }); await fits(p, 'a photo waiting');
    if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, 'along.png') });
    await p.click('#along-drop'); await p.waitForSelector('#along', { state: 'hidden' });
    got.ask.length = got.more.length = 0;
    await add(1, { name: 'me.png', mimeType: 'image/png', buffer: png }); await p.click('#send');
    await until(() => got.ask.length, 'asked about the photo');
    assert.equal(got.ask[0], 'What is this?'); assert.equal(got.more[0].file.photo, true); assert.equal(got.more[0].file.data.readUInt16BE(0), 0xffd8, 'a JPEG, whatever it was');
    server.broadcast({ kind: 'you', id: 'u7', text: 'What is this?', attach: got.more[0].file.id, at: Date.now() }); await p.waitForSelector('.you img');
    await add(2, { name: 'plan.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF') }); await p.fill('#say-text', 'Sum it up'); await p.click('#send');
    await until(() => got.ask.length === 2, 'asked about the file'); assert.deepEqual([got.ask[1], got.more[1].file.name, got.more[1].file.photo, String(got.more[1].file.data)], ['Sum it up', 'plan.pdf', false, '%PDF']);
    server.broadcast({ kind: 'you', id: 'u8', text: 'Sum it up', file: 'plan.pdf', at: Date.now() }); await p.waitForSelector('.you .file');

    // Hands-free: what is said goes to the Mac at the pause, its voice plays here, and nothing is heard meanwhile.
    await p.click('#orb'); await place(p, 'talk');
    for (let i = 0; i < 500 && !got.audio.length; i++) await p.waitForTimeout(25);
    assert.equal(got.audio.length, 1, 'what was said'); await until(() => got.ask.length === 3, 'asked by voice'); assert.equal(got.ask[2], 'What time is it?');
    const seconds = (got.audio[0].length - 44) / 32_000; assert.ok(seconds > 1.5 && seconds < 4, `${seconds} s: the words, not the wait for them`);
    const me = got.more[2].device, pcm = Buffer.alloc(24_000 * 2 * 4).toString('base64'); // four seconds
    server.broadcast({ kind: 'agent', id: 'v1', state: 'start' }); server.tell(me, { kind: 'speech', id: 's1', rate: 24_000, pcm }); server.tell(me, { kind: 'speech', id: 's1', end: true }); server.broadcast({ kind: 'agent', id: 'v1', text: 'Nine.', final: true, at: Date.now() });
    await p.waitForFunction(() => document.getElementById('hands-line').textContent === 'Speaking'); await p.waitForSelector('#hands-stop:not([hidden])');
    if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, 'hands.png') });
    await p.waitForTimeout(3000); assert.equal(got.audio.length, 1, 'it does not listen to itself');
    await p.waitForFunction(() => document.getElementById('hands-line').textContent !== 'Speaking');
    for (let i = 0; i < 500 && got.audio.length < 2; i++) await p.waitForTimeout(25);
    assert.equal(got.audio.length, 2, 'and then it is the user\'s turn again');
    await p.click('#orb'); await place(p, 'dock');
    await p.waitForTimeout(250); assert.equal(server.viewers(), 0, 'no pictures are taken for nobody');
  },
  /** Jarvis turned off and started again from the page, with the real starter on the same address in between. */
  async power() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-power-test-')), s = net.createServer();
    await new Promise((r) => { s.listen(0, '127.0.0.1', r); }); const { port } = s.address(); await new Promise((r) => { s.close(r); });
    let mine = null, jarvis = null, opened = 0;
    const list = { read: async () => (mine ? JSON.parse(mine) : null), write: async (o) => { mine = JSON.stringify(o); } };
    const { token } = await redeem(list, (await createPairing(list)).code, 'Phone');
    const staticDir = path.join(root, 'apps/phone'), sharedDir = path.join(root, 'apps/desktop/ui/overlay'), fontsDir = path.join(root, 'apps/desktop/ui/shared/fonts');
    const run = async () => { jarvis = await startPhone({ port, host: '127.0.0.1', tls: ensureCert(dir, { name: 'localhost' }), store: list, staticDir, sharedDir, fontsDir, hooks: { off: async () => { setTimeout(() => jarvis.close(), 300); }, state: () => ({ address: 'sir', mode: 'guide', can: ['mode', 'power'] }) } }); };
    await run();
    const starter = createStarter({ port, host: '127.0.0.1', staticDir, sharedDir, fontsDir, store: list, tls: () => readCert(dir), retryMs: 300, awayMs: 100, open: async () => { opened++; setTimeout(async () => { await askToLetGo(port); await new Promise((r) => { setTimeout(r, 1200); }); await run(); }, 1200); } });
    starter.start();
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, ignoreHTTPSErrors: true }), p = await ctx.newPage();
    p.on('pageerror', (e) => wrong.push(e.message));
    await p.addInitScript(() => { window.seen = []; new window.MutationObserver(() => { const t = document.getElementById('hello-title')?.textContent; if (t && window.seen.at(-1) !== t) window.seen.push(t); }).observe(document, { subtree: true, childList: true, characterData: true }); });
    await p.goto(`https://127.0.0.1:${port}/?none`); await p.evaluate((t) => window.Jarvis.keep.set('token', t), token); await p.reload();
    const title = (re) => p.waitForFunction((w) => new RegExp(w).test(document.getElementById('hello-title').textContent), re, { timeout: 12_000 });
    await title('^Good '); await p.evaluate(() => { window.seen.length = 0; });
    await p.click('#more-btn'); await p.click('#power'); await p.click('text=Turn off >> visible=true');
    await title('^Turning Jarvis off'); await title('^Jarvis is off');
    assert.equal(await p.locator('#say-text').isDisabled(), true); assert.equal(await p.locator('#power').evaluate((e) => e.hidden), true);
    if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, 'off.png') });
    await p.click('#hello-act'); await title('^Starting Jarvis'); await title('^Good ');
    assert.equal(opened, 1);
    const seen = (await p.evaluate(() => window.seen)).map((t) => t.replace(/^Good .*/, 'Good'));
    assert.deepEqual(seen.slice(seen.indexOf('Turning Jarvis off')), ['Turning Jarvis off', 'Jarvis is off', 'Starting Jarvis', 'Good'], 'and never "your Mac doesn\'t answer" in between');
    starter.stop(); await jarvis.close(); fs.rmSync(dir, { recursive: true, force: true });
  },
};
const results = await Promise.allSettled(Object.values(tests).map((t) => t()));
await browser.close(); await server.close();
const failed = Object.keys(tests).filter((_, i) => results[i].status === 'rejected');
for (const [i, r] of results.entries()) if (r.status === 'rejected') console.error(`--- ${Object.keys(tests)[i]}\n${r.reason?.stack}`);
assert.deepEqual(failed, []);
assert.deepEqual(wrong, [], 'nothing went wrong in the page');
console.log('phonelook ok');
process.exit(0);
