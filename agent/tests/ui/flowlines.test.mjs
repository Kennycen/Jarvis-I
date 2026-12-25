// Flow diagrams: which row each node sits in, and lines that are straight, apart, and clear of every node and word.
// Used by the flow card (overlay/ink.js) and the boxes of a visual (visual/kit). Run: npm test -- flowlines
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = (f) => readFileSync(new URL(`../../../apps/desktop/ui/${f}`, import.meta.url), 'utf8');
const window = { Jarvis: {} };
vm.runInNewContext(read('overlay/flowlines.js'), { window, Math, Map, Set });
const J = window.Jarvis, plain = (v) => JSON.parse(JSON.stringify(v));
const layers = (nodes, links) => plain(J.flowLayers(nodes, links));

const nodes = ['a', 'b', 'c', 'd'].map((id) => ({ id, text: `Node ${id}` }));
const link = (from, to, label) => ({ from, to, ...(label ? { label } : {}) });
// a chain: one node per layer, in order
assert.deepEqual(layers(nodes, [link('a', 'b'), link('b', 'c'), link('c', 'd')]), { layers: [['a'], ['b'], ['c'], ['d']], via: {}, back: [] });
// a tree: children share a layer, in the order of their parents
assert.deepEqual(layers(nodes, [link('a', 'b'), link('a', 'c'), link('c', 'd')]).layers, [['a'], ['b', 'c'], ['d']]);
// a loop: the link that closes it is the back one, and takes no room between the nodes
assert.deepEqual(layers(nodes.slice(0, 3), [link('a', 'b'), link('b', 'c'), link('c', 'a')]), { layers: [['a'], ['b'], ['c']], via: {}, back: [2] });
// a link past a layer gets a lane in it
assert.deepEqual(layers(nodes.slice(0, 3), [link('a', 'b'), link('b', 'c'), link('a', 'c')]).via, { 2: ['~2.1'] });
// nothing but a loop still gets layers, and a late start sits just above what it feeds
assert.equal(layers(nodes.slice(0, 2), [link('a', 'b'), link('b', 'a')]).layers.length, 2);
assert.deepEqual(layers(nodes, [link('a', 'b'), link('b', 'c'), link('d', 'c')]).layers, [['a'], ['b', 'd'], ['c']]);
// links cross as little as the order allows: a→d, b→c with c listed first puts d under a
assert.deepEqual(layers(nodes, [link('a', 'd'), link('b', 'c')]).layers, [['a', 'b'], ['d', 'c']]);

