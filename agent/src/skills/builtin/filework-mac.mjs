// @ts-check
// work_on_file: what needs the programs macOS comes with. textutil (documents), sips (pictures), afconvert and avconvert (sound,
// video), tar (7z, rar, xz, bz2) and osascript for PDFKit, Vision, ImageIO and AVFoundation. Nothing to install, no permission
// is asked, nothing leaves the Mac. Each program gets its arguments as a list, never through a shell, and the scripts
// below are fixed: a file's name only ever reaches them as an argument. Results go into the caller's temporary folder.
import fs from 'node:fs/promises';
import path from 'node:path';

/** @typedef {import('../builtin.mjs').SkillEnv} Env
 *  @typedef {{ w: number, h: number, pictures: number }} PictureInfo
 *  @typedef {{ secs: number, video: boolean, sound: boolean, w: number, h: number, locked: boolean }} MediaInfo */

const LONG = 280_000;
/** What to say about a file a program couldn't read. @param {string} [more] */
export const unreadable = (more = '') => new Error(`I couldn't read this file: it's damaged, or not really the kind its name says.${more ? ` ${more}` : ''} Try opening it in its app and saving it again.`);

/** Runs one program. @param {Env} env @param {string} cmd full path @param {string[]} args @param {{ timeout?: number, lang?: boolean }} [o] */
async function tool(env, cmd, args, { timeout = 120_000, lang = false } = {}) {
  if (env.signal?.aborted) throw new Error('Stopped.');
  const r = await env.run(cmd, args, { timeout, maxBuffer: 64 << 20, signal: env.signal, ...(lang ? { env: { ...process.env, LC_ALL: 'en_US.UTF-8' } } : {}) });
  if (env.signal?.aborted) throw new Error('Stopped.');
  if (r.err?.code === 'ENOENT') throw new Error(`This Mac is missing ${path.basename(cmd)}, which I need for that. Updating macOS brings it back.`);
  if (r.err && (r.err.signal || /** @type {any} */ (r.err).killed)) throw new Error('That took too long, so I stopped. Try a shorter or smaller file.');
  return r;
}
const filled = (/** @type {string} */ f) => fs.stat(f).then((s) => s.isFile() && s.size > 0, () => false);

/** Runs one of the scripts below; it answers with JSON. @param {Env} env @param {string} script @param {(string | number)[]} args @param {{ timeout?: number }} [o] @returns {Promise<any>} */
async function script(env, script, args, o) {
  const r = await tool(env, '/usr/bin/osascript', ['-l', 'JavaScript', '-e', script, ...args.map(String)], o);
  let v;
  try { v = JSON.parse(r.stdout); } catch { throw unreadable(); }
  if (v.error === 'locked') throw new Error('This file is locked with a password. Open it, save a copy without the password, and give me that one.');
  if (v.error) throw unreadable();
  return v;
}

const PDF_OPEN = `ObjC.import('Quartz'); var d = $.PDFDocument.alloc.initWithURL($.NSURL.fileURLWithPath(argv[0]));
  if (d.isNil()) return '{"error":"broken"}'; if (d.isLocked) return '{"error":"locked"}'; var n = Number(d.pageCount);`;
const PDF_TEXT = `function run(argv) { ${PDF_OPEN} var out = [], size = 0;
  for (var i = 0; i < n && size < Number(argv[1]); i++) { var t = ObjC.unwrap(d.pageAtIndex(i).string) || ''; size += t.length; out.push(t); }
  return JSON.stringify({ pages: n, text: out }); }`;
const PDF_PAGE = `function run(argv) { ${PDF_OPEN} ObjC.import('AppKit'); var k = Number(argv[2]); if (k > n) return JSON.stringify({ pages: n });
  var p = d.pageAtIndex(k - 1), b = p.boundsForBox(1), f = Math.min(4, Number(argv[3]) / Math.max(b.size.width, b.size.height));
  var w = b.size.width * f, h = b.size.height * f, turned = Math.abs(p.rotation) % 180 === 90;
  var im = p.thumbnailOfSizeForBox($.NSMakeSize(turned ? h : w, turned ? w : h), 1), r = $.NSBitmapImageRep.imageRepWithData(im.TIFFRepresentation);
  return JSON.stringify({ pages: n, ok: r.representationUsingTypeProperties(4, $({})).writeToFileAtomically(argv[1], true) }); }`;
