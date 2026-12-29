// Settings → Phone (and the setup guide's phone step): switching the phone remote on and off, the pairing code and
// its QR code, the paired phones, and "Let phone taps click". sidekick.mjs owns one of these; the server itself is
// server.mjs, started only while the switch is on.
import { ensureCert } from './cert.mjs';
import { localName, pickLanAddress } from './lan.mjs';
import { CODE_TTL_MS, createPairing, listDevices, revoke } from './pairing.mjs';
import { PHONE_PORT } from './port.mjs';
import { startPhone } from './server.mjs';
import { askToLetGo } from './starter.mjs';

/** What the QR code opens: the phone page (at the Mac's name, or its address) with the one-time code. */
export const phonePairUrl = (address, port, code) => `https://${address}:${port}/?code=${encodeURIComponent(code)}`;

/** The QR code for url, as an SVG (dark on light with a quiet border, which every phone camera reads). */
export async function qrSvg(url) {
  const { default: QR } = await import('qrcode');
  return QR.toString(url, { type: 'svg', margin: 2, errorCorrectionLevel: 'M' });
}

const why = (e, port) => (e?.code === 'EADDRINUSE' ? `Another app is using port ${port}, so the phone remote can't start. Quit that app and switch this on again.`
  : e?.code === 'EACCES' ? `macOS didn't let Jarvis open port ${port}.` : `The phone remote didn't start: ${String(e?.message ?? e).slice(0, 160)}`);

/**
 * config: the app's settings (phoneEnabled, phoneTapClicks are read and written here); save(): writes them.
 * store: the paired-devices store. dir: where the certificate lives. hooks: server.mjs hooks. onChange(): the panel
 * and guide redraw. onSwitch(on): the phone remote was found or switched on or off. host, start, cert, lan, name, letGo, qr: replaceable in tests.
 */
export function createPhoneControl({ config, save, store, dir, staticDir, fontsDir = null, sharedDir = null, hooks, onChange = () => {}, onSwitch = () => {}, log = () => {}, port = PHONE_PORT, host = undefined, start = startPhone, cert = ensureCert, lan = pickLanAddress, name = localName, letGo = askToLetGo, qr = qrSvg, now = Date.now }) {
  let server = null, address = null, called = null, error = null, pairing = null, devices = [], starting = null, expiry = null;

  const refreshDevices = async () => { devices = await listDevices(store).catch(() => []); };
  // While Jarvis was closed the starter (starter.mjs) had the port: it is asked to let go. Another app isn't.
  async function take(opts) {
    for (let tries = 0; ; tries++) {
      try { return await start(opts); } catch (e) {
        if (e?.code !== 'EADDRINUSE' || tries >= 5 || !(await letGo(port))) throw e;
        await new Promise((r) => { setTimeout(r, 60); });
      }
    }
  }
  async function startServer() {
    if (server) return;
    address = lan();
    if (!address) { error = "This Mac isn't on a Wi-Fi or wired network, so a phone can't reach it."; return; }
    called = name();
    try {
      server = await take({
        port, host, staticDir, fontsDir, sharedDir, store, tls: cert(dir, { address, name: called }), log, taps: () => !!config.phoneTapClicks,
        hooks: { ...hooks, paired: async (d) => { pairing = null; clearTimeout(expiry); await refreshDevices(); log('phone_paired', { id: d.id }); onChange(); hooks.paired?.(d); } },
      });
      error = null;
    } catch (e) { server = null; error = why(e, port); log('phone_start', { error: String(e?.code ?? e?.message ?? e).slice(0, 80) }); }
  }
  async function stopServer() {
    clearTimeout(expiry); pairing = null;
    const s = server; server = null;
    await s?.close().catch(() => {});
  }

  const api = {
    /** Starts the server if the switch is on (at launch). */
    async init() { onSwitch(!!config.phoneEnabled); await refreshDevices(); if (config.phoneEnabled) await (starting ??= startServer().finally(() => { starting = null; })); onChange(); },
    /** The switch: on starts the server and makes a code to pair with; off stops it. */
    async setEnabled(on) {
      config.phoneEnabled = !!on; save(); onSwitch(!!on);
      if (on) { await (starting ??= startServer().finally(() => { starting = null; })); if (server) await api.newCode(); }
      else await stopServer();
      onChange();
    },
    /** A fresh pairing code and its QR code (the Mac may be on another network since: the server follows it). */
    async newCode() {
      if (!config.phoneEnabled) return;
      const here = lan();
      if (server && here && here !== address) await stopServer();
      if (!server) await startServer();
      if (!server) return onChange();
      const p = await createPairing(store, { now });
      const url = phonePairUrl(called ?? address, server.port, p.code);
      const byNumber = called ? phonePairUrl(address, server.port, p.code) : null; // for a phone that can't find the name
      pairing = { code: p.code, expiresAt: p.expiresAt, url, qr: await qr(url), ...(byNumber ? { byNumber: { url: byNumber, qr: await qr(byNumber) } } : {}) };
      clearTimeout(expiry);
      expiry = setTimeout(() => { pairing = null; onChange(); }, Math.max(0, p.expiresAt - now()));
      expiry.unref?.();
      onChange();
    },
    async remove(id) {
      const gone = await revoke(store, String(id));
      if (gone) server?.drop(String(id));
      await refreshDevices();
      onChange();
      return gone;
    },
    setTaps(on) { config.phoneTapClicks = !!on; save(); server?.refresh(); onChange(); },
    /** A feed message for every connected phone. */
    broadcast(msg) { server?.broadcast(msg); },
    /** A message for one phone. */
    tell(id, msg) { server?.tell(id, msg); },
    refresh() { server?.refresh(); },
    /** Another conversation is on now. */
    switched() { return server?.switched(); },
    running: () => !!server,
    /** For the panel and the guide (never the token hashes). */
    state() {
      return {
        enabled: !!config.phoneEnabled, running: !!server, error, address, name: called, port: server?.port ?? port, taps: !!config.phoneTapClicks,
        connected: server?.connected() ?? 0, devices,
        pairing: pairing && pairing.expiresAt > now() ? { code: pairing.code, url: pairing.url, qr: pairing.qr, byNumber: pairing.byNumber ?? null, expiresAt: pairing.expiresAt, ttlMs: CODE_TTL_MS } : null,
      };
    },
    close: stopServer,
  };
  return api;
}
