// Settings → Phone: the pairing address and QR code, the on/off switch starting and stopping the server, removing a
// phone, the taps switch, and what goes wrong in plain words. The server is a fake here (phoneserver.test.mjs runs a
// real one). Run: npm test
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createPhoneControl, phonePairUrl, qrSvg } from '../../src/phone/control.mjs';
import { redeem } from '../../src/phone/pairing.mjs';

assert.equal(phonePairUrl('192.168.1.20', 8443, 'ABCD2345'), 'https://192.168.1.20:8443/?code=ABCD2345');
const svg = await qrSvg(phonePairUrl('192.168.1.20', 8443, 'ABCD2345'));
assert.ok(svg.startsWith('<svg'), 'an SVG');
assert.match(svg, /<path/);

const memStore = () => { let data = null; return { read: async () => (data ? JSON.parse(data) : null), write: async (o) => { data = JSON.stringify(o); } }; };
const store = memStore();
const config = { phoneEnabled: false, phoneTapClicks: false };
let saves = 0, changes = 0, addr = '192.168.1.20';
const started = [], closed = [], dropped = [], refreshed = [];
const fakeStart = async (opts) => {
  if (opts.port === 1) throw Object.assign(new Error('listen EADDRINUSE'), { code: 'EADDRINUSE' });
  started.push(opts);
  return { port: opts.port, broadcast: () => {}, refresh: () => refreshed.push(1), drop: (id) => dropped.push(id), connected: () => 0, close: async () => { closed.push(1); } };
};
const certs = [], switched = [];
const opts = { config, save: () => saves++, store, dir: '/tmp/x', staticDir: '/tmp/page', hooks: {}, onChange: () => changes++, onSwitch: (on) => switched.push(on), start: fakeStart, name: () => null, cert: (dir, o) => { certs.push(o.address); return { key: 'k', cert: 'c' }; }, lan: () => addr, qr: async (u) => `<svg>${u}</svg>` };
const ctl = createPhoneControl(opts);

// Off by default: nothing listens.
await ctl.init();
assert.equal(started.length, 0, 'off by default');
assert.equal(ctl.state().enabled, false);

// On: saved, the server starts with a certificate for this address and the taps setting, and a code is ready.
await ctl.setEnabled(true);
assert.equal(config.phoneEnabled, true);
assert.ok(saves >= 1);
assert.equal(started.length, 1);
assert.equal(started[0].port, 8443);
assert.deepEqual(certs, ['192.168.1.20']);
assert.equal(started[0].taps(), false);
let s = ctl.state();
assert.equal(s.running, true);
assert.match(s.pairing.code, /^[A-Z2-9]{8}$/);
assert.equal(s.pairing.url, `https://192.168.1.20:8443/?code=${s.pairing.code}`);
assert.equal(s.pairing.qr, `<svg>${s.pairing.url}</svg>`);
assert.ok(changes > 0);

// The code pairs a phone; it shows in the list (no hashes) and the code is used up.
const d = await redeem(store, s.pairing.code, 'iPhone');
await started[0].hooks.paired(d);
s = ctl.state();
assert.equal(s.pairing, null, 'used up');
assert.deepEqual(s.devices.map((x) => x.name), ['iPhone']);
assert.ok(!JSON.stringify(s).includes('tokenHash'));

// The taps switch: saved and told to the phones.
ctl.setTaps(true);
assert.equal(config.phoneTapClicks, true);
assert.equal(started[0].taps(), true);
assert.equal(refreshed.length, 1);

// Removing a phone revokes it and cuts it off.
assert.equal(await ctl.remove(d.id), true);
assert.deepEqual(dropped, [d.id]);
assert.deepEqual(ctl.state().devices, []);
assert.equal(await ctl.remove('nope'), false);

assert.deepEqual(switched, [false, true], 'the starter is told, also at launch');

// A new network: a new code restarts the server with a certificate for the new address.
addr = '10.0.0.5';
await ctl.newCode();
assert.equal(closed.length, 1);
assert.equal(started.length, 2);
assert.deepEqual(certs, ['192.168.1.20', '10.0.0.5']);
assert.match(ctl.state().pairing.url, /^https:\/\/10\.0\.0\.5:8443\//);

// Off: the server stops and the code goes.
await ctl.setEnabled(false);
assert.equal(config.phoneEnabled, false);
assert.equal(closed.length, 2);
assert.equal(ctl.state().running, false);
assert.equal(ctl.state().pairing, null);

// Problems, in plain words: no network; the port taken by another app.
{
  const c = createPhoneControl({ ...opts, config: { phoneEnabled: false }, lan: () => null });
  await c.setEnabled(true);
  assert.match(c.state().error, /isn't on a Wi-Fi or wired network/);
  const busy = createPhoneControl({ ...opts, config: { phoneEnabled: false }, port: 1 });
  await busy.setEnabled(true);
  assert.match(busy.state().error, /Another app is using port 1/);
  assert.equal(busy.state().running, false);
}
// Started at launch when it was left on.
{
  const n = started.length;
  const c = createPhoneControl({ ...opts, config: { phoneEnabled: true } });
  await c.init();
  assert.equal(started.length, n + 1);
  assert.equal(c.state().pairing, null, 'no code until one is asked for');
  await c.close();
}
// The sidecar wires it: off by default, its settings messages, the phone's asks, and its pages ship with the app.
{
  const side = fs.readFileSync(new URL('../../src/sidekick.mjs', import.meta.url), 'utf8');
  assert.match(side, /phoneEnabled: false/);
  assert.match(side, /phoneTapClicks: false/);
  for (const id of ['phone:on', 'phone:off', 'phone:code', 'phone:taps:', 'phone:remove:']) assert.ok(side.includes(`'${id}`), `handles ${id}`);
  // By hand from the phone there is one way to the hands helper, and the safety check comes first on it, with the switch and mode of now.
  assert.match(side, /hand: \(action\) => phoneHand\.do\(action\),/);
  assert.match(side, /allowed: \(\) => \(\{ taps: !!config\.phoneTapClicks, mode: config\.mode \}\)/);
  const hand = fs.readFileSync(new URL('../../src/phone/hand.mjs', import.meta.url), 'utf8');
  assert.match(hand, /async function one\(a\) \{\n {4}const v = checkPhoneAction\(a, allowed\(\)\);\n {4}if \(v\.level === BLOCK\) return note\(v\.reason\);/);
  assert.match(side, /checkPhoneAction\(\{ kind: 'quick'/);
  const bundle = fs.readFileSync(new URL('../../scripts/bundle.sh', import.meta.url), 'utf8');
  assert.match(bundle, /dist\/phone/);
}
console.log('phone panel ok');
