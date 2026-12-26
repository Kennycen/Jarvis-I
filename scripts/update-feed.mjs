// @ts-check
// Writes latest.json, the file installed copies of Jarvis read to find a new version (main.rs: update()).
// It first checks every signature the way the app will, so a release nobody could install never gets out.
//   node scripts/update-feed.mjs <folder with the release's files>
import { createHash, createPublicKey, verify } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_URL = 'https://github.com/Kennycen/Jarvis-I';

/** What each system downloads to update itself. installers.yml gives the files these names. */
export const UPDATE_FILES = {
  'darwin-aarch64': 'Jarvis-macos-arm64.app.tar.gz',
  'windows-x86_64': 'Jarvis-windows-x64-setup.exe',
};

const decode = (/** @type {string} */ s) => Buffer.from(s, 'base64');
const lines = (/** @type {string} */ s) => decode(s).toString('utf8').split('\n');

/**
 * Throws unless `signature` was made with the app's own key, for this file and this version. Both are minisign's
 * text wrapped in base64, as Tauri writes them: 2 bytes for the method, 8 for the key's ID, then the key or signature.
 * @param {{ data: Buffer, signature: string, pubkey: string, version: string }} o
 */
export function checkSignature({ data, signature, pubkey, version }) {
  const key = decode(lines(pubkey)[1]);
  const [, sigLine, commentLine, allLine] = lines(signature);
  const sig = decode(sigLine), comment = commentLine.replace(/^trusted comment: /, '');
  if (!sig.subarray(2, 10).equals(key.subarray(2, 10))) throw new Error("signed with another key than the app's (tauri.conf.json, plugins.updater.pubkey)");
  // The fixed start of every ed25519 public key in the form Node reads.
  const publicKey = createPublicKey({ key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), key.subarray(10)]), format: 'der', type: 'spki' });
  const signed = sig.subarray(10);
  if (!verify(null, createHash('blake2b512').update(data).digest(), publicKey, signed)) throw new Error("the signature doesn't match the file");
  if (!verify(null, Buffer.concat([signed, Buffer.from(comment)]), publicKey, decode(allLine))) throw new Error("the signature's comment was changed");
  const made = /\tversion:(.+)$/.exec(comment)?.[1];
  if (made !== version) throw new Error(`the signature was made for ${made ?? 'no version'}, not ${version}`);
}

/**
 * @param {{ version: string, pubkey: string, date: string, files: Record<string, { data: Buffer, signature: string }> }} o
 */
export function updateFeed({ version, pubkey, date, files }) {
  const platforms = Object.fromEntries(Object.entries(UPDATE_FILES).map(([system, name]) => {
    const file = files[name];
    if (!file) throw new Error(`${name} or its signature is missing`);
    try { checkSignature({ ...file, pubkey, version }); } catch (e) { throw new Error(`${name}: ${/** @type {Error} */ (e).message}`); }
    return [system, { signature: file.signature, url: `${REPO_URL}/releases/download/v${version}/${name}` }];
  }));
  return { version, pub_date: date, platforms };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = process.argv[2];
  if (!dir) { console.error('Usage: node scripts/update-feed.mjs <folder>'); process.exit(1); }
  const conf = JSON.parse(fs.readFileSync(new URL('../apps/desktop/src-tauri/tauri.conf.json', import.meta.url), 'utf8'));
  /** @type {Record<string, { data: Buffer, signature: string }>} */
  const files = {};
  for (const name of Object.values(UPDATE_FILES)) {
    const file = path.join(dir, name);
    if (fs.existsSync(file) && fs.existsSync(`${file}.sig`)) files[name] = { data: fs.readFileSync(file), signature: fs.readFileSync(`${file}.sig`, 'utf8').trim() };
  }
  const feed = updateFeed({ version: conf.version, pubkey: conf.plugins.updater.pubkey, date: new Date().toISOString(), files });
  fs.writeFileSync(path.join(dir, 'latest.json'), `${JSON.stringify(feed, null, 2)}\n`);
  console.log(`latest.json: Jarvis ${feed.version} for ${Object.keys(feed.platforms).join(' and ')}`);
}
