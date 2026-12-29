// Which questions go without asking (safety/standingyes.mjs): what the owner agreed to, what "Always allow here" covers,
// and above all what is still asked. Run: npm test -- standingyes
import assert from 'node:assert/strict';
import { ALWAYS, askUnlessStanding, cleanStanding, placeOf, standingKind, standingYes } from '../../src/safety/standingyes.mjs';

const outlook = { app: 'Microsoft Outlook', bundle: 'com.microsoft.Outlook' };
const slack = { app: 'Slack', bundle: 'com.tinyspeck.slackmacgap' };
const chrome = (site, more = {}) => ({ app: 'Google Chrome', bundle: 'com.google.Chrome', browser: true, ...(site ? { site } : {}), ...more });
const gmail = chrome('https://mail.google.com'), claude = chrome('chrome-extension://fcoeoabgfenejglbffodgkkbkcdhcgfn', { title: 'Claude' });
const on = { skip: true, standing: [] }, off = { skip: false, standing: [] };
const why = (risk, o = on) => standingYes({ risk }, o).yes;

// The pointer, and closing: not asked with "Skip Allow prompts" on, asked without it.
assert.equal(standingYes({ pointer: true }, on).yes, 'pointer');
assert.equal(standingYes({ pointer: true }, off).yes, '');
assert.equal(why({ kind: 'close', label: '' }), 'close');
assert.equal(why({ kind: 'close', label: '' }, off), '');

// Deleting and discarding where it can be got back.
for (const [kind, label] of [['discard', 'Discard'], ['delete', 'Delete'], ['delete', 'Delete draft'], ['delete', 'the selected item'], ['move to trash', 'Move to Trash'], ['löschen', 'Löschen'], ['删除', '删除']]) {
  assert.equal(why({ kind, label, where: outlook }), 'kept', `${label} in Outlook`);
  assert.equal(why({ kind, label, where: gmail }), 'kept', `${label} in Gmail`);
  assert.equal(why({ kind, label, where: outlook }, off), '', `${label}: asked with Skip off`);
  assert.equal(why({ kind, label, where: null }), '', `${label}: asked when the place isn't known`);
  assert.equal(why({ kind, label, where: chrome('https://github.com') }), '', `${label}: asked elsewhere`);
}
// Deleting for good, or a lot at once, even there and even after "Always allow here".
const all = (where, kind = 'delete') => ({ skip: true, standing: [{ kind, ...placeOf(where) }] });
for (const risk of [
  { kind: 'delete', label: 'Delete permanently' }, { kind: 'delete', label: 'Delete forever' }, { kind: 'delete', label: 'Delete Immediately' },
  { kind: 'delete', label: 'Delete', near: 'Are you sure you want to permanently delete this message?' }, { kind: 'delete', label: 'Delete', near: 'This can’t be undone.' },
  { kind: 'delete', label: 'Delete', near: "You can't undo this" }, { kind: 'delete', label: 'Delete', near: 'This action cannot be undone' },
  { kind: 'delete', label: 'the selected item', key: 'shift+delete' }, { kind: 'delete', label: '', key: 'cmd+shift+delete' },
  { kind: 'delete', label: 'Delete account' }, { kind: 'delete', label: 'Delete all' }, { kind: 'delete', label: 'Delete this repository' },
  { kind: 'empty trash', label: 'Empty Trash' }, { kind: 'erase', label: 'Erase' }, { kind: 'wipe', label: 'Wipe' }, { kind: 'uninstall', label: 'Uninstall' },
]) {
  const { near, ...r } = risk;
  assert.deepEqual(standingYes({ risk: { ...r, where: { ...outlook, near } } }, all(outlook)), { yes: '', offer: null }, JSON.stringify(risk));
}
// Personal data and a whole Trash always ask, also with "Skip Allow prompts" on. Moving to the Trash is like deleting, in every language.
const mail = { app: 'Mail', bundle: 'com.apple.mail' };
for (const [kind, label] of [['share my contacts', 'Share my contacts'], ['empty', 'Empty'], ['vaciar la papelera', 'Vaciar la papelera']]) assert.deepEqual(standingYes({ risk: { kind, label, where: mail } }, all(mail)), { yes: '', offer: null }, label);
for (const label of ['Mover a la papelera', 'Mettre à la corbeille', 'In den Papierkorb verschieben']) assert.equal(why({ kind: label.toLowerCase(), label, where: mail }), 'kept', label);
assert.equal(standingKind({ kind: 'reenviar', label: 'Reenviar' }), 'send');
// Never without asking, and never with "Always allow here".
for (const [kind, label] of [['pay', 'Pay now'], ['buy', 'Buy'], ['transfer', 'Transfer'], ['password', 'Password'], ['card', 'CVV'], ['quit', ''], ['sign out', 'Sign out'], ['submit', 'Submit'], ['publish', 'Publish'],
  ['unsubscribe', 'Unsubscribe'], ['send', 'Send money'], ['send', 'Send $50'], ['send', 'Send payment'], ['close account', 'Close account'], ['constructor', 'x'], ['run', 'Setup']]) {
  for (const o of [all(gmail), all(gmail, 'send')]) assert.deepEqual(standingYes({ risk: { kind, label, where: gmail } }, o), { yes: '', offer: null }, `${kind}: ${label}`);
}

