// @ts-check
// Starting Jarvis from the phone while it is closed: the starter holds the phone's address, opens Jarvis for a linked
// phone and nothing else, and hands the address over; and the Mac staying awake meanwhile. Run: npm test
import assert from 'node:assert/strict';
import fs from 'node:fs';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import { createAwake } from '../../src/phone/awake.mjs';
import { ensureCert, readCert } from '../../src/phone/cert.mjs';
import { createPhoneControl } from '../../src/phone/control.mjs';
import { localName } from '../../src/phone/lan.mjs';
import { createPairing, redeem } from '../../src/phone/pairing.mjs';
import { fromHere } from '../../src/phone/here.mjs';
import { isNear, listenNear } from '../../src/phone/listen.mjs';
import { askToLetGo, createStarter } from '../../src/phone/starter.mjs';

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-starter-test-'));
process.on('exit', () => fs.rmSync(TMP, { recursive: true, force: true }));
const sleep = (/** @type {number} */ ms) => new Promise((r) => { setTimeout(r, ms); });
const until = async (/** @type {() => any} */ fn, /** @type {string} */ what) => { for (let i = 0; i < 200; i++) { if (await fn()) return; await sleep(25); } assert.fail(`timed out: ${what}`); };

// ---------- the certificate: for the name and the address, and it stays when only the address changes ----------
const dir = path.join(TMP, 'phone');
assert.equal(readCert(dir), null, 'the starter never makes one');
const tls = ensureCert(dir, { address: '127.0.0.1', name: 'my-mac.local' });
assert.deepEqual(readCert(dir), tls);
assert.equal(ensureCert(dir, { address: '192.168.1.77', name: 'my-mac.local' }).cert, tls.cert, 'the phone is not warned again after a new address');
assert.notEqual(ensureCert(path.join(TMP, 'b'), { address: '127.0.0.1', name: 'a.local' }).cert, ensureCert(path.join(TMP, 'b'), { address: '127.0.0.1', name: 'b.local' }).cert);
assert.equal(localName(() => 'Kitchen-Mac\n'), 'Kitchen-Mac.local'); assert.equal(localName(() => { throw new Error('no'); }), null); assert.equal(localName(() => 'odd name;'), null);