const RTF_TO_PDF = `function run(argv) { ObjC.import('AppKit'); $.NSApplication.sharedApplication;
  var s = $.NSAttributedString.alloc.initWithRTFDocumentAttributes($.NSData.dataWithContentsOfFile(argv[0]), null); if (s.isNil()) return '{"error":"broken"}';
  var info = $.NSPrintInfo.alloc.initWithDictionary($({})), edge = 60; info.leftMargin = info.rightMargin = info.topMargin = info.bottomMargin = edge;
  info.jobDisposition = $.NSPrintSaveJob; info.dictionary.setObjectForKey($.NSURL.fileURLWithPath(argv[1]), $.NSPrintJobSavingURL);
  info.verticallyCentered = false; info.horizontallyCentered = false;
  var w = info.paperSize.width - 2 * edge, v = $.NSTextView.alloc.initWithFrame($.NSMakeRect(0, 0, w, 10));
  v.textContainerInset = $.NSMakeSize(0, 0); v.verticallyResizable = true; v.horizontallyResizable = false; v.maxSize = $.NSMakeSize(w, 1e7);
  v.textStorage.setAttributedString(s); v.layoutManager.ensureLayoutForTextContainer(v.textContainer);
  v.setFrameSize($.NSMakeSize(w, Math.ceil(v.layoutManager.usedRectForTextContainer(v.textContainer).size.height) + 1));
  var op = $.NSPrintOperation.printOperationWithViewPrintInfo(v, info); op.showsPrintPanel = false; op.showsProgressPanel = false;
  return JSON.stringify({ ok: op.runOperation }); }`;
// A drawing (SVG) as a png, its longest side argv[2] points; white behind it unless argv[3] says otherwise.
const SVG_TO_PNG = `function run(argv) { ObjC.import('AppKit'); var im = $.NSImage.alloc.initWithContentsOfFile(argv[0]);
  if (im.isNil() || !(im.size.width > 0) || !(im.size.height > 0)) return '{"error":"broken"}';
  var f = Number(argv[2]) / Math.max(im.size.width, im.size.height), w = Math.max(1, Math.round(im.size.width * f)), h = Math.max(1, Math.round(im.size.height * f));
  var r = $.NSBitmapImageRep.alloc.initWithBitmapDataPlanesPixelsWidePixelsHighBitsPerSampleSamplesPerPixelHasAlphaIsPlanarColorSpaceNameBytesPerRowBitsPerPixel(null, w, h, 8, 4, true, false, $.NSDeviceRGBColorSpace, 0, 0);
  $.NSGraphicsContext.saveGraphicsState; $.NSGraphicsContext.setCurrentContext($.NSGraphicsContext.graphicsContextWithBitmapImageRep(r));
  if (argv[3] !== 'clear') { $.NSColor.whiteColor.setFill; $.NSRectFill($.NSMakeRect(0, 0, w, h)); }
  im.drawInRect($.NSMakeRect(0, 0, w, h)); $.NSGraphicsContext.restoreGraphicsState;
  return JSON.stringify({ ok: r.representationUsingTypeProperties(4, $({})).writeToFileAtomically(argv[1], true) }); }`;
