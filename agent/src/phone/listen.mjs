// @ts-check
// How the phone's address is opened, by Jarvis (server.mjs) and by the starter (starter.mjs): on IPv4 and IPv6, since the
// Mac's name (….local) leads to both and a phone may try either. An IPv6 address can be reached from the internet when
// the router lets it, so whoever isn't on the home network is hung up on before a word is exchanged.
import net from 'node:net';
import os from 'node:os';

const HOME = new net.BlockList();
for (const [a, n] of /** @type {[string, number][]} */ ([['10.0.0.0', 8], ['172.16.0.0', 12], ['192.168.0.0', 16], ['169.254.0.0', 16], ['127.0.0.0', 8]])) HOME.addSubnet(a, n, 'ipv4');
for (const [a, n] of /** @type {[string, number][]} */ ([['fe80::', 10], ['fc00::', 7]])) HOME.addSubnet(a, n, 'ipv6');
HOME.addAddress('::1', 'ipv6');

/** Whether an address is on this computer's own network. @param {string | undefined} address */
export function isNear(address, interfaces = os.networkInterfaces()) {
  const a = String(address ?? '').replace(/%.*$/, '').replace(/^::ffff:(?=\d+\.)/i, ''), kind = net.isIP(a);
  if (!kind) return false;
  const type = kind === 4 ? 'ipv4' : 'ipv6';
  if (HOME.check(a, type)) return true;
  const own = new net.BlockList();
  for (const i of Object.values(interfaces).flat()) {
    const [at, bits] = i?.cidr?.split('/') ?? [];
    // Never a network so wide that it is more than a home's.
    if (i && !i.internal && at && Number(bits) >= (i.family === 'IPv4' ? 16 : 64)) own.addSubnet(at, Number(bits), i.family === 'IPv4' ? 'ipv4' : 'ipv6');
  }
  return own.check(a, type);
}

/**
 * Listens on port, everywhere (IPv4 and IPv6) or only on host. onReach: somebody near got this far ('v4' or 'v6').
 * @param {net.Server} server @param {{ port: number, host?: string, near?: (address: string | undefined) => boolean, onReach?: (by: 'v4' | 'v6') => void }} o
 * @returns {Promise<void>}
 */
export async function listenNear(server, { port, host, near = isNear, onReach = () => {} }) {
  server.prependListener('connection', (/** @type {net.Socket} */ s) => {
    if (!near(s.remoteAddress)) return s.destroy();
    onReach(net.isIPv4(String(s.remoteAddress).replace(/^::ffff:/i, '')) ? 'v4' : 'v6');
  });
  const on = (/** @type {string} */ at) => new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, at, () => { server.off('error', reject); resolve(undefined); });
  });
  if (host) return void (await on(host));
  try { await on('::'); } catch (/** @type {any} */ e) {
    if (!['EAFNOSUPPORT', 'EADDRNOTAVAIL', 'EINVAL'].includes(e?.code)) throw e;
    await on('0.0.0.0'); // IPv6 is switched off here
  }
}
