// Phone pairing (one-time codes for device tokens, only hashes kept) and the LAN address for the QR code. Run: npm test
import assert from 'node:assert/strict';
import { CODE_ALPHABET, createPairing, listDevices, redeem, revoke, verify } from '../../src/phone/pairing.mjs';
import { pickLanAddress } from '../../src/phone/lan.mjs';

const memStore = () => { let data = null; return { read: async () => (data ? JSON.parse(data) : null), write: async (o) => { data = JSON.stringify(o); }, raw: () => data ?? '' }; };
let t = 1_000_000;
const now = () => t;

// A fresh code: 8 characters from the easy-to-type alphabet, live for 5 minutes.
const store = memStore();
const { code, expiresAt } = await createPairing(store, { now });
assert.match(code, new RegExp(`^[${CODE_ALPHABET}]{8}$`));
assert.equal(expiresAt, t + 300_000);
assert.ok(!store.raw().includes(code), 'the code itself is never stored');

// Redeemed once (lower case and a dash are fine), never twice.
const dev = await redeem(store, `${code.slice(0, 4).toLowerCase()}-${code.slice(4)}`, 'Kenny\'s iPhone', { now });
assert.ok(dev && dev.id && /^[A-Za-z0-9_-]{43}$/.test(dev.token), 'a 32-byte base64url token');
assert.equal(await redeem(store, code, 'again', { now }), null, 'single use');
assert.ok(!store.raw().includes(dev.token), 'the raw token is never stored');

// Verify: the right token → the device (without its hash); a wrong one → null.
const v = await verify(store, dev.token, { now });
assert.equal(v.name, "Kenny's iPhone");
assert.equal(v.tokenHash, undefined);
assert.equal(await verify(store, 'x'.repeat(43), { now }), null);
assert.equal(await verify(store, '', { now }), null);
assert.equal(await verify(store, undefined, { now }), null);

// Expired: 300001 ms later the code doesn't work.
{
  const s = memStore();
  const c = await createPairing(s, { now });
  t += 300_001;
  assert.equal(await redeem(s, c.code, 'late', { now }), null, 'expired');
}
// A new code voids the old one.
{
  const s = memStore();
  const a = await createPairing(s, { now }), b = await createPairing(s, { now });
  assert.equal(await redeem(s, a.code, 'old', { now }), null, 'the old code is void');
  assert.ok(await redeem(s, b.code, 'new', { now }), 'the new one works');
}
// Ten wrong guesses void the live code, so it can't be guessed.
{
  const s = memStore();
  const c = await createPairing(s, { now });
  for (let i = 0; i < 10; i++) assert.equal(await redeem(s, 'AAAAAAAA' === c.code ? 'BBBBBBBB' : 'AAAAAAAA', 'guess', { now }), null);
  assert.equal(await redeem(s, c.code, 'real', { now }), null, 'voided after 10 wrong tries');
}

// Devices are listed without hashes; revoking one stops its token at once.
const list = await listDevices(store);
assert.equal(list.length, 1);
assert.deepEqual(Object.keys(list[0]).sort(), ['id', 'lastSeen', 'name', 'pairedAt']);
assert.equal(await revoke(store, dev.id), true);
assert.equal(await verify(store, dev.token, { now }), null, 'revoked');
assert.equal(await revoke(store, dev.id), false);
assert.deepEqual(await listDevices(store), []);

// A hostile device name is cleaned.
{
  const s = memStore();
  const c = await createPairing(s, { now });
  await redeem(s, c.code, '<script>alert(1)</script>', { now });
  assert.equal((await listDevices(s))[0].name, 'scriptalert1script');
}

// The LAN address: Wi-Fi, not the VPN tunnel or the VM bridge; IPv6-only → null.
const v4 = (address, internal = false) => ({ address, family: 'IPv4', internal });
assert.equal(pickLanAddress({ utun3: [v4('10.8.0.2')], en0: [v4('192.168.1.20')], bridge100: [v4('192.168.64.1')] }), '192.168.1.20');
assert.equal(pickLanAddress({ en5: [v4('10.0.0.7')], awdl0: [v4('192.168.9.9')] }), '10.0.0.7');
assert.equal(pickLanAddress({ eth0: [v4('172.20.1.4')], lo0: [v4('127.0.0.1', true)] }), '172.20.1.4');
assert.equal(pickLanAddress({ en0: [{ address: 'fe80::1', family: 'IPv6', internal: false }] }), null);
assert.equal(pickLanAddress({ en0: [v4('169.254.3.3')] }), null, 'no self-assigned address');
assert.equal(pickLanAddress({ utun0: [v4('10.8.0.2')] }), null);
assert.equal(pickLanAddress({}), null);
console.log('phone pairing ok');
