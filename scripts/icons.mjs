#!/usr/bin/env node
// Draws every Jarvis icon and writes the files for macOS, Windows, Linux, the menu bar and the phone page.
// Run it after changing the drawing: node scripts/icons.mjs
//
// The mark is an arc reactor with a voice wave as its heart: Iron Man outside, an assistant you talk to inside.
// The drawing is SVG made here; `cargo tauri icon` turns it into pictures and Apple's `iconutil` packs the Mac file, so
// it needs a Mac but nothing extra has to be installed.
// At 48 px and below a simpler drawing is used (fewer, thicker parts), because the full one turns to mush there.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const ICONS = join(ROOT, 'apps/desktop/src-tauri/icons');
const PHONE = join(ROOT, 'apps/phone');

// ---------- shapes (angles in degrees, 0 at the top, clockwise) ----------

/** Shape helpers round the middle `c` of a square canvas. */
function shapes(c) {
  const at = (r, deg) => `${(c + r * Math.sin(deg * Math.PI / 180)).toFixed(2)} ${(c - r * Math.cos(deg * Math.PI / 180)).toFixed(2)}`;
  const wedge = (r0, r1, a, b) => `M${at(r1, a)}A${r1} ${r1} 0 0 1 ${at(r1, b)}L${at(r0, b)}A${r0} ${r0} 0 0 0 ${at(r0, a)}Z`;
  return {
    /** `n` blocks between two radii, `gap` degrees apart, the first one centred at the top. */
    blocks: (r0, r1, n, gap, attrs) => Array.from({ length: n }, (_, i) =>
      `<path d="${wedge(r0, r1, (i - 0.5) * 360 / n + gap / 2, (i + 0.5) * 360 / n - gap / 2)}" ${attrs}/>`).join(''),
    /** `n` short lines pointing at the middle, turned by `turn` degrees. */
    ticks: (r0, r1, n, turn, attrs) => Array.from({ length: n }, (_, i) =>
      `<path d="M${at(r0, turn + i * 360 / n)}L${at(r1, turn + i * 360 / n)}" ${attrs}/>`).join(''),
    ring: (r, width, stroke, more = '') => `<circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="${stroke}" stroke-width="${width}" ${more}/>`,
    disc: (r, fill, more = '') => `<circle cx="${c}" cy="${c}" r="${r}" fill="${fill}" ${more}/>`,
    /** The voice wave: upright bars with round ends. */
    wave: (heights, width, gap, attrs) => heights.map((h, i) =>
      `<rect x="${c - (heights.length * (width + gap) - gap) / 2 + i * (width + gap)}" y="${c - h / 2}" width="${width}" height="${h}" rx="${width / 2}" ${attrs}/>`).join(''),
  };
}

// ---------- the app icon, on a 1024 canvas ----------

const { blocks, ticks, ring, disc, wave } = shapes(512);
const middle = 'gradientUnits="userSpaceOnUse" cx="512" cy="512"';
const down = (y0, y1) => `gradientUnits="userSpaceOnUse" x1="0" y1="${y0}" x2="0" y2="${y1}"`;

const DEFS = `<defs>
  <radialGradient id="night" ${middle} r="640"><stop offset="0" stop-color="#0e4668"/><stop offset=".5" stop-color="#061c2e"/><stop offset="1" stop-color="#01060c"/></radialGradient>
  <linearGradient id="edge" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9fe3ff" stop-opacity=".8"/><stop offset=".35" stop-color="#2a7fa8" stop-opacity=".35"/><stop offset="1" stop-color="#1f5f82" stop-opacity=".45"/></linearGradient>
  <linearGradient id="steel" ${down(150, 874)}><stop offset="0" stop-color="#b9d3e2"/><stop offset=".28" stop-color="#4a6679"/><stop offset=".6" stop-color="#1b2f3d"/><stop offset="1" stop-color="#5d7f95"/></linearGradient>
  <linearGradient id="steelback" ${down(150, 874)}><stop offset="0" stop-color="#1a2f3e"/><stop offset=".5" stop-color="#2b4759"/><stop offset="1" stop-color="#8fb3c7"/></linearGradient>
  <radialGradient id="trough" ${middle} r="318"><stop offset=".6" stop-color="#0a3e5e"/><stop offset="1" stop-color="#020b14"/></radialGradient>
  <radialGradient id="coil" ${middle} r="304"><stop offset=".72" stop-color="#ffffff"/><stop offset=".82" stop-color="#b4ecff"/><stop offset="1" stop-color="#35b4ee"/></radialGradient>
  <linearGradient id="copper" ${down(200, 824)}><stop offset="0" stop-color="#ffdf9e"/><stop offset=".5" stop-color="#e79a3c"/><stop offset="1" stop-color="#b8641f"/></linearGradient>
  <radialGradient id="well" ${middle} r="196"><stop offset="0" stop-color="#1c8cc4"/><stop offset=".55" stop-color="#0b4568"/><stop offset="1" stop-color="#031320"/></radialGradient>
  <linearGradient id="voice" ${down(372, 652)}><stop offset="0" stop-color="#9fe6ff"/><stop offset=".5" stop-color="#ffffff"/><stop offset="1" stop-color="#9fe6ff"/></linearGradient>
  <filter id="soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="13"/></filter>
  <filter id="wide" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="38"/></filter>
  <filter id="shade" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="14"/></filter>
</defs>`;