// ---------- the starter ----------
let data = '';
let writes = 0;
const store = { read: async () => (data ? JSON.parse(data) : null), write: async (/** @type {any} */ o) => { writes++; data = JSON.stringify(o); } };
const { token } = /** @type {{ token: string }} */ (await redeem(store, (await createPairing(store)).code, 'Phone', { now: () => 1 }));
const page = path.join(TMP, 'page'); fs.mkdirSync(page); fs.writeFileSync(path.join(page, 'index.html'), '<title>JARVIS</title>');
let port = 0, opened = 0, away = 0;
/** @param {string} method @param {string} p @param {Record<string, string>} [headers] @returns {Promise<{ status: number, text: string }>} */
const ask = (method, p, headers = {}) => new Promise((resolve, reject) => {
  const req = https.request({ host: '127.0.0.1', port, path: p, method, rejectUnauthorized: false, headers, agent: false }, (res) => { let text = ''; res.on('data', (d) => { text += d; }); res.on('end', () => resolve({ status: res.statusCode ?? 0, text })); });
  req.on('error', reject); req.end();
});
const linked = { Authorization: `Bearer ${token}` };
const make = () => createStarter({ port, host: '127.0.0.1', staticDir: page, store, tls: () => readCert(dir), open: async () => { opened++; }, onAway: () => { away++; }, retryMs: 40, awayMs: 300 });
const net = await import('node:net');
{ const s = net.createServer(); await new Promise((r) => { s.listen(0, '127.0.0.1', () => r(null)); }); port = /** @type {any} */ (s.address()).port;
  // Jarvis has the address: the starter waits, and takes it once it is free.
  const starter = make(); starter.start(); await sleep(150); assert.equal(starter.holding(), false);
  await new Promise((r) => { s.close(r); }); await until(() => starter.holding(), 'taking the address');
  const before = writes;
  assert.match((await ask('GET', '/')).text, /JARVIS/, 'the same page');
  assert.equal((await ask('GET', '/api/hello')).status, 401); assert.equal((await ask('POST', '/api/start')).status, 401);
  assert.equal((await ask('POST', '/api/start', { Authorization: 'Bearer wrong' })).status, 401); assert.equal(opened, 0, 'only a linked phone starts it');
  assert.deepEqual(JSON.parse((await ask('GET', '/api/hello', linked)).text), { ok: true, off: true });
  // It does nothing else.
  for (const [m, p] of [['POST', '/pair'], ['POST', '/api/session'], ['POST', '/api/send'], ['GET', '/api/poll'], ['GET', '/api/start']]) assert.ok([404, 503].includes((await ask(m, p, linked)).status), p);
  assert.equal((await ask('POST', '/starter/let-go')).status, 404, 'not without the header');
  assert.equal(writes, before, 'and writes nothing');
  // It opens Jarvis once however often the phone asks, and says so until Jarvis asks for the address.
  assert.equal((await ask('POST', '/api/start', linked)).status, 202); assert.equal((await ask('POST', '/api/start', linked)).status, 202); assert.equal(opened, 1);
  assert.deepEqual(JSON.parse((await ask('GET', '/api/hello', linked)).text), { ok: true, off: true, starting: true });
  assert.equal(await askToLetGo(port), true); await until(() => !starter.holding(), 'letting go for Jarvis');
  await until(() => away === 1, 'being done'); assert.equal(starter.holding(), false, 'and it stays away');
}
{ // Without a linked phone nothing listens.
  const lonely = createStarter({ port, host: '127.0.0.1', staticDir: page, store: { read: async () => null }, tls: () => readCert(dir), open: async () => {}, retryMs: 20 });
  lonely.start(); await sleep(120); assert.equal(lonely.holding(), false); lonely.stop();
}
assert.ok(fromHere('127.0.0.1') && fromHere('::1') && fromHere('::ffff:127.0.0.1') && !fromHere('192.168.1.7') && !fromHere('') && !fromHere(undefined));

// ---------- who can reach it: the home network, by either kind of address, and nobody else ----------
{
  const nets = /** @type {any} */ ({ en0: [{ family: 'IPv4', internal: false, cidr: '192.168.1.7/24' }, { family: 'IPv6', internal: false, cidr: '2001:db8:0:7500::9/64' }], utun0: [{ family: 'IPv4', internal: false, cidr: '100.64.0.1/8' }] });
  for (const a of ['192.168.1.20', '::ffff:192.168.1.20', '10.1.2.3', '127.0.0.1', '::1', 'fe80::1%en0', 'fd12::1', '2001:db8:0:7500:1:2:3:4']) assert.equal(isNear(a, nets), true, a);
  for (const a of ['8.8.8.8', '::ffff:8.8.8.8', '2001:db8:0:7501::1', '2a00::1', '100.70.1.1', '172.32.0.1', '', 'nonsense', undefined]) assert.equal(isNear(a, nets), false, String(a));
  const s = net.createServer((c) => { c.end('hi'); }); /** @type {string[]} */ const by = []; let let_in = true;
  await listenNear(s, { port: 0, near: () => let_in, onReach: (b) => { by.push(b); } });
  const at = /** @type {any} */ (s.address()).port, hear = (/** @type {string} */ h) => new Promise((r) => { let t = ''; net.connect(at, h).on('data', (d) => { t += d; }).on('error', () => {}).on('close', () => r(t)); });
  assert.equal(await hear('127.0.0.1'), 'hi'); if (/** @type {any} */ (s.address()).family === 'IPv6') { assert.equal(await hear('::1'), 'hi'); assert.deepEqual(by, ['v4', 'v6']); }
  let_in = false; assert.equal(await hear('127.0.0.1'), '', 'hung up on'); s.close();
}

