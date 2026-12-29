// The risky-button words: what asks, what doesn't, how disguised spellings are read, and that the copies built into the
// Swift and Rust hands helpers are the same list. Run: npm test -- riskwords
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { BINS, INSIDE, RUNS, SECRET_FIELDS, SECRET_INSIDE, SHARES, WHOLE, WORDS, isShare } from '../../src/safety/riskwords.mjs';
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

// Languages the list didn't know (Freefall's pull requests #3552, #2787, #3028, #3040 and #2877), and losing unsaved work (#2821).
for (const l of ['Usuń', 'Wyślij', 'Zapłać', 'Kup teraz', 'Sil', 'Gönder', 'Satın al', 'Smazat', 'Odeslat', 'Odstrániť', 'Șterge', 'Trimite', 'Xóa', 'Gửi', 'Thanh toán', 'Törlés', 'Küldés', 'Skicka', 'Ta bort', 'Slet', 'Slett', 'Køb',
  'Poista', 'Lähetä', 'Διαγραφή', 'Αποστολή', 'Видалити', 'Надіслати', 'מחק', 'שלח', 'שלם', 'মুছুন', 'পাঠান', 'ลบ', 'ส่ง', 'ชำระเงิน', 'پرداخت', '抹掉所有内容', '移到废纸篓', '清倒废纸篓', '回复', '转发', '取消订单', '汇款',
  'Contratar', 'Confirmar transferencia', "Don't Save", 'Don’t Save', 'Do not save', 'Close without saving', 'Shut Down', 'Restart Now']) assert.ok(isRiskyClick(l), `"${l}" needs a yes`);
for (const l of ['Zapisz', 'Anuluj', 'Kaydet', 'Avbryt', 'Zrušit', 'GUI settings', 'Ode to Joy', 'Transferencias', 'Contratos', '废纸篓', '3 条回复内容', 'Save', "Don't show again", 'Restart', 'Forward']) assert.ok(!isRiskyClick(l), `"${l}" is a normal click`);

// Handing over personal data, and emptying a Trash. Buttons every job application or photo app has stay ordinary.
for (const l of ['Share my contacts', 'Upload your contacts', 'Share live location', 'Allow access to your contacts', 'Give access to photos', 'Share your phone number', 'Compartir ubicación', 'Kontakte hochladen',
  'Empty', 'Empty (3)', 'Vider', 'Leeren', 'Reenviar', 'Mover a la papelera', 'In den Papierkorb verschieben']) assert.ok(isRiskyClick(l), `"${l}" needs a yes`);
for (const l of ['Share', 'Share screen', 'Share photos', 'Upload files', 'Upload documents', 'Upload your resume', 'Contacts', 'Location', 'Allow', 'Sync contacts', 'Empty cart', 'Papelera', 'Trash', 'Forward'])
  assert.ok(!isRiskyClick(l), `"${l}" is a normal click`);
assert.ok(isShare(riskyKind('Share my contacts')) && isShare('compartir ubicacion') && !isShare('send') && !isShare(null));

// The same word dressed up: full-width letters, invisible characters, letters from another alphabet, ids with underscores.
for (const l of ['Ｓｅｎｄ', 'Se\u200bnd', 'Del\u00adete', 'Ѕеnd', 'SUBMİT', 'send_button', 'ELIMINAR', 'eliminár']) assert.ok(isRiskyClick(l), `"${l}" is still risky`);
assert.equal(riskyKind('Ｓｅｎｄ'), 'send', 'and is the same kind as the plain word');
assert.equal(riskyKind('Ѕеnd'), 'send');
assert.equal(riskyKind('send_button'), 'send');
assert.equal(riskyKind('Post'), 'post');
for (const l of [null, undefined, '', 42]) assert.equal(isRiskyClick(l), false);

// The lists are clean: lower case, no doubles, nothing empty.
for (const [name, list] of Object.entries({ WORDS, WHOLE, INSIDE, SECRET_FIELDS, SECRET_INSIDE, SHARES, BINS, RUNS })) {
  assert.equal(new Set(list).size, list.length, `${name} has doubles: ${list.filter((w, i) => list.indexOf(w) !== i)}`);
  for (const w of list) assert.ok(w && w === w.trim() && w === w.toLowerCase(), `${name}: "${w}"`);
}

// Both helpers check again by themselves, so they carry the same words.
assert.equal(fs.readFileSync(FILES.swift, 'utf8'), swiftFile(), 'run: node scripts/risk-words.mjs');
assert.equal(fs.readFileSync(FILES.rust, 'utf8'), rustFile(), 'run: node scripts/risk-words.mjs');
console.log('risk words tests: passed');