// Sending: asked, until "Always allow here", and then only right there.
const send = (where, o = on) => standingYes({ risk: { kind: 'send', label: 'Message Claude', where } }, o);
assert.equal(send(claude).yes, '');
assert.deepEqual(send(claude).offer, { kind: 'send', id: 'com.google.Chrome|chrome-extension://fcoeoabgfenejglbffodgkkbkcdhcgfn', name: 'the “Claude” extension in Google Chrome' });
const yes = { skip: false, standing: [send(claude).offer] };
assert.equal(send(claude, yes).yes, 'standing', 'also with Skip off: they picked it');
assert.equal(send(gmail, yes).yes, '', "a yes for the extension doesn't cover Gmail");
assert.equal(send(chrome(''), yes).yes, '', 'nor a place in the browser that is not known');
assert.equal(send(chrome('about:blank'), yes).offer, null);
assert.equal(send({ ...claude, bundle: 'com.brave.Browser', app: 'Brave Browser' }, yes).yes, '');
assert.equal(standingYes({ risk: { kind: 'delete', label: 'Delete chat', where: claude } }, yes).yes, '', 'sending only');
assert.equal(send(slack, all(slack, 'send')).yes, 'standing');
assert.equal(send({ ...slack, site: 'https://app.slack.com' }, all(slack, 'send')).yes, '', "an app's web part is a place of its own");

// A page can't pass for another one: only its address counts, never its title.
assert.equal(placeOf(chrome('https://mail.google.com.evil.example/x', { title: 'Gmail' })).name, 'mail.google.com.evil.example in Google Chrome');
assert.equal(placeOf(chrome('https://mail.google.com@evil.example/')), null);
assert.equal(why({ kind: 'delete', label: 'Delete', where: chrome('http://mail.google.com') }), '', 'not over http');
assert.equal(standingKind({ kind: 'Sеnd', label: 'x' }), 'send', 'read the way the risky words are');

// Asking: the answer "always" is kept only when it was offered.
{
  const shown = [], kept = [];
  let answer = 'always';
  const ask = askUnlessStanding({ ask: async (o) => { shown.push(o); return answer; }, skip: () => true, standing: () => kept, add: (s) => kept.push(s) });
  const q = (risk) => ({ placeholder: 'Send this message?', choices: ['Allow', "Don't allow"], always: true, risk });
  assert.equal(await ask(q({ kind: 'send', label: 'Send', where: claude })), 'yes');
  assert.equal(shown[0].more, ALWAYS); assert.match(shown[0].placeholder, /covers sending in the “Claude” extension in Google Chrome from now on/);
  assert.ok(!('risk' in shown[0]), 'the details stay here');
  assert.equal(await ask(q({ kind: 'send', label: 'Send', where: claude })), 'yes');
  assert.equal(shown.length, 1, 'not asked again');
  assert.equal(await ask(q({ kind: 'pay', label: 'Pay', where: claude })), null, 'never offered, so never a yes');
  assert.ok(!('more' in shown[1])); assert.equal(kept.length, 1);
  answer = null;
  assert.equal(await ask(q({ kind: 'send', label: 'Send', where: gmail })), null);
  assert.equal(await ask({ placeholder: 'Name?' }), null);
  const stopped = AbortSignal.abort();
  assert.equal(await ask({ pointer: true, placeholder: 'x' }, stopped), null, 'stopped: no yes by itself');
}

// What was saved is checked when it's read.
assert.deepEqual(cleanStanding([{ kind: 'send', id: 'a', name: 'A', x: 1 }, { kind: 'send', id: 'a', name: 'A' }, { kind: 'pay', id: 'a', name: 'A' }, null, { kind: 'delete', id: '', name: 'B' }]), [{ kind: 'send', id: 'a', name: 'A' }]);
assert.deepEqual(cleanStanding('x'), []);
// Languages in which "for good" isn't known: always asked, also where deleted things are kept.
for (const [kind, label] of [['usuń', 'Trwale usuń'], ['ลบ', 'ลบถาวร'], ['wyślij', 'Wyślij']]) {
  assert.deepEqual(standingYes({ risk: { kind, label, where: { app: 'Mail', bundle: 'com.apple.mail' } } }, { skip: true, standing: [] }), { yes: '', offer: null }, label);
}
console.log('standing yes tests: passed');