// ---------- Jarvis takes the address over from it, and says so when it is somebody else's ----------
{
  const starter = make(); starter.start(); await until(() => starter.holding(), 'holding it again');
  const config = { phoneEnabled: true }, opts = { config, save: () => {}, store, dir, staticDir: page, hooks: { state: () => ({}) }, port, host: '127.0.0.1', lan: () => '127.0.0.1', name: () => 'my-mac.local' };
  const jarvis = createPhoneControl(opts);
  await jarvis.init();
  assert.equal(jarvis.running(), true, String(jarvis.state().error)); assert.equal(starter.holding(), false);
  assert.equal(JSON.parse((await ask('GET', '/api/hello', linked)).text).off, undefined, 'the phone talks to Jarvis now');
  await jarvis.newCode();
  assert.match(jarvis.state().pairing?.url ?? '', new RegExp(`^https://my-mac\\.local:${port}/\\?code=`)); assert.equal(jarvis.state().address, '127.0.0.1');
  assert.match(jarvis.state().pairing?.byNumber?.url ?? '', /^https:\/\/127\.0\.0\.1:/, 'and a second way, without the name');
  await jarvis.close();
  // Jarvis was quit: the starter has it again.
  const next = make(); next.start(); await until(() => next.holding(), 'taking it back'); next.stop(); starter.stop();
  const other = net.createServer((s) => s.destroy()); await until(async () => new Promise((r) => { other.once('error', () => r(false)); other.listen(port, '127.0.0.1', () => r(true)); }), 'another app');
  const no = createPhoneControl(opts); await no.init(); assert.equal(no.running(), false); assert.match(no.state().error ?? '', /Another app is using port/);
  other.close();
}

// ---------- awake while a phone is connected, and a little after ----------
{
  /** @type {any[]} */ const runs = [];
  const awake = createAwake({ run: ({ screen }) => { const c = { screen, over: false, kill() { c.over = true; } }; runs.push(c); return c; }, lingerMs: 60 });
  awake.phones(1); awake.phones(2); assert.equal(runs.length, 1);
  awake.phones(0); awake.phones(1); await sleep(120); assert.equal(runs[0].over, false, 'it came back');
  awake.phones(0); await sleep(120); assert.equal(runs[0].over, true);
  awake.phones(1); awake.stop(); assert.ok(runs[1].over);
  // Its screen stays on only while a phone looks at it.
  awake.phones(1, true); assert.equal(runs[2].screen, true); awake.phones(1, false); await sleep(120); assert.ok(runs[2].over); assert.equal(runs[3].screen, false); awake.stop();
}
// ---------- what macOS is told to keep running is what the app has in it ----------
{
  const read = (/** @type {string} */ p) => fs.readFileSync(new URL(`../../../${p}`, import.meta.url), 'utf8');
  const label = 'io.github.kennycen.jarvis.phone', plist = read(`apps/desktop/src-tauri/launchd/${label}.plist`);
  assert.ok(plist.includes(`<string>${label}</string>`) && plist.includes('/Applications/Jarvis.app/Contents/Resources/sidecar/phonestarter.mjs'));
  assert.equal(JSON.parse(read('apps/desktop/src-tauri/tauri.macos.conf.json')).bundle.macOS.files[`Library/LaunchAgents/${label}.plist`], `launchd/${label}.plist`);
  assert.ok(read('agent/scripts/bundle.sh').includes('--outfile=dist/phonestarter.mjs'));
  const rust = read('apps/desktop/src-tauri/src/main.rs').split('fn phone_starter(')[1].split('\nfn ')[0];
  assert.ok(rust.includes(`"${label}.plist"`) && rust.includes('starts_with("/Applications/Jarvis.app/")'), 'only the copy the plist names registers');
}
console.log('phone starter ok');