const glow = (art, blue) => `<g filter="url(#wide)" opacity=".6">${blue}</g><g filter="url(#soft)" opacity=".85">${blue}</g>${art}`;

/** Every part, for 64 px and up. */
function reactor() {
  const coils = (fill) => blocks(226, 300, 10, 9, `fill="${fill}" stroke="${fill}" stroke-width="8" stroke-linejoin="round"`);
  const bars = (fill) => wave([84, 176, 252, 176, 84], 32, 24, `fill="${fill}"`);
  return ring(352, 3, '#6fd6ff', 'stroke-opacity=".35"')
    + ticks(362, 376, 60, 0, 'stroke="#6fd6ff" stroke-width="3" stroke-opacity=".4"')
    + ring(330, 22, 'url(#steel)') + ring(318, 6, 'url(#steelback)')
    + disc(315, 'url(#trough)')
    + glow(coils('url(#coil)'), coils('#3cc0ff'))
    + ticks(218, 312, 10, 18, 'stroke="#02101b" stroke-width="22"') + ticks(222, 310, 10, 18, 'stroke="url(#copper)" stroke-width="13"')
    + ring(204, 16, 'url(#steel)')
    + disc(196, 'url(#well)') + ring(194, 4, '#a8e8ff', 'stroke-opacity=".9"')
    + glow(bars('url(#voice)'), bars('#3cc0ff'));
}

/** Fewer and thicker parts, for 48 px and down. */
function smallReactor() {
  const coils = blocks(250, 372, 8, 14, 'fill="#5fd0ff"');
  // On the Windows and Linux tile this wave is 4 px wide with 2 px gaps at 32 px, and half that at 16: whole pixels.
  const bars = wave([206, 412, 206], 103, 51.5, 'fill="#ffffff"');
  return `<g filter="url(#wide)" opacity=".7">${coils}</g>${coils}${bars}`;
}

const svg = (body, size = 1024) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}">${body}</svg>`;

/** The art on its dark tile. `inset`: the free margin round the tile; `corner`: its roundness, as a part of its width. */
function onTile(art, { inset = 0, corner = 0.225, shadow = false } = {}) {
  const w = 1024 - inset * 2;
  const tile = (dy, attrs) => `<rect x="${inset}" y="${inset + dy}" width="${w}" height="${w}" rx="${w * corner}" ${attrs}/>`;
  const k = w / 824;
  return svg(DEFS + (shadow ? tile(10, 'fill="#000" opacity=".4" filter="url(#shade)"') : '') + tile(0, 'fill="url(#night)"')
    + (corner ? `<rect x="${inset + 3}" y="${inset + 3}" width="${w - 6}" height="${w - 6}" rx="${w * corner - 3}" fill="none" stroke="url(#edge)" stroke-width="6"/>` : '')
    + `<g transform="translate(512 512) scale(${k}) translate(-512 -512)">${art}</g>`);
}

