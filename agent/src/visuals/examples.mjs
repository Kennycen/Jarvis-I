// @ts-check
// Worked examples for the AI that makes a visual (prompt.mjs): steps on a list, a slider with a chart, and a scene.
// Their tests run them in a browser at three sizes, so what it learns from is always clean.

/** @type {{ ask: string, answer: string }[]} */
export const EXAMPLES = [
  { ask: 'Show: how bubble sort works', answer: `TITLE: Bubble sort
LANG: en
SUMMARY: Five numbers, 5 2 8 1 9, sorted step by step. Amber: two neighbours that swap. Light blue: two that are in order. Green: in its final place.
\`\`\`js
const list = k.cells([5, 2, 8, 1, 9]);
k.step('Bubble sort compares neighbours, and swaps them if the left one is bigger.');
for (let end = 4; end > 0; end--) {
  for (let i = 0; i < end; i++) {
    const [a, b] = [list.values[i], list.values[i + 1]];
    if (a > b) k.step(a + ' is bigger than ' + b + ': they swap.', () => { list.mark([i, i + 1], 'change'); list.swap(i, i + 1); });
    else k.step(a + ' and ' + b + ' are in order.', () => list.mark([i, i + 1], 'look'));
  }
  k.step(list.values[end] + ' has reached its place.', () => list.mark(end, 'done'));
}
k.step('Only one is left, so the list is sorted.', () => list.mark(0, 'done'));
\`\`\`` },
  { ask: 'Show: how compound interest grows\nThey should understand: interest earns interest, so time matters more than the amount', answer: `TITLE: Compound interest
LANG: en
SUMMARY: A chart of 1,000 euros over up to 40 years. Solid line: interest is taken out each year. Dashed line: it stays in and earns interest too. Sliders change the years and the rate.
\`\`\`js
const years = k.slider('Years', { min: 5, max: 40, step: 5, value: 30 });
const rate = k.slider('Interest in %', { min: 1, max: 10, step: 1, value: 5 });
const x = Array.from({ length: years + 1 }, (_, i) => i);
k.chart({
  kind: 'line', x, unit: '€',
  series: [
    { name: 'Interest taken out', values: x.map((n) => 1000 + 1000 * rate / 100 * n) },
    { name: 'Interest left in', values: x.map((n) => Math.round(1000 * (1 + rate / 100) ** n)) },
  ],
});
const more = Math.round(1000 * (1 + rate / 100) ** years - 1000 - 10 * rate * years);
k.text('After ' + years + ' years, interest on interest has added €' + more.toLocaleString('en') + '.');
\`\`\`` },
  { ask: 'Show: the water cycle, for a child', answer: `TITLE: The water cycle
LANG: en
SUMMARY: A scene with the sea on the left, a hill on the right, the sun and a cloud. Six steps: the sun warms the sea, water rises, becomes a cloud, is blown over the hill, rains, and runs back. Small circles are the water.
\`\`\`js
const s = k.scene({ width: 100, height: 60 });
const sun = s.circle({ x: 12, y: 10, r: 5, tone: 'amber' });
s.path('M44 60 L74 32 L100 60 Z', { tone: 'grey', filled: true });
const sea = s.box({ x: 21, y: 53, width: 42, height: 14, text: 'Sea' });
let cloud; // it isn't there before the step that makes it
const CLOUD = '<path d="M-10 4 a5 5 0 0 1 1 -9 a7 7 0 0 1 13 -2 a5.5 5.5 0 0 1 6 11 Z" fill="#0a2a40" stroke="#e4f8ff" stroke-width=".7"/>';
const drops = [22, 28, 34].map((x) => s.circle({ x, y: 43, r: 1.2 }));
k.step('The sun warms the sea.', () => { sun.mark('look'); sea.mark('look'); });
k.step('Water rises into the air. You cannot see it.', () => drops.forEach((d, i) => d.move({ x: 26 + i * 4, y: 24 })));
k.step('High up it is cold, and the water becomes a cloud.', () => { drops.forEach((d, i) => d.move({ x: 26 + i * 4, y: 16 })); cloud = s.svg(CLOUD, { x: 30, y: 16 }); });
k.step('The wind blows the cloud over the hill.', () => { drops.forEach((d, i) => d.move({ x: 70 + i * 4, y: 16 })); cloud.move({ x: 74, y: 14 }); });
k.step('It rains on the hill.', () => drops.forEach((d, i) => d.move({ x: 68 + i * 6, y: 28 })));
k.step('The water runs back to the sea, and it starts again.', () => drops.forEach((d, i) => d.move({ x: 46 + i * 5, y: 54 - i * 5 })));
\`\`\`` },
];
