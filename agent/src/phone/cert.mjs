// The phone page's HTTPS certificate: self-signed, made once with openssl into ~/Jarvis/Data/phone/ (never the project
// folder). It is for the Mac's name and address, and made again only when the name changes (or, without a name, the
// address): each new one makes the phone warn again. HTTPS is what lets the phone use its microphone.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

/** { key, cert } (PEM strings) as they are in dir, or null. */
export function readCert(dir) {
  try { return { key: fs.readFileSync(path.join(dir, 'key.pem'), 'utf8'), cert: fs.readFileSync(path.join(dir, 'cert.pem'), 'utf8') }; } catch { return null; }
}

/** { key, cert } for name and address, creating them in dir when missing or made for another. */
export function ensureCert(dir, { address = null, name = null, openssl = 'openssl' } = {}) {
  const keyFile = path.join(dir, 'key.pem'), certFile = path.join(dir, 'cert.pem'), metaFile = path.join(dir, 'cert.json');
  const meta = (() => { try { return JSON.parse(fs.readFileSync(metaFile, 'utf8')); } catch { return null; } })();
  const have = meta && (meta.name ?? null) === name && (name || meta.address === address) ? readCert(dir) : null;
  if (have) return have;
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const base = ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '825', '-subj', '/CN=JARVIS', '-keyout', keyFile, '-out', certFile];
  const san = `subjectAltName=${name ? `DNS:${name},` : ''}${address ? `IP:${address},` : ''}DNS:localhost`;
  try { execFileSync(openssl, [...base, '-addext', san], { stdio: 'ignore', timeout: 30_000 }); }
  catch { execFileSync(openssl, base, { stdio: 'ignore', timeout: 30_000 }); } // an openssl without -addext
  fs.chmodSync(keyFile, 0o600);
  fs.writeFileSync(metaFile, JSON.stringify({ address, name, made: Date.now() }), { mode: 0o600 });
  return { key: fs.readFileSync(keyFile, 'utf8'), cert: fs.readFileSync(certFile, 'utf8') };
}
