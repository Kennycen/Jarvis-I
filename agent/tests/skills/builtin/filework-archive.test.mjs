// work_on_file, archives and Office files: reading them with Node alone, and unpacking what strangers made without ever
// leaving the new folder. Run: npm test -- builtin/filework
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { openArchive, safeName, unpack } from '../../../src/skills/builtin/filework-archive.mjs';
import { docxText, openOffice, pptxText, sheetRows, xmlText, xmlTokens } from '../../../src/skills/builtin/filework-office.mjs';

const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'jarvis-fw-'));
const put = async (name, data) => { const f = path.join(tmp, name); await fs.writeFile(f, data); return f; };

/** A zip made by hand, so it can lie. entries: [name, text, { mode, store, size, flags }] */
function makeZip(entries) {
  const parts = [], dir = [];
  let at = 0;
  for (const [name, text, o = {}] of entries) {
    const raw = Buffer.from(text), data = o.store ? raw : zlib.deflateRawSync(raw), n = Buffer.from(name), h = Buffer.alloc(30), c = Buffer.alloc(46);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(o.flags ?? 0, 6); h.writeUInt16LE(o.store ? 0 : 8, 8); h.writeUInt32LE(zlib.crc32(raw), 14); h.writeUInt32LE(data.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(n.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(0x0314, 4); h.copy(c, 6, 4, 30); c.writeUInt32LE(o.crc ?? zlib.crc32(raw), 16); c.writeUInt32LE(o.size ?? raw.length, 24); c.writeUInt16LE(0, 30); c.writeUInt32LE(((o.mode ?? 0o100644) << 16) >>> 0, 38); c.writeUInt32LE(at, 42);
    parts.push(h, n, data); dir.push(c, n); at += 30 + n.length + data.length;
  }
  const d = Buffer.concat(dir), e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(entries.length, 8); e.writeUInt16LE(entries.length, 10); e.writeUInt32LE(d.length, 12); e.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, d, e]);
}
/** A tar made by hand. entries: [name, text, { type, link }] */
function makeTar(entries) {
  const out = [];
  for (const [name, text = '', { type = '0', link = '', prefix = '' } = {}] of entries) {
    const h = Buffer.alloc(512), body = Buffer.from(text);
    h.write(name, 0, 100); h.write('0000644\0', 100); h.write(`${body.length.toString(8).padStart(11, '0')}\0`, 124); h.write('        ', 148); h.write(type, 156); h.write(link, 157, 100); h.write('ustar\0', 257); h.write('00', 263); h.write(prefix, 345, 155);
    h.write(`${h.reduce((a, b) => a + b, 0).toString(8).padStart(6, '0')}\0 `, 148);
    out.push(h, body, Buffer.alloc((512 - (body.length % 512)) % 512));
  }
  return Buffer.concat([...out, Buffer.alloc(1024)]);
}

// Names out of an archive.
assert.equal(safeName('a/b.txt'), 'a/b.txt'); assert.equal(safeName('./a//b '), 'a/b'); assert.equal(safeName('a\\b'), 'a/b'); assert.equal(safeName('a\nb'), 'a_b');
for (const s of ['../x', 'a/../../x', '/etc/x', 'C:\\x', 'c:x', '..', 'a\\..\\..\\x', `${'d/'.repeat(60)}x`, 'n'.repeat(300)]) assert.equal(safeName(s), null, s);

