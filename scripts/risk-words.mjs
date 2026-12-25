// Writes the hands helpers' copies of the risky-button words from agent/src/safety/riskwords.mjs.
// Run after changing that list: node scripts/risk-words.mjs   (tests/safety/riskwords.test.mjs checks they match)
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BINS, INSIDE, LOOKALIKES, RUNS, SECRET_FIELDS, SECRET_INSIDE, WHOLE, WORDS } from '../agent/src/safety/riskwords.mjs';

const native = (p) => fileURLToPath(new URL(`../apps/desktop/native/${p}`, import.meta.url));
export const FILES = { swift: native('macos/hands/riskwords.swift'), rust: native('windows/hands/src/riskwords.rs') };

const HEAD = `// Written by scripts/risk-words.mjs from agent/src/safety/riskwords.mjs: change the words there, not here.
// Many of them come from Freefall (https://github.com/walidboulanouar/freefall), MIT License, Copyright (c) 2026
// Freefall contributors. The full licence text is at the top of riskwords.mjs.
`;
const PAIRS = Object.entries(LOOKALIKES);
// A few words to a line, so a change shows up as a small diff.
const rows = (list, quote) => { const out = []; for (let i = 0; i < list.length; i += 8) out.push(`    ${list.slice(i, i + 8).map(quote).join(', ')},`); return out.join('\n'); };
const q = (w) => JSON.stringify(w);

export const swiftFile = () => `${HEAD}
let RISK_WORDS: [String] = [
${rows(WORDS, q)}
]
let RISK_WHOLE: Set<String> = [
${rows(WHOLE, q)}
]
let RISK_INSIDE: [String] = [
${rows(INSIDE, q)}
]
let RISK_BINS: Set<String> = [
${rows(BINS, q)}
]
let RUNS_WHEN_OPENED: Set<String> = [
${rows(RUNS, q)}
]
let SECRET_FIELDS: [String] = [
${rows(SECRET_FIELDS, q)}
]
let SECRET_INSIDE: [String] = [
${rows(SECRET_INSIDE, q)}
]
let LOOKALIKES: [Character: Character] = [
${rows(PAIRS, ([a, b]) => `${q(a)}: ${q(b)}`)}
]
`;
export const rustFile = () => `${HEAD}
#[rustfmt::skip]
pub const WORDS: &[&str] = &[
${rows(WORDS, q)}
];
#[rustfmt::skip]
pub const WHOLE: &[&str] = &[
${rows(WHOLE, q)}
];
#[rustfmt::skip]
pub const INSIDE: &[&str] = &[
${rows(INSIDE, q)}
];
#[rustfmt::skip]
pub const SECRET_FIELDS: &[&str] = &[
${rows(SECRET_FIELDS, q)}
];
#[rustfmt::skip]
pub const SECRET_INSIDE: &[&str] = &[
${rows(SECRET_INSIDE, q)}
];
#[rustfmt::skip]
pub const LOOKALIKES: &[(char, char)] = &[
${rows(PAIRS, ([a, b]) => `('${a}', '${b}')`)}
];
`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  fs.writeFileSync(FILES.swift, swiftFile());
  fs.writeFileSync(FILES.rust, rustFile());
  console.log(`Wrote ${WORDS.length + WHOLE.length + INSIDE.length + SECRET_FIELDS.length + SECRET_INSIDE.length} words to both helpers.`);
}
