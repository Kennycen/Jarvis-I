// make_file: a PDF from text, a picture drawn as SVG, or one an AI service makes; each kept in Jarvis's own folder and shown on a
// card. On a Mac its own programs really run. Run: npm test -- makefile
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { checkSvg, skill } from '../../../src/skills/builtin/makefile.mjs';
import { createMadeFiles } from '../../../src/screen/madefiles.mjs';

// ---- the drawing: only shapes and words, nothing that runs or loads something
const svg = (inner, attrs = 'viewBox="0 0 100 50"') => `<svg xmlns="http://www.w3.org/2000/svg" ${attrs}>${inner}</svg>`;
assert.match(checkSvg(svg('<rect width="100" height="50" fill="url(#g)"/><use href="#a"/>')), /^<svg[^>]*font-family/, 'words get a plain modern font');
assert.match(checkSvg('```svg\n<svg viewBox="0 0 9 9"><rect/></svg>\n```'), /^<svg xmlns=/);
for (const [what, bad] of Object.entries({
  script: svg('<script>1</script>'), 'a prefixed script': svg('<svg:script>1</svg:script>'), html: svg('<foreignObject/>'), picture: svg('<image href="file:///etc/passwd"/>'), 'a handler': svg('<rect onload="x()"/>'),
  'a link out': svg('<use href="https://x.org/a.svg#b"/>'), 'a xlink out': svg('<use xlink:href = \'file:///a\'/>'), 'a loaded fill': svg('<rect fill="url(https://x.org/a)"/>'), 'an import': svg('<style>@import "x"</style>'),
  entity: `<!DOCTYPE svg [<!ENTITY a "b">]>${svg('')}`, 'a style sheet': `<?xml-stylesheet href="x"?>${svg('')}`, 'an escaped url': svg('<style>rect{fill:u\\72l(https://x)}</style>'), 'a hidden href': svg('<use href="&#104;ttps://x"/>'),
})) assert.throws(() => checkSvg(bad), /can't be in|only/, what);
assert.throws(() => checkSvg('a circle'), /starts with <svg/); assert.throws(() => checkSvg(svg('<rect/>', '')), /viewBox/);

const root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'jarvis-mk-'))), dir = path.join(root, 'Files');
const run = (cmd, args, opts = {}) => new Promise((ok) => { execFile(cmd, args, { maxBuffer: 64 << 20, ...opts }, (err, stdout, stderr) => ok({ err, stdout: String(stdout), stderr: String(stderr) })); });
const shown = [], asked = [];
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const paint = { who: async () => ({ name: 'OpenAI', cost: 'about 4 cents' }), make: async (o) => { asked.push(o); return { data: PNG, ext: 'png' }; } };
const env = { run, home: root, platform: process.platform, userName: 'Sam', now: () => Date.UTC(2026, 11, 29, 15), made: createMadeFiles({ dir, downloads: root }), paint, confirm: async (q) => { asked.push(q); return true; }, show: async (m) => { shown.push(m); return true; } };
const go = (args, e = {}) => skill.execute(skill.parameters.parse(args), { ...env, ...e }), text = (r) => (typeof r === 'string' ? r : r.content[0].text);

assert.deepEqual(['pdf', 'drawing', 'ai_picture', 'earlier'].map((kind) => skill.risk({ kind })), ['change', 'change', 'change', 'read']); assert.equal(skill.reachesApps, false); assert.ok(skill.description.length < 1500);
assert.match(skill.dryRun({ kind: 'pdf', title: 'News' }), /made .*News/); assert.equal(skill.activity({ kind: 'pdf', title: 'News' }).length, 2);

// An AI picture costs money: asked every time, with the service and the price. A no makes nothing.
const pic = await go({ kind: 'ai_picture', title: 'Red fox', describe: 'a red fox', shape: 'wide' }, { platform: 'win32' });
assert.match(asked[0], /OpenAI.*about 4 cents/); assert.deepEqual([asked[1].describe, asked[1].shape], ['a red fox', 'wide']);
assert.match(text(pic), /Red fox\.png/); assert.equal(shown.at(-1).kind, 'file'); assert.equal(shown.at(-1).name, 'Red fox.png'); assert.match(shown.at(-1).src, /^data:image\//);
assert.ok(!JSON.stringify(shown).includes(root), 'the screen never gets a path');
const before = asked.length;
await assert.rejects(go({ kind: 'ai_picture', title: 'x', describe: 'y' }, { confirm: async () => false }), /said no/); assert.equal(asked.length, before, 'nothing was sent');
await assert.rejects(go({ kind: 'ai_picture', title: 'x', describe: 'y' }, { paint: { ...paint, who: async () => null } }), /key/);
await assert.rejects(go({ kind: 'ai_picture', title: 'x' }), /describe/);
await assert.rejects(go({ kind: 'pdf', title: 'x' }), /text/); await assert.rejects(go({ kind: 'drawing', title: 'x' }), /svg/);
await assert.rejects(go({ kind: 'pdf', title: 'x', text: 'y' }, { platform: 'linux' }), /only on a Mac/);
await assert.rejects(go({ kind: 'pdf', title: 'x', text: 'y' }, { made: undefined }), /can't/);
// Nobody at the screen (a request from the phone): where it is, in words.
assert.match(text(await go({ kind: 'ai_picture', title: 'Fox', describe: 'f' }, { platform: 'win32', show: undefined })), /folder/);

// Earlier files: the list, and one of them back on a card.
assert.match(text(await go({ kind: 'earlier' }, { platform: 'win32' })), /Red fox\.png/);
await go({ kind: 'earlier', title: 'red fox' }, { platform: 'win32' }); assert.equal(shown.at(-1).name, 'Red fox.png');
assert.match(text(await go({ kind: 'earlier', title: 'holiday' }, { platform: 'win32' })), /no file/i);

if (process.platform === 'darwin') {
  const md = `## What happened\nThe **shipyard** was hit.\n\n- one\n- two\n\n${'A longer paragraph that fills the page. '.repeat(260)}`;
  const [pdf, draw, broken] = await Promise.allSettled([go({ kind: 'pdf', title: 'Cuba: today', text: md }), go({ kind: 'drawing', title: 'Poster', svg: svg('<rect width="100" height="50" fill="#0a0"/><text x="10" y="20">Hi</text>') }), go({ kind: 'drawing', title: 'Broken', svg: svg('<rect') })]);
  assert.equal(pdf.status, 'fulfilled', String(pdf.reason)); assert.equal(draw.status, 'fulfilled', String(draw.reason)); assert.equal(broken.status, 'rejected');
  assert.equal((await fs.readFile(path.join(dir, 'Cuba today.pdf'))).toString('latin1', 0, 5), '%PDF-');
  assert.match(text(pdf.value), /Cuba today\.pdf.*\d pages/s);
  const png = await fs.readFile(path.join(dir, 'Poster.png')); assert.equal(png.readUInt32BE(16), 2000); assert.equal(png.readUInt32BE(20), 1000);
  assert.equal(draw.value.content[1].type, 'image', 'the model sees what it drew');
  const cards = shown.filter((m) => m.kind === 'file'), card = cards.find((m) => m.name === 'Cuba today.pdf');
  assert.match(card.about, /PDF, \d pages/); assert.match(card.src, /^data:image\/jpeg/);
  assert.deepEqual((await fs.readdir(dir)).sort(), ['Cuba today.pdf', 'Fox.png', 'Poster.png', 'Red fox.png'], 'nothing half made is left');
}
await fs.rm(root, { recursive: true });
console.log('make file ok');
