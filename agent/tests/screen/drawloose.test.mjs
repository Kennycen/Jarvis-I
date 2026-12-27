// Drawings Gemini gets nearly right (drawloose.mjs): the boxes and arrows of a flow as loose marks, or a card's parts on
// the call itself, without saying which kind it is. The first two are what gemini-3.8-live sent on 27 December 2026, when
// they asked for a diagram and got none. Run: npm test -- drawloose
import assert from 'node:assert/strict';
import { DrawArgs, checkDraw } from '../../src/screen/draw.mjs';

const LOOSE_MARKS = {"dir": "right", "beats": [{"say": "The cycle begins with planning and requirements gathering, followed by system design and coding.", "flow": true, "marks": [{"shape": "round", "id": "p1", "tone": "sky", "text": "Planning & Analysis"}, {"shape": "box", "text": "Requirements Gathering", "id": "p2", "tone": "sky"}, {"id": "p3", "tone": "sky", "shape": "round", "text": "System Design"}, {"shape": "box", "tone": "sky", "id": "p4", "text": "Implementation / Coding"}, {"shape": "round", "text": "Testing", "tone": "sky", "id": "p5"}, {"tone": "sky", "shape": "box", "id": "p6", "text": "Deployment"}, {"shape": "round", "text": "Maintenance", "id": "p7", "tone": "sky"}, {"to": "p2", "flow": true, "from": "p1", "label": "define scope"}, {"to": "p3", "from": "p2", "flow": true, "label": "analyze needs"}, {"label": "architect system", "from": "p3", "flow": true, "to": "p4"}, {"to": "p5", "label": "write code", "flow": true, "from": "p4"}, {"flow": true, "label": "verify quality", "from": "p5", "to": "p6"}, {"to": "p7", "label": "release to users", "flow": true, "from": "p6"}]}, {"say": "Finally, testing ensures quality before deployment and ongoing maintenance keeps the software updated.", "flow": true, "marks": [{"flow": true, "label": "updates and bug fixes", "from": "p7", "to": "p1"}]}], "say": "The cycle begins with planning and requirements gathering, followed by system design and coding. Finally, testing ensures quality before deployment and ongoing maintenance keeps the software updated.", "heading": "Software Development Life Cycle", "card_size": "normal"};
const ON_THE_CALL = {"dir": "right", "say": "The cycle begins with planning and requirements gathering, followed by system design and coding. Finally, testing ensures quality before deployment and ongoing maintenance keeps the software updated.", "heading": "Software Development Life Cycle", "flow": true, "nodes": [{"tone": "sky", "shape": "round", "id": "planning", "text": "1. Planning & Analysis"}, {"id": "requirements", "text": "2. Requirements Gathering", "tone": "sky", "shape": "box"}, {"text": "3. System Design", "tone": "sky", "id": "design", "shape": "round"}, {"tone": "sky", "text": "4. Implementation / Coding", "shape": "box", "id": "coding"}, {"text": "5. Testing", "tone": "sky", "id": "testing", "shape": "round"}, {"shape": "box", "text": "6. Deployment", "id": "deployment", "tone": "sky"}, {"id": "maintenance", "shape": "round", "tone": "sky", "text": "7. Maintenance"}]};
const draws = (a) => { const out = DrawArgs.parse(a); assert.deepEqual(checkDraw(out), []); return out; };

{ // Boxes and arrows as marks: one flow, and an arrow that comes with a later line belongs to it too.
  const d = draws(LOOSE_MARKS), [first, second] = d.beats;
  assert.equal(first.marks.length, 1);
  assert.deepEqual([first.marks[0].kind, first.marks[0].title, first.marks[0].dir, first.marks[0].card_size], ['flow', 'Software Development Life Cycle', 'right', 'normal']);
  assert.deepEqual(first.marks[0].nodes.map((n) => n.id), ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7']);
  assert.deepEqual(first.marks[0].links.map((l) => `${l.from}>${l.to}`), ['p1>p2', 'p2>p3', 'p3>p4', 'p4>p5', 'p5>p6', 'p6>p7', 'p7>p1']);
  assert.deepEqual(second.marks, []); assert.match(second.say, /^Finally/, 'its line is still said');
}
{ // No beats at all: one beat. Steps without arrows go in the order they were given.
  const d = draws(ON_THE_CALL), [b] = d.beats;
  assert.equal(d.beats.length, 1); assert.match(b.say, /^The cycle begins/);
  assert.equal(b.marks[0].kind, 'flow'); assert.equal(b.marks[0].nodes.length, 7);
  assert.deepEqual(b.marks[0].links[0], { from: 'planning', to: 'requirements' }); assert.equal(b.marks[0].links.length, 6);
}
{ // The other cards, told by the part only they have.
  const kind = (o) => draws({ say: 'Here.', ...o }).beats[0].marks[0].kind;
  assert.equal(kind({ columns: ['A', 'B'], rows: [['1', '2']] }), 'table');
  assert.equal(kind({ bars: [{ label: 'Rome', value: 3 }, { label: 'Paris', value: 2 }] }), 'bars');
  assert.equal(kind({ events: [{ when: '1914', text: 'Start' }, { when: '1918', text: 'End' }] }), 'timeline');
  assert.equal(kind({ title: 'Groups', branches: [{ text: 'Metals' }, { text: 'Gases' }] }), 'mindmap');
  assert.equal(kind({ title: 'To pack', items: ['Hat', 'Gloves'] }), 'list');
  assert.equal(kind({ heading: 'Rome', text: 'Capital of Italy.' }), 'card');
  assert.equal(draws({ beats: [{ say: 'Here.', marks: [{ columns: ['A', 'B'], rows: [['1', '2']] }] }] }).beats[0].marks[0].kind, 'table', 'also as a mark');
}
{ // What could mean two things is still refused, so the AI says it again; an edit isn't turned into a card.
  assert.throws(() => DrawArgs.parse({ beats: [{ say: 'x', marks: [{ at: { text: 'Save' } }] }] }), /kind/);
  assert.notDeepEqual(checkDraw(DrawArgs.parse({ say: 'Hello.' })), []);
  assert.deepEqual(DrawArgs.parse({ edit: [{ do: 'clear' }] }), { edit: [{ do: 'clear' }] });
  assert.deepEqual(DrawArgs.parse({ say: 'Red now.', edit: [{ do: 'recolor', part: 'p1', tone: 'red' }] }).beats, undefined);
  const right = { beats: [{ say: 'x', marks: [{ kind: 'ring', at: { text: 'Save' } }, { kind: 'card', heading: 'A' }] }] };
  assert.deepEqual(DrawArgs.parse(right), right, 'a good one stays as it is');
}
console.log('drawloose tests: passed');
