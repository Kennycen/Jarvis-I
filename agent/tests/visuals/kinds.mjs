// Visuals of every kind, as JSON: [{ name, program, lang }]. The break-out proof (apps/desktop/src-tauri/examples/visual_proof.rs)
// also shows these in the real window, because the kit's own tests run in Chrome and the app uses the system's WebKit.
import { EXAMPLES } from '../../src/visuals/examples.mjs';
import { parseVisual } from '../../src/visuals/parse.mjs';

const kinds = [
  ...EXAMPLES.map((e) => { const v = parseVisual(e.answer); return { name: v.title, program: v.program, lang: v.lang }; }),
  { name: 'boxes and a loop', lang: 'en', program: "const b = k.boxes(['Ask', 'Write the picture', 'Check it', 'Good?', 'Show it'].map((text, id) => ({ id, text })), [{ from: 0, to: 1 }, { from: 1, to: 2 }, { from: 2, to: 3 }, { from: 3, to: 1, label: 'no' }, { from: 3, to: 4, label: 'yes' }]); k.step('You ask.', () => b.mark(0, 'done')); k.step('It goes back.', () => { b.mark(3, 'warn'); b.send(3, 1); });" },
  { name: 'bars in German', lang: 'de', program: "const c = k.chart({ kind: 'bars', x: ['Lebensversicherung', 'Haftpflicht', 'Kraftfahrzeugversicherung', 'Hausrat'], series: [{ name: 'Beitrag', values: [120, 80, 410, 95] }, { name: 'Vorjahr', values: [118, 82, 390, 96] }], unit: '€' }); k.step('Das Auto kostet am meisten.', () => c.mark(2, 'look'));" },
  { name: 'formulas', lang: 'en', program: "k.formula('A = P(1 + r/n)^(n t)'); k.formula('sum_(i=1)^n i = (n(n+1))/2'); k.formula('x = (-b + sqrt(b^2 - 4 a c))/(2 a)');" },
  { name: 'a timeline', lang: 'en', program: "const t = k.timeline([{ when: '1903', text: 'First powered flight' }, { when: '1969', text: 'People walk on the Moon' }]); k.step('Only 66 years.', () => t.mark(1, 'look'));" },
  { name: 'Arabic', lang: 'ar', program: "const c = k.cells([5, 2, 8], { label: 'الأرقام' }); k.step('نقارن الرقمين الأولين.', () => c.mark([0, 1], 'look')); k.step('ثم نبدّلهما.', () => { c.mark([0, 1], 'change'); c.swap(0, 1); });" },
];
console.log(JSON.stringify(kinds));