const PICTURE = `function run(argv) { ObjC.import('ImageIO'); var s = $.CGImageSourceCreateWithURL($.NSURL.fileURLWithPath(argv[0]), $()), n = 0;
  try { n = Number($.CGImageSourceGetCount(s)); } catch (e) {} if (!n) return '{"error":"broken"}';
  var p = ObjC.deepUnwrap(ObjC.castRefToObject($.CGImageSourceCopyPropertiesAtIndex(s, 0, $()))) || {}, turned = Number(p.Orientation) >= 5;
  if (!p.PixelWidth) return '{"error":"broken"}';
  return JSON.stringify({ w: turned ? p.PixelHeight : p.PixelWidth, h: turned ? p.PixelWidth : p.PixelHeight, turned: turned, pictures: n }); }`;
const WORDS = `function run(argv) { ObjC.import('Vision'); var h = $.VNImageRequestHandler.alloc.initWithURLOptions($.NSURL.fileURLWithPath(argv[0]), $({}));
  var r = $.VNRecognizeTextRequest.alloc.init; r.recognitionLevel = 0; r.usesLanguageCorrection = true; r.automaticallyDetectsLanguage = true;
  if (!h.performRequestsError($([r]), $())) return '{"error":"broken"}'; var out = [], n = r.results.count;
  for (var i = 0; i < n; i++) out.push(ObjC.unwrap(r.results.objectAtIndex(i).topCandidates(1).objectAtIndex(0).string));
  return JSON.stringify({ lines: out }); }`;
const ASSET = `ObjC.import('AVFoundation'); ObjC.import('CoreMedia'); ObjC.import('AppKit');
  var a = $.NSClassFromString('AVURLAsset').URLAssetWithURLOptions($.NSURL.fileURLWithPath(argv[0]), $());`;
const MEDIA = `function run(argv) { ${ASSET} var v = a.tracksWithMediaType('vide'), s = { width: 0, height: 0 }, turned = false;
  if (v.count > 0) { var t = v.objectAtIndex(0), m = t.preferredTransform; s = t.naturalSize; turned = Math.abs(m.b) === 1; }
  return JSON.stringify({ secs: Number($.CMTimeGetSeconds(a.duration)) || 0, video: v.count > 0, sound: a.tracksWithMediaType('soun').count > 0,
    w: turned ? s.height : s.width, h: turned ? s.width : s.height, locked: !!a.hasProtectedContent }); }`;
const STILL = `function run(argv) { ${ASSET} var g = $.NSClassFromString('AVAssetImageGenerator').assetImageGeneratorWithAsset(a), z = $.CMTimeMakeWithSeconds(0.1, 600);
  g.appliesPreferredTrackTransform = true; g.requestedTimeToleranceBefore = z; g.requestedTimeToleranceAfter = z;
  try { var r = $.NSBitmapImageRep.alloc.initWithCGImage(g.copyCGImageAtTimeActualTimeError($.CMTimeMakeWithSeconds(Number(argv[2]), 600), null, null));
    return JSON.stringify({ ok: r.representationUsingTypeProperties(4, $({})).writeToFileAtomically(argv[1], true) }); } catch (e) { return '{"error":"broken"}'; } }`;

/** The words on each page of a PDF. @param {Env} env @param {string} file @param {number} max stops after this many characters @returns {Promise<{ pages: number, text: string[] }>} */
export const pdfText = (env, file, max) => script(env, PDF_TEXT, [file, max]);
/** One page of a PDF as a PNG. @param {Env} env @param {string} file @param {string} out @param {number} page @param {number} side its longest side in pixels */
export async function pdfPage(env, file, out, page, side) {
  const r = await script(env, PDF_PAGE, [file, out, page, side]);
  if (page > r.pages) throw new Error(`This PDF only has ${r.pages} ${r.pages === 1 ? 'page' : 'pages'}.`);
  if (!(await filled(out))) throw unreadable();
  return r.pages;
}
/** @param {Env} env @param {string} file @returns {Promise<PictureInfo & { turned: boolean }>} sizes as people see it */
export const pictureInfo = (env, file) => script(env, PICTURE, [file]);
/** The words on a picture, a line each. macOS takes up to half a minute the first time it does this. @param {Env} env @param {string} file @returns {Promise<string[]>} */
export const wordsOn = async (env, file) => (await script(env, WORDS, [file], { timeout: 180_000 })).lines;
/** @param {Env} env @param {string} file @returns {Promise<MediaInfo>} */
export async function mediaInfo(env, file) {
  const m = await script(env, MEDIA, [file]);
  if (!m.video && !m.sound) throw unreadable('It may also be a kind macOS can\'t play.');
  if (m.locked) throw new Error('This file is copy-protected (bought or rented), so it can\'t be changed.');
  return m;
}
/** One picture out of a video, as a PNG. @param {Env} env @param {string} file @param {string} out @param {number} secs */
export async function still(env, file, out, secs) { await script(env, STILL, [file, out, secs]); if (!(await filled(out))) throw unreadable(); }

