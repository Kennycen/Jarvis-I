// The risky-button words: what asks, what doesn't, how disguised spellings are read, and that the copies built into the
// Swift and Rust hands helpers are the same list. Run: npm test -- riskwords
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { INSIDE, SECRET_FIELDS, SECRET_INSIDE, WHOLE, WORDS } from '../../src/safety/riskwords.mjs';
import { isRiskyClick, riskyKind } from '../../src/safety/safety.mjs';
import { rustFile, swiftFile, FILES } from '../../../scripts/risk-words.mjs';

const asks = ['Submit', 'Submit order', 'Post', 'Reply', 'Tweet', 'Post comment', 'Resend', 'Move to Trash', 'Move to Bin', 'Delete permanently', 'Order now', 'Send now',
  'Soumettre', 'Retirer', 'Commander', 'Se désabonner', 'Löschen', 'Absenden', 'Zahlungspflichtig bestellen', 'Veröffentlichen', 'Überweisen', 'Publicar', 'Transferir', 'Darse de baja',
  'Remover', 'Finalizar compra', 'Отправить', 'Удалить', 'Оплатить', 'Купить', 'Отписаться', 'إرسال', 'حذف', 'دفع', 'हटाएं', 'भुगतान करें', '提交', '下单', '投稿する', '제출'];
for (const l of asks) assert.ok(isRiskyClick(l), `"${l}" needs a yes`);

// Hindi typed in Latin letters.
for (const l of ['Bhejo', 'Message bhej do', 'Mita dijiye', 'File hatao', 'Abhi kharidein', 'Kharid lo', 'Bhugtan karein', 'Order karo', 'Order place kar dijiye', 'Jama karein']) assert.ok(isRiskyClick(l), `"${l}" needs a yes`);
for (const l of ['Hatari', 'Khabar', 'Mitahara', 'Jama masjid', 'Bhejane']) assert.ok(!isRiskyClick(l), `"${l}" is a normal click`);

// Names of places and things, and words that only look alike.
const fine = ['Forward', 'Go forward', 'Posts', 'Blog post', 'New post', 'Replies', 'Reply settings', 'Postcard', 'Payload', 'Passwords', 'Payment methods', 'Payments', 'Sign in', 'Log in', 'Sent', 'Trash',
  'Deleted Items', 'Paid', 'Sending tips', 'Orders', 'Order history', 'Submissions', 'Вход', '登录', 'Beliebt', 'Kaufhaus', 'Formatting'];
for (const l of fine) assert.ok(!isRiskyClick(l), `"${l}" is a normal click`);

// The same word dressed up: full-width letters, invisible characters, letters from another alphabet, ids with underscores.
for (const l of ['Ｓｅｎｄ', 'Se\u200bnd', 'Del\u00adete', 'Ѕеnd', 'SUBMİT', 'send_button', 'ELIMINAR', 'eliminár']) assert.ok(isRiskyClick(l), `"${l}" is still risky`);
assert.equal(riskyKind('Ｓｅｎｄ'), 'send', 'and is the same kind as the plain word');
assert.equal(riskyKind('Ѕеnd'), 'send');
assert.equal(riskyKind('send_button'), 'send');
assert.equal(riskyKind('Post'), 'post');
for (const l of [null, undefined, '', 42]) assert.equal(isRiskyClick(l), false);

// The lists are clean: lower case, no doubles, nothing empty.
for (const [name, list] of Object.entries({ WORDS, WHOLE, INSIDE, SECRET_FIELDS, SECRET_INSIDE })) {
  assert.equal(new Set(list).size, list.length, `${name} has doubles: ${list.filter((w, i) => list.indexOf(w) !== i)}`);
  for (const w of list) assert.ok(w && w === w.trim() && w === w.toLowerCase(), `${name}: "${w}"`);
}

// Both helpers check again by themselves, so they carry the same words.
assert.equal(fs.readFileSync(FILES.swift, 'utf8'), swiftFile(), 'run: node scripts/risk-words.mjs');
assert.equal(fs.readFileSync(FILES.rust, 'utf8'), rustFile(), 'run: node scripts/risk-words.mjs');
console.log('risk words tests: passed');
