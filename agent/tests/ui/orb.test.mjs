import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// JARVIS's LED globe (jarvis.js): it draws in every state, act and size as whole LED cells on the palette's levels,
// near its centre, and it's drawn in the HUD blues everywhere it shows (the sidekick, the notch lens, the phone).
const src = (p) => readFileSync(fileURLToPath(new URL(p, import.meta.url)), 'utf8');
globalThis.window = { Jarvis: {} };
new Function(src('../../../apps/desktop/ui/overlay/jarvis.js'))();
const J = globalThis.window.Jarvis.jarvis;
for (const f of ['level', 'body', 'cursor', 'readout']) assert.equal(typeof J[f], 'function', f);

const L = 4;
const kit = (cells) => ({ put: (x, y, l) => cells.push([x, y, l]), L, th: () => 0.5 });
const states = [{}, { mode: 'listen', heard: 0.8 }, { mode: 'think' }, { mode: 'talk', voice: 0.9 }, { mode: 'talk' },
  { act: 'hype', actA: 0.3 }, { act: 'upset', actA: 0.1 }, { sleepy: 1 }, { dizzy: 1 }, { happy: 1 }, { open: 0 },
  { feel: 'angry' }, { feel: 'sad' }];
for (const s of states) for (const [form, rad] of [['default', 21], ['small', 8], ['cursor', 0]]) {
  const st = { t: 0, dt: 0.016, mode: null, open: 1, look: [0.3, -0.2], sq: 0, wide: 0, dizzy: 0, happy: 0, sleepy: 0, ...s };
  for (let f = 0; f < 5; f++) {
    st.t = f * 0.23;
    const cells = [];
    if (form === 'cursor') J.cursor(kit(cells), 100, 100, 96, 93, st); else J.body(kit(cells), 100, 100, rad, st);
    const tag = `${form} ${JSON.stringify(s)}`;
    assert.ok(cells.length > (form === 'cursor' ? 30 : 60), `${tag} draws`);
    const reach = form === 'cursor' ? 10 : rad * 1.4 + 4;
    for (const [x, y, l] of cells) {
      assert.ok(Number.isFinite(x) && Number.isFinite(y), `${tag} draws real numbers`);
      assert.ok(Number.isInteger(l) && l >= 1 && l <= L, `${tag} uses LED levels (${l})`);
      assert.ok(Math.hypot(x - 100, y - 100) <= reach, `${tag} stays near its centre`);
    }
  }
}
// The HUD read-outs (heart, bolt, alarm …) draw once their brackets open.
for (const icon of ['heart', 'bolt', 'excl', 'clock', 'anger', 'flame']) {
  const cells = [];
  J.readout(kit(cells), 50, 50, icon, 0.5, 1.6, false);
  assert.ok(cells.length > 10, `${icon} read-out draws`);
}
assert.ok(J.level({ t: 0, mode: 'talk', voice: 1 }) > 0.9, 'the real voice while talking');
assert.ok(J.level({ t: 0, mode: null }) < 0.2, 'a slow breath at rest');

// The sidekick draws the globe through its LED buffer, in the HUD blues, and any saved look is JARVIS.
{
  const dither = src('../../../apps/desktop/ui/overlay/10-dither.js');
  assert.match(dither, /const pickLook = \(\) => \(drawn\('jarvis'\) \? 'jarvis' : 'classic'\)/);
  assert.match(dither, /J\.body\(k, bx \/ P, by \/ P, R \/ P, jst\)/);
  assert.match(src('../../../apps/desktop/ui/overlay/12-sidekick.js'), /pal: \[\[2, 8, 16\], \[11, 53, 80\], \[79, 166, 204\], \[111, 214, 255\], \[228, 248, 255\]\]/);
  const notch = src('../../../apps/desktop/ui/overlay/notch.js');
  assert.match(notch, /R\.jarvis\?\.body\(\{ put, L, th: \(\) => 0 \}/, 'the notch lens shows the same LED globe');
  assert.match(notch, /const PAL = \[null, 'rgb\(11,53,80\)', 'rgb\(79,166,204\)', 'rgb\(111,214,255\)', 'rgb\(228,248,255\)'\]/);
  assert.match(notch, /\.nc-globe \{[^}]*image-rendering: pixelated/);
  const phone = src('../../../apps/phone/js/orb.js');
  assert.match(phone, /J\.jarvis\.body\(\{/, 'the phone shows the same LED globe, not a copy of it');
  assert.match(phone, /PALETTE = \['#020810', '#0b3550', '#4fa6cc', '#6fd6ff', '#e4f8ff'\]/);
  assert.ok(!/eye|smile|120, 255, 226/.test(phone), 'the phone orb has no face and no teal');
}
console.log('orb tests: passed');