/** The kinds of document textutil reads, by file ending. */
export const TEXT_KINDS = /** @type {Record<string, string>} */ ({ doc: 'doc', docx: 'docx', rtf: 'rtf', odt: 'odt', html: 'html', txt: 'txt' });
/** A document as another kind. The kind is always given: left to guess, a "Word file" that is really a web page would load what it links to.
 *  @param {Env} env @param {string} file @param {string} from @param {string} to @param {string} out */
export async function convertText(env, file, from, to, out) {
  const enc = from === 'txt' || from === 'html' ? ['-inputencoding', 'UTF-8'] : [];
  const r = await tool(env, '/usr/bin/textutil', ['-format', TEXT_KINDS[from], ...enc, '-noload', '-nostore', '-convert', TEXT_KINDS[to], '-output', out, '--', file]);
  if (r.err || /^Error/m.test(r.stderr) || !(await fs.stat(out).then(() => true, () => false))) throw unreadable();
}
/** @param {Env} env @param {string} rtf @param {string} out */
export async function rtfToPdf(env, rtf, out) { await script(env, RTF_TO_PDF, [rtf, out]); if (!(await filled(out))) throw new Error("macOS couldn't make the PDF. Open the document in its app and choose File › Export as PDF."); }
/** A drawing as a png. @param {Env} env @param {string} svg @param {string} out @param {number} side its longest, in points @param {boolean} [clear] nothing behind it */
export async function svgToPng(env, svg, out, side, clear = false) {
  try { await script(env, SVG_TO_PNG, [svg, out, side, clear ? 'clear' : 'white']); } catch (e) { if (env.signal?.aborted) throw e; }
  if (!(await filled(out))) throw new Error("The SVG couldn't be drawn: it isn't well formed. Check that every tag is closed and every & is written &amp;, then try again.");
}

/** What sips writes, by file ending. */
export const PICTURE_KINDS = /** @type {Record<string, string>} */ ({ jpg: 'jpeg', png: 'png', heic: 'heic', tiff: 'tiff', gif: 'gif', bmp: 'bmp', pdf: 'pdf', jp2: 'jp2', avif: 'avif' });
/** A picture as another kind, size or quality. @param {Env} env @param {string} file @param {string} out @param {{ to: string, w?: number, h?: number, quality?: number }} o w and h as they are stored */
export async function convertPicture(env, file, out, { to, w, h, quality }) {
  await tool(env, '/usr/bin/sips', ['-s', 'format', PICTURE_KINDS[to], ...(quality ? ['-s', 'formatOptions', String(quality)] : []), ...(w && h ? ['-z', String(h), String(w)] : []), file, '--out', out]);
  if (!(await filled(out))) throw unreadable(); // sips says it went well either way
}

