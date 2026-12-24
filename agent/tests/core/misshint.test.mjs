// What Jarvis is told when a click's words aren't in the window: why, and what is there instead. Run: npm test -- misshint
import assert from 'node:assert/strict';
import { missHint, WHYS } from '../../src/core/misshint.mjs';

const win = { id: 7, app: 'Google Chrome', title: 'Jobs' };
const bar = Array.from({ length: 25 }, (_, i) => ({ id: i + 1, role: 'button', label: `Bookmark ${i + 1}` }));
const page = [{ role: 'link', label: 'Apply now', web: true }, { role: 'button', label: 'Save job', web: true }];
const close = { role: 'button', label: 'Not today', web: true, popup: true };
const miss = (m = {}) => ({ page: true, words: 40, covered: false, popup: null, longer: [], cut: false, ...m });
const hint = (o) => { const r = missHint({ here: { window: win, controls: [...bar, ...page] }, matches: [], miss: miss(), ...o }); assert.ok(WHYS.includes(r.why), r.why); return r; };

{ // The page's own things, not the browser's toolbar and bookmarks.
  const r = hint({});
  assert.equal(r.why, 'not_there');
  assert.equal(r.text, ' What is there now: "Apply now", "Save job".');
}
{ // The page has no buttons: the browser's are better than nothing, 20 at most.
  const r = hint({ here: { window: win, controls: bar } });
  assert.match(r.text, /"Bookmark 1"/); assert.match(r.text, /"Bookmark 20"/); assert.doesNotMatch(r.text, /"Bookmark 21"/);
}
{ // Cut-off words: which longer ones they are part of.
  const r = hint({ miss: miss({ longer: ['New Grad Software Engineer', 'New Grad Software Engineer', 'New Grad Software Engineering Lead'] }) });
  assert.equal(r.why, 'longer');
  assert.match(r.text, /only part of longer words here: "New Grad Software Engineer", "New Grad Software Engineering Lead"\. If one of them is what you mean/);
}
{ // There, behind a popup. That comes before everything else.
  const r = hint({ miss: miss({ covered: true, popup: 'Weekly Trial', longer: ['x'] }) });
  assert.equal(r.why, 'covered');
  assert.match(r.text, /behind a popup \("Weekly Trial"\)\. Close the popup first/);
  assert.match(hint({ miss: miss({ covered: true, popup: '' }) }).text, /behind a popup\. Close/, 'a popup without a name');
}
{ // A popup is open and the words aren't found: its buttons come first in the list.
  const r = hint({ here: { window: win, controls: [...bar, ...page, close] }, miss: miss({ popup: 'Weekly Trial' }) });
  assert.equal(r.why, 'popup');
  assert.match(r.text, /A popup \("Weekly Trial"\) is open and may be hiding the rest\. What is there now: "Not today", "Apply now", "Save job"\./);
}
{ // In another window: said as before. Longer words here and the exact ones there: both are said.
  const matches = [{ text: 'Apply', match: 'exact', window: { id: 9, app: 'Mail', title: 'Inbox' } }];
  const r = hint({ matches });
  assert.equal(r.why, 'other_window'); assert.equal(r.text, ' It is in another window: target window:9 ("Mail", "Inbox").');
  const both = hint({ matches, miss: miss({ longer: ['Applying'] }) });
  assert.equal(both.why, 'longer'); assert.match(both.text, /"Applying"/); assert.match(both.text, /window:9/);
  assert.equal(hint({ matches: [{ ...matches[0], match: 'partial' }, { ...matches[0], window: win }] }).why, 'not_there', 'part of a word there, or this same window');
}
{ // A page that shares no words, and one too long to read to the end.
  const e = hint({ here: { window: win, controls: bar }, miss: miss({ words: 0 }) });
  assert.equal(e.why, 'empty_page'); assert.match(e.text, /shares none of its words with me: take_screenshot, then click_at\./);
  const l = hint({ miss: miss({ cut: true }) });
  assert.equal(l.why, 'long_page'); assert.match(l.text, /too long for me to have read all of it/);
  assert.equal(hint({ miss: miss({ page: false, words: 0 }) }).why, 'not_there', 'an app without a web page');
}
{ // The helper didn't answer (too slow, or the Windows one): what is known, and no reason made up.
  const r = hint({ miss: null });
  assert.equal(r.why, 'unknown'); assert.equal(r.text, ' What is there now: "Apply now", "Save job".');
  assert.deepEqual(missHint({ here: null, matches: undefined, miss: null }), { why: 'unknown', text: ' This window lists no buttons: take_screenshot, then click_at.' });
}
{ // Not what is scrolled away or has no words; quotes in a label can't end the quoting; long ones are cut.
  const r = hint({ here: { window: win, controls: [{ label: 'Hidden', web: true, offscreen: true }, { web: true }, { label: 'Say "hi"', web: true }, { label: 'x'.repeat(90), web: true }] } });
  assert.equal(r.text, ` What is there now: "Say 'hi'", "${'x'.repeat(60)}".`);
}
console.log('miss hint: ok');
