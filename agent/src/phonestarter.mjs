// @ts-check
// Runs the phone's starter (phone/starter.mjs) as its own small program: macOS starts it at login and keeps it running
// while the phone remote is on (apps/desktop/src-tauri/launchd). It ships beside sidekick.mjs in the app.
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readCert } from './phone/cert.mjs';
import { PHONE_PORT } from './phone/port.mjs';
import { createStarter } from './phone/starter.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const page = path.join(here, 'phone'), dir = path.join(process.env.JARVIS_DATA_DIR || os.homedir(), 'Jarvis', 'Data', 'phone');
// …/Jarvis.app/Contents/Resources/sidecar/phonestarter.mjs
const app = path.resolve(here, '..', '..', '..');

createStarter({
  port: PHONE_PORT, staticDir: page,
  store: { read: async () => JSON.parse(readFileSync(path.join(dir, 'devices.json'), 'utf8')) },
  tls: () => readCert(dir),
  open: () => new Promise((resolve, reject) => { execFile('/usr/bin/open', ['-a', app], (e) => (e ? reject(e) : resolve(null))); }),
  onAway: () => process.exit(0),
}).start();