// Letters 7 wide, wrapped at words.
const textW = (s) => s.length * 7;
const wrapRows = (t, w) => t.split(' ').reduce((r, x) => { const l = r.at(-1); if (l && textW(`${l} ${x}`) <= w) r[r.length - 1] = `${l} ${x}`; else r.push(x); return r; }, []);
const BUBBLE = {
  nodes: [['a', 'Start: unsorted list'], ['b', 'Set swapped = false'], ['c', 'Look at first pair'], ['d', 'Left > right?', 'diamond'], ['e', 'Swap them, swapped = true'], ['f', 'Move to next pair'], ['g', 'End of list?', 'diamond'], ['h', 'Any swaps this pass?', 'diamond'], ['i', 'List is sorted']].map(([id, text, shape]) => ({ id, text, shape })),
  links: [link('a', 'b'), link('b', 'c'), link('c', 'd'), link('d', 'e', 'yes'), link('d', 'f', 'no'), link('e', 'f'), link('f', 'g'), link('g', 'd', 'no'), link('g', 'h', 'yes'), link('h', 'b', 'yes'), link('h', 'i', 'no')],
};
const many = Array.from({ length: 16 }, (_, i) => ({ id: `n${i}`, text: `Step number ${i} of it` }));
const DIAGRAMS = {
  bubble: BUBBLE,
  loop: { nodes: nodes.slice(0, 2), links: [link('a', 'b', 'go'), link('b', 'a', 'and back')] },
  skip: { nodes, links: [link('a', 'b'), link('b', 'c'), link('c', 'd'), link('a', 'd', 'straight there')] },
  tree: { nodes: many.slice(0, 7), links: [0, 1, 2].flatMap((i) => [link(`n${i}`, `n${2 * i + 1}`, 'left'), link(`n${i}`, `n${2 * i + 2}`, 'right')]) },
  twice: { nodes: nodes.slice(0, 2), links: [link('a', 'b', 'one'), link('a', 'b', 'two'), link('b', 'a', 'three'), link('b', 'a', 'four')] },
  big: { nodes: many, links: [...many.slice(1).map((n, i) => link(`n${Math.floor(i / 2)}`, n.id)), link('n15', 'n0', 'again'), link('n9', 'n1'), link('n0', 'n12', 'short cut'), link('n14', 'n6', 'retry')] },
  cross: { nodes: many.slice(0, 8), links: [link('n0', 'n5'), link('n1', 'n4'), link('n2', 'n7'), link('n3', 'n6'), link('n0', 'n6'), link('n3', 'n4')] },
  fan: { nodes: many.slice(0, 7), links: [1, 2, 3, 4, 5].map((i) => link('n0', `n${i}`, `way ${i}`)).concat([1, 2, 3, 4, 5].map((i) => link(`n${i}`, 'n6'))) },
};
const sides = (pts) => pts.slice(1).map((b, i) => [pts[i], b]);
const boxOf = ([a, b]) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])];
const meet = (a, b, by = 0) => Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0]) > by && Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]) > by;
const thick = (r) => [r[0] - 0.5, r[1] - 0.5, r[2] + 1, r[3] + 1];
/** Two parallel stretches on top of each other, or too close to tell apart. */
function shared(p, q) {
  for (const k of [0, 1]) if (p[0][k] === p[1][k] && q[0][k] === q[1][k] && Math.abs(p[0][k] - q[0][k]) < 5) {
    const o = 1 - k, a = [p[0][o], p[1][o]].sort((x, y) => x - y), b = [q[0][o], q[1][o]].sort((x, y) => x - y);
    if (Math.min(a[1], b[1]) - Math.max(a[0], b[0]) > 1) return true;
  }
  return false;
}
const found = [];
for (const [name, d] of Object.entries(DIAGRAMS)) for (const right of [false, true]) {
  const who = `${name}, ${right ? 'to the right' : 'down'}`, L = plain(J.flowLayout(d, right, 124, { textW, wrapRows })), bad = (s) => found.push(`${who}: ${s}`);
  assert.equal(L.nodes.length, d.nodes.length, who); assert.equal(L.links.length, d.links.length, who);
  const rects = L.nodes.map((n) => [n.x, n.y, n.w, n.h]);
  rects.forEach((a, i) => rects.slice(i + 1).forEach((b) => { if (meet(a, b)) bad('two nodes touch'); }));
  for (const l of L.links) {
    const nameOf = `${l.from}→${l.to}`, words = l.label && [l.label.x, l.label.y - 10, Math.max(...l.label.rows.map((r) => textW(r))), l.label.rows.length * 13];
    for (const s of sides(l.corners)) {
      if (s[0][0] !== s[1][0] && s[0][1] !== s[1][1]) bad(`${nameOf} has a slanted part`);
      if (rects.some((r) => meet(thick(boxOf(s)), r))) bad(`${nameOf} crosses a node`);
      if (boxOf(s)[0] < 0 || boxOf(s)[1] < 0 || boxOf(s)[0] + boxOf(s)[2] > L.W || boxOf(s)[1] + boxOf(s)[3] > L.H) bad(`${nameOf} leaves the picture`);
    }
    for (const o of L.links) if (o !== l && sides(o.corners).some((p) => sides(l.corners).some((q) => shared(p, q)))) bad(`${nameOf} and ${o.from}→${o.to} share a stretch`);
    if (words) {
      if (rects.some((r) => meet(words, r))) bad(`the words of ${nameOf} are on a node`);
      for (const o of L.links) {
        if (sides(o.corners).some((s) => meet(thick(boxOf(s)), words))) bad(`the line ${o.from}→${o.to} runs through the words of ${nameOf}`);
        if (o !== l && o.label && meet(words, [o.label.x, o.label.y - 10, Math.max(...o.label.rows.map((r) => textW(r))), o.label.rows.length * 13])) bad(`the words of ${nameOf} are on those of ${o.from}→${o.to}`);
      }
      if (words[0] < 0 || words[1] < 0 || words[0] + words[2] > L.W || words[1] + words[3] > L.H) bad(`the words of ${nameOf} leave the picture`);
    }
    // It ends at its node, pointing at it.
    const to = L.nodes.find((n) => n.id === l.to), [x, y] = l.corners.at(-1);
    if (x < to.x - 6 || x > to.x + to.w + 6 || y < to.y - 6 || y > to.y + to.h + 6) bad(`${nameOf} doesn't reach its node`);
  }
}
assert.deepEqual([...new Set(found)], []);

{
  // The loop back to the start runs outside every node.
  const L = plain(J.flowLayout(BUBBLE, false, 124, { textW, wrapRows })), l = L.links.find((q) => q.from === 'h' && q.to === 'b'), edge = Math.max(...L.nodes.map((n) => n.x + n.w));
  assert.ok(Math.max(...l.corners.map((p) => p[0])) > edge);
  // A straight way down stays straight.
  assert.equal(L.links.find((q) => q.from === 'a').corners.length, 2);
}
{
  // Round corners: the same ends, and never further off the line than the corner is round.
  const pts = plain(J.flowRound([[0, 0], [0, 40], [30, 40], [30, 90]], 6));
  assert.deepEqual([pts[0], pts.at(-1)], [[0, 0], [30, 90]]); assert.ok(pts.length > 8);
  assert.ok(pts.every(([x, y]) => x >= 0 && x <= 30 && y >= 0 && y <= 90));
}
// The overlay loads it before ink.js, which no longer bends or wobbles these lines.
const page = read('desktop.html'), ink = read('overlay/ink.js');
assert.ok(page.indexOf('overlay/flowlines.js') > 0 && page.indexOf('overlay/flowlines.js') < page.indexOf('overlay/ink.js'));
const flow = ink.slice(ink.indexOf('const layoutFlow'), ink.indexOf('// ---', ink.indexOf('async function drawFlow')));
assert.match(flow, /R\.flowLayout\(/); assert.doesNotMatch(flow, /handPath|bez\(/);
console.log('flow lines tests: passed');
