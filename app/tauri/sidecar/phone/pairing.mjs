// Phone pairing: a one-time code (shown as a QR code in Settings → Phone) is traded once for a long-lived device
// token. Only SHA-256 hashes of codes and tokens are kept, in ~/Jarvis/Data/phone/devices.json (store below).
// store: { read(): Promise<obj|null>, write(obj): Promise<void> }.
import { createHash, randomBytes, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';

export const CODE_TTL_MS = 5 * 60_000;
export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // base32 without 0/O and 1/I, easy to type
const CODE_LEN = 8;
const MAX_TRIES = 10; // wrong codes before the live one is voided
const MAX_DEVICES = 10;
const SEEN_EVERY_MS = 60_000; // lastSeen is written at most this often

const sha = (s) => createHash('sha256').update(String(s)).digest('hex');
const sameHex = (a, b) => typeof a === 'string' && typeof b === 'string' && a.length === b.length && timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
export const normalCode = (c) => String(c ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const cleanName = (n) => String(n ?? '').replace(/[^\p{L}\p{N} '’._-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 40) || 'Phone';

// One change at a time per store, so a pairing and a verify never write over each other.
const chains = new WeakMap();
function serial(store, fn) {
  const next = (chains.get(store) ?? Promise.resolve()).then(fn, fn);
  chains.set(store, next.catch(() => {}));
  return next;
}
const load = async (store) => {
  const j = await store.read().catch(() => null);
  return { pending: j?.pending ?? null, devices: Array.isArray(j?.devices) ? j.devices : [] };
};

/** A fresh pairing code; any earlier one stops working. */
export function createPairing(store, { now = Date.now, ttlMs = CODE_TTL_MS } = {}) {
  return serial(store, async () => {
    const s = await load(store);
    const code = Array.from({ length: CODE_LEN }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');
    const expiresAt = now() + ttlMs;
    s.pending = { codeHash: sha(code), expiresAt, tries: 0 };
    await store.write(s);
    return { code, expiresAt };
  });
}

/** Trades a live code for a device token, once. null when the code is wrong, used or expired. */
export function redeem(store, code, deviceName, { now = Date.now } = {}) {
  return serial(store, async () => {
    const s = await load(store), p = s.pending;
    if (!p || now() > p.expiresAt) return null;
    if (!sameHex(sha(normalCode(code)), p.codeHash)) {
      p.tries = (p.tries ?? 0) + 1;
      if (p.tries >= MAX_TRIES) s.pending = null;
      await store.write(s);
      return null;
    }
    const token = randomBytes(32).toString('base64url'), id = randomUUID();
    s.pending = null;
    s.devices = [...s.devices, { id, name: cleanName(deviceName), tokenHash: sha(token), pairedAt: now(), lastSeen: now() }].slice(-MAX_DEVICES);
    await store.write(s);
    return { id, token };
  });
}

const visible = ({ tokenHash, ...d }) => d;

/** The paired device a token belongs to (without its hash), or null. */
export function verify(store, token, { now = Date.now } = {}) {
  return serial(store, async () => {
    if (typeof token !== 'string' || !token) return null;
    const s = await load(store), h = sha(token);
    const d = s.devices.find((x) => sameHex(h, x.tokenHash));
    if (!d) return null;
    if (now() - (d.lastSeen ?? 0) > SEEN_EVERY_MS) { d.lastSeen = now(); await store.write(s); }
    return visible(d);
  });
}

/** Forgets a device; its token stops working at once. */
export function revoke(store, id) {
  return serial(store, async () => {
    const s = await load(store), n = s.devices.length;
    s.devices = s.devices.filter((d) => d.id !== id);
    if (s.devices.length === n) return false;
    await store.write(s);
    return true;
  });
}

export const listDevices = (store) => serial(store, async () => (await load(store)).devices.map(visible));

/** A store backed by a JSON file (devices.json). */
export function fileStore(file, { readJson, writeJson }) {
  return { read: async () => readJson(file), write: (obj) => writeJson(file, obj) };
}