/** Each drawing by name. macOS wants a margin and a shadow round the tile; Windows and Linux fill the square. */
export const ART = {
  mac: onTile(reactor(), { inset: 100, shadow: true }),
  macSmall: onTile(smallReactor(), { inset: 100 }),
  tile: onTile(reactor(), {}),
  tileSmall: onTile(smallReactor(), {}),
  // iOS rounds the corners itself and turns see-through parts black, so this one has neither.
  phone: onTile(reactor(), { corner: 0 }),
  // The menu bar: one colour, which macOS tints for light, dark and highlighted bars. Drawn on its 36 px grid (18 pt
  // at 2x), so the bars land on whole pixels.
  tray: (({ blocks: b, wave: w }) => svg(b(12.6, 17.5, 8, 15, '') + w([8, 16, 8], 4, 2, ''), 36))(shapes(18)),
};

// ---------- the files ----------

const small = (px) => px <= 48;

/** Turns one drawing into PNGs: { 16: Buffer, 32: Buffer, ... }. */
function render(name, sizes) {
  const dir = mkdtempSync(join(tmpdir(), 'jarvis-icons-'));
  try {
    const src = join(dir, `${name}.svg`);
    writeFileSync(src, ART[name]);
    const env = { ...process.env, PATH: `${process.env.PATH}:${join(homedir(), '.cargo/bin')}` };
    execFileSync('cargo', ['tauri', 'icon', src, '-o', dir, ...sizes.flatMap((s) => ['-p', String(s)])], { env, cwd: join(ROOT, 'apps/desktop'), stdio: ['ignore', 'ignore', 'inherit'] });
    return Object.fromEntries(sizes.map((s) => [s, readFileSync(join(dir, `${s}x${s}.png`))]));
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

/** Renders a pair of drawings, the simple one for the small sizes. */
const renderBoth = (full, simple, sizes) => ({ ...render(simple, sizes.filter(small)), ...render(full, sizes.filter((s) => !small(s))) });

/** A Windows .ico holding PNGs, in the order given. */
function ico(entries) {
  const head = Buffer.alloc(6 + entries.length * 16);
  head.writeUInt16LE(1, 2); head.writeUInt16LE(entries.length, 4);
  let offset = head.length;
  entries.forEach(([px, png], i) => {
    const e = 6 + i * 16;
    head[e] = px % 256; head[e + 1] = px % 256; // 256 is written as 0
    head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6);
    head.writeUInt32LE(png.length, e + 8); head.writeUInt32LE(offset, e + 12);
    offset += png.length;
  });
  return Buffer.concat([head, ...entries.map(([, png]) => png)]);
}

/** Writes a macOS .icns with Apple's own tool: its 16 and 32 px pictures aren't PNGs, and come out as noise if they are. */
function writeIcns(file, png) {
  const dir = mkdtempSync(join(tmpdir(), 'jarvis-icons-'));
  try {
    const set = join(dir, 'icon.iconset');
    mkdirSync(set);
    // Each point size once for normal and once for sharp (@2x) screens.
    for (const pt of [16, 32, 128, 256, 512]) {
      writeFileSync(join(set, `icon_${pt}x${pt}.png`), png[pt]);
      writeFileSync(join(set, `icon_${pt}x${pt}@2x.png`), png[pt * 2]);
    }
    execFileSync('iconutil', ['-c', 'icns', set, '-o', file]);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

function main() {
  writeIcns(join(ICONS, 'icon.icns'), renderBoth('mac', 'macSmall', [16, 32, 64, 128, 256, 512, 1024]));

  const logos = [30, 44, 71, 89, 107, 142, 150, 284, 310];
  const tile = renderBoth('tile', 'tileSmall', [16, 24, 32, 48, 50, 64, 128, 256, 512, ...logos]);
  // 32 first: Tauri takes the first picture for the windows and the icon by the clock.
  writeFileSync(join(ICONS, 'icon.ico'), ico([32, 16, 24, 48, 64, 256].map((s) => [s, tile[s]])));
  const out = { '32x32': 32, '64x64': 64, '128x128': 128, '128x128@2x': 256, icon: 512, StoreLogo: 50 };
  for (const s of logos) out[`Square${s}x${s}Logo`] = s;
  for (const [name, s] of Object.entries(out)) writeFileSync(join(ICONS, `${name}.png`), tile[s]);

  writeFileSync(join(ICONS, 'tray.png'), render('tray', [36])[36]);
  writeFileSync(join(PHONE, 'icon-192.png'), render('phone', [192])[192]);
  console.log('Icons written. Build again to see them in the app.');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
