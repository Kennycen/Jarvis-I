// The phone page's HTTPS certificate: self-signed, made once with openssl into ~/Jarvis/Data/phone/ (never the project
// folder), and made again only when the Mac's network address changes. HTTPS is what lets the phone use its microphone.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

/** { key, cert } (PEM strings) for address, creating them in dir when missing or made for another address. */
export function ensureCert(dir, { address = null, openssl = 'openssl' } = {}) {
  const keyFile = path.join(dir, 'key.pem'), certFile = path.join(dir, 'cert.pem'), metaFile = path.join(dir, 'cert.json');
  const meta = (() => { try { return JSON.parse(fs.readFileSync(metaFile, 'utf8')); } catch { return null; } })();
  if (fs.existsSync(keyFile) && fs.existsSync(certFile) && meta?.address === address) {
    return { key: fs.readFileSync(keyFile, 'utf8'), cert: fs.readFileSync(certFile, 'utf8') };
  }
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const base = ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '825', '-subj', '/CN=JARVIS', '-keyout', keyFile, '-out', certFile];
  const san = `subjectAltName=${address ? `IP:${address},` : ''}DNS:localhost`;
  try { execFileSync(openssl, [...base, '-addext', san], { stdio: 'ignore', timeout: 30_000 }); }
  catch { execFileSync(openssl, base, { stdio: 'ignore', timeout: 30_000 }); } // an openssl without -addext
  fs.chmodSync(keyFile, 0o600);
  fs.writeFileSync(metaFile, JSON.stringify({ address, made: Date.now() }), { mode: 0o600 });
  return { key: fs.readFileSync(keyFile, 'utf8'), cert: fs.readFileSync(certFile, 'utf8') };
}