const allowAll = async (p) => p;
const list = async (f) => { const a = await openArchive(f, tmp); return a; };
// A good zip: listed, unpacked, what the Mac adds left out, nothing runnable.
{
  const f = await put('good.zip', makeZip([['docs/', '', { mode: 0o040755, store: true }], ['docs/a.txt', 'hello'], ['run.command', 'echo hi', { mode: 0o100755 }], ['é.txt', 'accent', { store: true }], ['__MACOSX/._a', 'x'], ['.DS_Store', 'x']]));
  const a = await list(f);
  assert.deepEqual(a.entries.filter((e) => !e.dir).map((e) => [e.name, e.size]), [['docs/a.txt', 5], ['run.command', 7], ['é.txt', 6]]);
  const to = path.join(tmp, 'good');
  const r = await unpack(a, to, { mayWrite: allowAll });
  assert.equal(r.files, 3); assert.equal(await fs.readFile(path.join(to, 'docs/a.txt'), 'utf8'), 'hello'); assert.equal(await fs.readFile(path.join(to, 'é.txt'), 'utf8'), 'accent');
  if (process.platform !== 'win32') assert.equal((await fs.stat(path.join(to, 'run.command'))).mode & 0o111, 0);
  await assert.rejects(unpack(a, to, { mayWrite: allowAll }), /EEXIST|already/, 'never into a folder that is there');
}
// Names that leave the folder: nothing is unpacked at all.
for (const [i, name] of ['../evil.txt', '/tmp/evil.txt', 'a/../../evil.txt', '..\\evil.txt'].entries()) {
  await assert.rejects(list(await put(`bad${i}.zip`, makeZip([['ok.txt', 'x'], [name, 'x']]))), /outside its own folder/, name);
  await assert.rejects(list(await put(`bad${i}.tar`, makeTar([['ok.txt', 'x'], [name, 'x']]))), /outside its own folder/, name);
}
// Links are left out, and nothing is written through one.
{
  const z = await list(await put('link.zip', makeZip([['l', tmp, { mode: 0o120777, store: true }], ['l/x.txt', 'x'], ['b.txt', 'b']])));
  assert.equal(z.links, 1);
  const to = path.join(tmp, 'linked'); await unpack(z, to, { mayWrite: allowAll });
  assert.ok((await fs.lstat(path.join(to, 'l'))).isDirectory(), 'a plain folder, not the link'); await assert.rejects(fs.stat(path.join(tmp, 'x.txt')));
  const t = await list(await put('link.tar', makeTar([['s', '', { type: '2', link: '/etc' }], ['h', '', { type: '1', link: '/etc/hosts' }], ['s/x', 'in'], ['fifo', '', { type: '6' }]])));
  assert.equal(t.links, 2); assert.equal(t.entries.length, 1);
}
// Too many, too big, or bigger than it says: stopped, and nothing left behind.
await assert.rejects(openArchive(await put('many.zip', makeZip(Array.from({ length: 30 }, (_, i) => [`${i}`, 'x']))), tmp, { maxFiles: 20 }), /more than 20 files/);
await assert.rejects(openArchive(await put('big.zip', makeZip([['a', 'x'.repeat(5000)]])), tmp, { maxBytes: 1000 }), /too big/);
{
  const a = await openArchive(await put('liar.zip', makeZip([['a', 'x'.repeat(500_000), { size: 10 }]])), tmp, { maxBytes: 1000 });
  const to = path.join(tmp, 'liar'); await assert.rejects(unpack(a, to, { mayWrite: allowAll }), /damaged|bigger/); await assert.rejects(fs.stat(to), 'cleaned up');
  const b = await openArchive(await put('crc.zip', makeZip([['a', 'abc', { crc: 1 }]])), tmp); await assert.rejects(unpack(b, path.join(tmp, 'crc'), { mayWrite: allowAll }), /damaged/);
  await assert.rejects(openArchive(await put('bomb.tgz', zlib.gzipSync(Buffer.alloc(3_000_000))), tmp, { maxBytes: 100_000 }), /too big/);
}
// The same name twice (also in other letters): the first one stays. Protected names are left out and named.
{
  const a = await list(await put('twice.zip', makeZip([['a.txt', 'one'], ['A.txt', 'two'], ['a.txt/b', 'three'], ['.env', 'KEY=1']])));
  const to = path.join(tmp, 'twice');
  const r = await unpack(a, to, { mayWrite: async (p) => { if (p.endsWith('.env')) throw new Error('protected'); return p; } });
  assert.equal(await fs.readFile(path.join(to, 'a.txt'), 'utf8'), 'one'); assert.deepEqual(r.skipped, ['A.txt', 'a.txt/b', '.env']); assert.equal(r.files, 1);
}
await assert.rejects(unpack(await list(await put('no.zip', makeZip([['a', 'x']]))), path.join(tmp, 'no'), { mayWrite: async () => { throw new Error('File edits are off.'); } }), /edits are off/);
await assert.rejects(fs.stat(path.join(tmp, 'no')));
await assert.rejects(list(await put('locked.zip', makeZip([['a', 'x', { flags: 1 }]]))).then((a) => unpack(a, path.join(tmp, 'locked'), { mayWrite: allowAll })), /password/);
await assert.rejects(list(await put('junk.zip', 'this is not a zip')), /isn't a zip|damaged/);
await assert.rejects(list(await put('junk.tar', Buffer.alloc(2048, 7))), /damaged|isn't/);
// tar: gzip, long names (GNU and pax), a file that is only gzipped.
{
  const long = `${'folder-with-a-name/'.repeat(8)}file.txt`;
  const pax = ((s) => { let n = s.length + 3; while (`${n} ${s}\n`.length !== n) n++; return `${n} ${s}\n`; })(`path=${long}`);
  const a = await list(await put('t.tar.gz', zlib.gzipSync(makeTar([['././@LongLink', `${long}\0`, { type: 'L' }], ['short', 'gnu'], ['p', pax, { type: 'x' }], ['short2', 'pax!', {}], ['f.txt', 'pre', { prefix: 'dir' }]]))));
  assert.deepEqual(a.entries.map((e) => [e.name, e.size]), [[long, 3], [long, 4], ['dir/f.txt', 3]]);
  const g = await list(await put('note.txt.gz', zlib.gzipSync('just text'))); assert.deepEqual(g.entries.map((e) => [e.name, e.size]), [['note.txt', 9]]);
}

// XML from a stranger: no entities of its own, no guessing.
assert.equal(xmlText('a &amp; b &#65;&#x42; &lt;x&gt; &foo;'), 'a & b AB <x> &foo;');
assert.throws(() => [...xmlTokens('<!DOCTYPE x [<!ENTITY a "aaaa">]><x>&a;</x>')], /isn't safe/);
assert.deepEqual([...xmlTokens('<?xml version="1.0"?><w:a b="1 > 0"><!-- <c> --><![CDATA[<z>]]>t</w:a><d/>')].map((t) => t.name ?? t.text), ['a', '<z>', 't', 'a', 'd']);
assert.equal([...xmlTokens(`<a ${'x'.repeat(200_000)}`)].length, 0, 'broken XML ends, quickly');

const W = 'xmlns:w="w" xmlns:mc="mc"';
{
  const doc = `<w:document ${W}><w:body><w:p><w:pPr><w:pStyle w:val="Heading1"/><w:tabs><w:tab w:val="left"/></w:tabs></w:pPr><w:r><w:t>Title</w:t></w:r></w:p><w:p><w:r><w:t xml:space="preserve">One </w:t></w:r><w:r><w:tab/><w:t>two &amp; three</w:t><w:br/><w:t>four</w:t></w:r><w:del><w:r><w:delText>gone</w:delText></w:r></w:del></w:p>`
    + '<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/></w:numPr></w:pPr><w:r><w:t>item</w:t></w:r></w:p><w:tbl><w:tr><w:tc><w:p><w:r><w:t>a</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>b</w:t></w:r></w:p></w:tc></w:tr></w:tbl>'
    + '<mc:AlternateContent><mc:Choice><w:p><w:r><w:t>box</w:t></w:r></w:p></mc:Choice><mc:Fallback><w:p><w:r><w:t>box</w:t></w:r></w:p></mc:Fallback></mc:AlternateContent></w:body></w:document>';
  const o = await openOffice(await put('a.docx', makeZip([['word/document.xml', doc]])));
  { // A million spaces take no time: this runs in the one thread everything else runs in.
    const long = await openOffice(await put('spaces.docx', makeZip([['word/document.xml', `<w:document><w:body><w:p><w:r><w:t>a${' '.repeat(1_000_000)}b</w:t></w:r></w:p></w:body></w:document>`]]))), t0 = Date.now();
    assert.equal((await docxText(long)).length, 1_000_002); assert.ok(Date.now() - t0 < 2000);
  }
  assert.equal(o.kind, 'docx'); assert.equal(await docxText(o), '# Title\nOne \ttwo & three\nfour\n- item\na | b\nbox');
}
const REL = (rows) => `<Relationships>${rows.map(([id, type, target]) => `<Relationship Id="${id}" Type="http://x/${type}" Target="${target}"/>`).join('')}</Relationships>`;
{
  const slide = (t) => `<p:sld><a:p><a:r><a:t>${t}</a:t></a:r></a:p><a:p><a:r><a:t>more</a:t></a:r></a:p></p:sld>`;
  const o = await openOffice(await put('a.pptx', makeZip([['ppt/presentation.xml', '<p:presentation><p:sldIdLst><p:sldId id="256" r:id="rId2"/><p:sldId id="257" r:id="rId1"/></p:sldIdLst></p:presentation>'],
    ['ppt/_rels/presentation.xml.rels', REL([['rId1', 'slide', 'slides/slide1.xml'], ['rId2', 'slide', '/ppt/slides/slide2.xml']])], ['ppt/slides/slide1.xml', slide('Last')], ['ppt/slides/slide2.xml', slide('First')],
    ['ppt/slides/_rels/slide2.xml.rels', REL([['rId1', 'notesSlide', '../notesSlides/notesSlide1.xml']])], ['ppt/notesSlides/notesSlide1.xml', '<p:notes><a:p><a:r><a:t>say hi</a:t></a:r><a:fld type="slidenum"><a:t>1</a:t></a:fld></a:p></p:notes>']])));
  assert.equal(o.kind, 'pptx'); const p = await pptxText(o); assert.equal(p.slides, 2); assert.equal(p.text, '[Slide 1]\nFirst\nmore\nNotes: say hi\n\n[Slide 2]\nLast\nmore');
}
{
  const book = '<workbook><sheets><sheet name="Money &amp; more" sheetId="1" r:id="rId1"/><sheet name="Old" sheetId="2" state="hidden" r:id="rId2"/></sheets></workbook>';
  const sheet = '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="D1" t="inlineStr"><is><t>extra</t></is></c></row>'
    + '<row r="3"><c r="A3" s="1"><v>46053</v></c><c r="B3"><f>SUM(A1)</f><v>1.1000000000000001</v></c><c r="C3" t="b"><v>1</v></c><c r="D3" s="2"><v>1.5</v></c></row><row r="4"><c r="A4" s="3"><v>46053.75</v></c><c r="B4" t="e"><v>#DIV/0!</v></c></row></sheetData></worksheet>';
  const z = [['xl/workbook.xml', book], ['xl/_rels/workbook.xml.rels', REL([['rId1', 'worksheet', 'worksheets/sheet1.xml'], ['rId2', 'worksheet', 'worksheets/sheet2.xml'], ['rId3', 'sharedStrings', 'sharedStrings.xml'], ['rId4', 'styles', 'styles.xml']])],
    ['xl/sharedStrings.xml', '<sst><si><t>Day</t></si><si><r><t>Am</t></r><r><t>ount</t></r><rPh><t>x</t></rPh></si></sst>'], ['xl/worksheets/sheet1.xml', sheet], ['xl/worksheets/sheet2.xml', '<worksheet><sheetData/></worksheet>'],
    ['xl/styles.xml', '<styleSheet><numFmts><numFmt numFmtId="170" formatCode="[h]:mm"/><numFmt numFmtId="171" formatCode="yyyy\\-mm\\-dd hh:mm"/></numFmts><cellStyleXfs><xf numFmtId="14"/></cellStyleXfs><cellXfs><xf numFmtId="0"/><xf numFmtId="14"/><xf numFmtId="170"/><xf numFmtId="171"/></cellXfs></styleSheet>']];
  const o = await openOffice(await put('a.xlsx', makeZip(z)));
  assert.deepEqual(o.sheets, ['Money & more', 'Old']);
  assert.deepEqual(await sheetRows(o, ''), [['Day', 'Amount', '', 'extra'], ['2026-01-31', '1.1', 'TRUE', '36:00:00'], ['2026-01-31 18:00', '#DIV/0!']]);
  assert.deepEqual(await sheetRows(o, 'old'), []); assert.deepEqual(await sheetRows(o, '2'), []);
  await assert.rejects(sheetRows(o, 'Nope'), /no sheet "Nope".*Money & more, Old/s);
  z[3] = ['xl/worksheets/sheet1.xml', '<worksheet><sheetData><row><c r="ZZZZZZ1"><v>1</v></c><c r="B1"><v>2</v></c></row></sheetData></worksheet>'];
  assert.deepEqual((await sheetRows(await openOffice(await put('b.xlsx', makeZip(z))), ''))[0], ['', '2'], 'a column far out of range is left out');
}
await assert.rejects(openOffice(await put('bomb.docx', makeZip([['word/document.xml', ' '.repeat(3_000_000)]])), { maxPart: 1_000_000 }).then(docxText), /too big/);
await assert.rejects(openOffice(await put('x.docx', makeZip([['readme.txt', 'x']]))), /isn't a Word, PowerPoint or Excel file/);
await assert.rejects(openOffice(await put('ole.docx', Buffer.from('d0cf11e0a1b11ae1', 'hex'))), /password|older/);
await fs.rm(tmp, { recursive: true, force: true });
console.log('filework archive ok');
