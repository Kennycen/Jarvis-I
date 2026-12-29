// The Mac's address on the home network, for the phone's QR code, and the name that stays when the address changes. Wi-Fi or Ethernet (en*) first; VPN tunnels,
// virtual-machine bridges and Apple's peer-to-peer links never, since a phone on the Wi-Fi can't reach them.
import { execFileSync } from 'node:child_process';
import os from 'node:os';

const SKIP = /^(utun|bridge|awdl|llw|lo|gif|stf|anpi|ap\d|vmnet|vboxnet|docker|tailscale|zt)/;
const PRIVATE = (a) => /^10\./.test(a) || /^192\.168\./.test(a) || /^172\.(1[6-9]|2\d|3[01])\./.test(a);

/** An IPv4 address a phone on the same network can reach, or null. */
export function pickLanAddress(interfaces = os.networkInterfaces()) {
  const found = [];
  for (const [name, list] of Object.entries(interfaces ?? {})) {
    if (SKIP.test(name)) continue;
    for (const a of list ?? []) {
      const v4 = a.family === 'IPv4' || a.family === 4;
      if (v4 && !a.internal && !/^169\.254\./.test(a.address)) found.push({ name, address: a.address });
    }
  }
  const rank = ({ name, address }) => (name === 'en0' ? 0 : /^en\d/.test(name) ? 1 : PRIVATE(address) ? 2 : 9);
  const best = found.filter((f) => rank(f) < 9).sort((a, b) => rank(a) - rank(b))[0];
  return best?.address ?? null;
}

const askMac = () => (process.platform === 'darwin' ? execFileSync('/usr/sbin/scutil', ['--get', 'LocalHostName'], { encoding: 'utf8', timeout: 3000 }) : '');
/** The Mac's own name on the network (Kitchen-Mac.local), or null: elsewhere such a name isn't sure to be found. */
export function localName(read = askMac) {
  try { const n = String(read()).trim(); return /^[a-z0-9][a-z0-9-]{0,62}$/i.test(n) ? `${n}.local` : null; } catch { return null; }
}
