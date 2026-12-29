// The phone page with sample data, to look at without Jarvis running: node scripts/phone-preview.mjs
// Only this computer can open it; with --wifi a phone on the same Wi-Fi can too. Nothing in it is real, and it can't
// reach Jarvis. Stop it with Ctrl+C.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pickLanAddress } from '../agent/src/phone/lan.mjs';
import { startPhone } from '../agent/src/phone/server.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const wifi = process.argv.includes('--wifi'), port = Number(process.env.PORT ?? 8455);
const s = await startPhone({
  port, host: wifi ? '0.0.0.0' : '127.0.0.1', tls: null, store: { read: async () => null, write: async () => {} }, hooks: {},
  staticDir: path.join(root, 'apps/phone'), fontsDir: path.join(root, 'apps/desktop/ui/shared/fonts'), sharedDir: path.join(root, 'apps/desktop/ui/overlay'),
});
console.log(`On this computer: http://127.0.0.1:${s.port}/?demo`);
if (wifi) console.log(`On your phone:    http://${pickLanAddress() ?? '(no Wi-Fi address found)'}:${s.port}/?demo`);
