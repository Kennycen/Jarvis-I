// The browser pages GG Coder's libraries show after a sign-in name GG Coder; in the shipped app they say Jarvis. So does
// the name OpenAI is given in "Sign in with ChatGPT": its terms ask every app to use its own.
// bundle.sh runs this over the bundles after esbuild: `node rebrand.mjs <file>…`. Each page's words must be found in
// one of the files, or the build fails (a library update changed them; update the pair here).
// Only what a person can meet, also through the AI repeating it: the rest of the library's wording stays.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

export const REBRAND = [
  // ChatGPT sign-in callback (@kenkaiiii/gg-core).
  ["<h1>You're signed in to GG Coder.</h1>", "<h1>You're signed in to Jarvis.</h1>"],
  // The name in the sign-in itself, which OpenAI shows and keeps with the registration, and the message when it's refused.
  ['AGENT_NAME = "GG Coder"', 'AGENT_NAME = "Jarvis"'],
  ["plan use isn't enabled for GG Coder.", "plan use isn't enabled for Jarvis."],
  ["ChatGPT didn't finish registering GG Coder.", "ChatGPT didn't finish registering Jarvis."],
  // And what every request to OpenAI on that plan says it comes from.
  ['Authorization: `Bearer ${options.apiKey}`,\n    "User-Agent": GG_CODER_USER_AGENT', 'Authorization: `Bearer ${options.apiKey}`,\n    "User-Agent": "Jarvis"'],
  // A connection's (MCP server's) OAuth callback (@kenkaiiii/ggcoder/mcp).
  ['<p>You can close this tab and return to GG Coder.</p>', '<p>You can close this tab and return to Jarvis.</p>'],
  // And the name that service shows when it asks whether to let the app in.
  ['client_name: "GG Coder"', 'client_name: "Jarvis"'],
  // Hints with an error, and what the AI is told, which it can pass on.
  ['Check or raise what GG Coder may use at', 'Check or raise what Jarvis may use at'],
  ['and allow GG Coder through firewall', 'and allow Jarvis through firewall'],
  ["GG Coder blocked this for the user's safety.", "Jarvis blocked this for the user's safety."],
  ["GG Coder's tools for working in the user's project.", "Jarvis's tools for working on the user's computer."],
  ['which GG Coder downloads once', 'which Jarvis downloads once'],
  ['Manage what GG Coder may use at', 'Manage what Jarvis may use at'],
];

/** Rebrands the pages in these files in place; throws naming any page found in none of them. */
export function rebrandFiles(files) {
  const texts = files.map((f) => fs.readFileSync(f, 'utf8'));
  const missing = REBRAND.filter(([from]) => !texts.some((t) => t.includes(from))).map(([from]) => from);
  if (missing.length) throw new Error(`rebrand: not found in ${files.join(', ')}: ${missing.join(' | ')}`);
  files.forEach((f, i) => {
    const out = REBRAND.reduce((t, [from, to]) => t.split(from).join(to), texts[i]);
    if (out !== texts[i]) fs.writeFileSync(f, out);
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === fs.realpathSync(process.argv[1])) {
  try { rebrandFiles(process.argv.slice(2)); } catch (e) { console.error(e.message); process.exit(1); }
}
