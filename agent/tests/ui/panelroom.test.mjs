// The panel's room: a page only gets a scrollbar when there is something to scroll to, and the window can be any size.
// Run: npm test
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read = (p) => fs.readFileSync(new URL(`../../../apps/desktop/${p}`, import.meta.url), 'utf8');
const window = {};
vm.runInNewContext(read('ui/panel/room.js'), { window });
const { settle } = window.JarvisRoom;

// A stand-in for a page: `need` is what its content takes, `snug` what it takes with less air.
const page = (view, need, snug) => {
  const on = new Set();
  return { on, classList: { add: (c) => on.add(c), remove: (c) => on.delete(c) }, clientHeight: view, get scrollHeight() { return Math.max(view, on.has('snug') ? snug : need); } };
};
const tight = (...a) => { const p = page(...a); settle(p); return p.on.has('snug'); };
assert.equal(tight(611, 500, 470), false, 'it fits: as it was');
assert.equal(tight(611, 636, 600), true, 'only its air was too much (Second brain): less air, no scrollbar');
assert.equal(tight(611, 712, 680), false, 'really longer than the window: it scrolls, with its normal air');
{ const p = page(611, 636, 600); settle(p); p.clientHeight = 900; settle(p); assert.equal(p.on.has('snug'), false, 'a taller window gives the air back'); }
// A page that scrolls is marked, so its scrollbar takes its room from the gutter and the right edges stay in line.
const marked = (...a) => { const p = page(...a); settle(p); return p.on.has('scrolls'); };
assert.equal(marked(611, 712, 680), true); assert.equal(marked(611, 500, 470), false); assert.equal(marked(611, 636, 600), false);
{ const p = page(611, 712, 680); settle(p); p.clientHeight = 900; settle(p); assert.equal(p.on.has('scrolls'), false, 'and not once it fits'); }
{ // Measuring with less air shortens the page for a moment: whoever scrolled down stays where they were.
  const p = page(611, 712, 680); let at = 101;
  Object.defineProperty(p, 'scrollTop', { get: () => at, set: (v) => { at = v; } });
  const add = p.classList.add; p.classList.add = (c) => { add(c); if (c === 'snug') at = Math.min(at, 69); };
  settle(p); assert.equal(at, 101);
}
settle(null); // no page yet

// The window: any size down to the smallest, with its size kept, and a double click on the header fills the screen.
const rust = read('src-tauri/src/main.rs'), panel = read('ui/panel/panel.js'), css = read('ui/panel/panel.css') + read('ui/panel/command.css');
const build = rust.match(/WebviewWindowBuilder::new\(app, PANEL_LABEL[^]*?b\.build\(\)/)[0];
assert.match(build, /\.resizable\(true\)/); assert.match(build, /\.min_inner_size\(PANEL_MIN\.0, PANEL_MIN\.1\)/);
assert.match(rust, /WindowEvent::Resized/); assert.match(rust, /panel_place::wanted\(/);
assert.match(rust, /generate_handler!\[[^\]]*\bzoom_panel\b/); assert.match(panel, /invoke\('zoom_panel'\)/);
assert.match(panel, /command\.update\(state\); settle\(\); return;/, 'Home too, each time it is drawn'); assert.match(panel, /scrollTop = scroll;\n {4}settle\(\);/);
// Its layout answers to the width and to the height.
assert.match(css, /@media \(max-width: \d+px\)/); assert.match(css, /@media \(max-height: \d+px\)/);
console.log('panel room tests: passed');