/** What afconvert writes, by file ending: the file's kind and how the sound is stored. */
export const SOUND_KINDS = /** @type {Record<string, [string, string]>} */ ({ m4a: ['m4af', 'aac'], wav: ['WAVE', 'LEI16'], aiff: ['AIFF', 'BEI16'], flac: ['flac', 'flac'], caf: ['caff', 'alac'] });
/** The sound of a file as another kind, or a piece of it. @param {Env} env @param {string} file @param {string} out @param {string} to @param {string} work @param {{ start: number, secs: number } | null} cut */
export async function convertSound(env, file, out, to, work, cut) {
  let from = file;
  if (cut) {
    const whole = path.join(work, 'whole.wav'), part = path.join(work, 'part.wav');
    await afconvert(env, file, whole, 'wav');
    await avconvert(env, whole, part, 'PresetPassthrough', cut);
    from = part;
  }
  await afconvert(env, from, out, to);
}
/** @param {Env} env @param {string} file @param {string} out @param {string} to */
async function afconvert(env, file, out, to) {
  const [kind, data] = SOUND_KINDS[to], r = await tool(env, '/usr/bin/afconvert', ['-f', kind, '-d', data, file, out], { timeout: LONG });
  if (r.err || !(await filled(out))) throw unreadable('It may also be a kind macOS can\'t play.');
}
/** The sound of a file as speech recognition wants it: one channel, 16 kHz. @param {Env} env @param {string} file @param {string} out */
export async function speechWav(env, file, out) {
  const r = await tool(env, '/usr/bin/afconvert', ['-f', 'WAVE', '-d', 'LEI16@16000', '-c', '1', file, out], { timeout: LONG });
  if (r.err || !(await filled(out))) throw unreadable('It may also be a kind macOS can\'t play.');
}
/** @param {Env} env @param {string} file @param {string} out @param {string} preset @param {{ start: number, secs: number } | null} [cut] */
export async function avconvert(env, file, out, preset, cut) {
  const r = await tool(env, '/usr/bin/avconvert', ['--source', file, '--preset', preset, '--output', out, ...(cut ? ['--start', String(cut.start), '--duration', String(cut.secs)] : [])], { timeout: LONG });
  if (r.err || !(await filled(out))) throw unreadable('It may also be a kind macOS can\'t convert.');
}

/** What tar says is in a 7z, rar, xz or bz2 archive. Owners are shown as numbers, so a made-up owner's name can't pass for a size.
 *  @param {Env} env @param {string} file @returns {Promise<{ type: string, size: number, name: string }[]>} */
export async function tarList(env, file) {
  const r = await tool(env, '/usr/bin/tar', ['--numeric-owner', '-tvf', file], { lang: true });
  if (r.err) throw new Error("I couldn't open this archive: it's damaged, locked with a password, or a kind I can't read. Try opening it in the Finder.");
  return r.stdout.split('\n').filter(Boolean).map((l) => {
    const m = /^(\S)\S*\s+\d+\s+\d+\s+\d+\s+(\d+)\s+\S+\s+\d+\s+[\d:]+\s(.*)$/.exec(l);
    if (!m) throw new Error("I couldn't make sense of what's in this archive, so I didn't touch it. Try opening it in the Finder.");
    return { type: m[1], size: Number(m[2]), name: m[3] };
  });
}
/** Unpacks one into an empty folder of ours. Never as the owner or with the rights it asks for; tar itself refuses .. and full paths. @param {Env} env @param {string} file @param {string} dir */
export async function tarOut(env, file, dir) {
  const r = await tool(env, '/usr/bin/tar', ['-x', '-k', '--no-same-owner', '--no-same-permissions', '-f', file, '-C', dir], { timeout: LONG, lang: true });
  if (r.err) throw new Error("I couldn't unpack this archive: it's damaged, locked with a password, or something in it isn't safe. Try opening it in the Finder, if you trust it.");
}
/** What came from the internet stays marked so, or macOS wouldn't warn about it any more. @param {Env} env @param {string} from @param {string} dir */
export async function keepMark(env, from, dir) {
  const mark = (await tool(env, '/usr/bin/xattr', ['-p', 'com.apple.quarantine', from])).stdout.trim();
  if (mark && (await tool(env, '/usr/bin/xattr', ['-r', '-w', 'com.apple.quarantine', mark, dir])).err) throw new Error("I couldn't mark the unpacked files as downloaded, so I took them away again. Open the archive in the Finder instead.");
}
