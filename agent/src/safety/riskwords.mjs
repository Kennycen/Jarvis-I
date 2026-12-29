// @ts-check
// The words on a button that mean "this can't be undone": deleting, paying, sending, signing out. One list for the
// agent and both hands helpers: after a change run `node scripts/risk-words.mjs`, which writes the Swift and Rust copies.
//
// Action words only. Names of places ("Payments", "Passwords", "Sent") and signing in stay out: typing a password asks
// by itself, whatever the button says. A word too many costs one question; a word too few can cost a file.
//
// The words for more languages, and for losing unsaved work, follow Freefall's pull requests #3552, #2787, #3028, #3040, #2877 and #2821.
// Many of the words and the way disguised spellings are read come from Freefall's src/freefall/decide/local.py
// (https://github.com/walidboulanouar/freefall), under this licence:
//
// MIT License. Copyright (c) 2026 Freefall contributors
// Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
// documentation files (the "Software"), to deal in the Software without restriction, including without limitation the
// rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit
// persons to whom the Software is furnished to do so, subject to the following conditions: The above copyright notice and
// this permission notice shall be included in all copies or substantial portions of the Software.
// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE
// WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
// COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR
// OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

/** "{a,b} c" → ["a c", "b c"]; an empty choice drops its space. @param {string} s @returns {string[]} */
function each(s) {
  const m = /\{([^}]*)\}/.exec(s);
  if (!m) return [s.replace(/\s+/g, ' ').trim()];
  return m[1].split(',').flatMap((x) => each(s.slice(0, m.index) + x + s.slice(m.index + m[0].length)));
}
/** The words as `readings` gives a label: NFKC writes some Thai vowels as two signs. @param {string} text */
const list = (text) => [...new Set(text.normalize('NFKC').split('|').map((w) => w.trim()).filter(Boolean).flatMap(each))];

/** Buttons that hand over personal data. The idea is Freefall's. They name what goes: a plain "Share" only opens a menu, and
 *  "Upload documents" is in every job application. */
export const SHARES = list(`
  {share,upload} {,my,your,all my,all your} {contacts,contact list,address book}|share {,my,your} {location,live location,current location,precise location,calendar}|
  share {my,your} {phone number,email address,personal data,personal information,personal details,health data}|
  {allow,give,grant} access to {,my,your,all my,all your} {contacts,contact list,address book,location,photos,files,documents,calendar,calendars}|{allow,give,grant} {contacts,location,photos,calendar} access|
  compartir {,mis,tus} contactos|compartir {,mi,tu} ubicación|partager {,mes,vos} contacts|partager {,ma,votre} position|kontakte {teilen,hochladen}|standort teilen|compartilhar {,meus,seus} contatos|condividi {,i miei} contatti`);
/** Risky as whole words anywhere in a label. */
export const WORDS = [...SHARES, ...list(`
  delete|remove|erase|destroy|wipe|reset|deactivate|uninstall|discard|format|revoke|empty {,the }trash|empty {,the }bin|move to {,the }trash|move to {,the }bin|drop table|
  close {,my ,your }account|cancel {,my ,your ,the }{subscription,plan,membership,account,order}|unsubscribe|
  pay|purchase|buy|checkout|check out|order now|place {,the ,your ,an }order|confirm {payment,order,purchase,transfer}|transfer|withdraw|
  send|resend|submit|publish|post {now,comment,reply,it,all}|sign out|log out|logout|
  eliminar|elimina|borrar|borra|suprimir|pagar|paga|comprar|compra ahora|realizar pedido|enviar|envía|mandar|publicar|publica|transferir|transfiere|cerrar sesión|darse de baja|darme de baja|cancelar {,la }suscripción|
  supprimer|supprime|effacer|efface|retirer|payer|acheter|achète|commander|valider la commande|envoyer|envoie|soumettre|publier|publie|transférer|se déconnecter|déconnexion|désabonner|désinscrire|
  löschen|lösche|entfernen|entferne|bezahlen|bezahle|zahlen|kaufen|kaufe|bestellen|senden|sende|absenden|abschicken|versenden|verschicken|einreichen|veröffentlichen|überweisen|abmelden|abbestellen|
  excluir|apagar|remover|finalizar compra|compre agora|pague agora|cancelar inscrição|terminar sessão|encerrar sessão|
  cancella|rimuovi|acquista|invia|pubblica|esci|
  verwijderen|betalen|kopen|verzenden|versturen|uitloggen|afmelden|
  padam|hapus|bayar|beli|hantar|kirim|log keluar|nyahlanggan|
  отправить|отправь|отправьте|удалить|удали|удалите|стереть|купить|купите|оплатить|оплатите|заказать|оформить заказ|опубликовать|перевести|отписаться|отпишитесь|выйти|
  {bhejo,bhejiye,bhejein,bhejen,bhejna,bhejdo,bhejde}|bhej {do,de,dena,dijiye,dein,den}|{mitao,mitaiye,mitayein,mitana}|{mita,mitaa} {do,de,dena,dijiye,dein,den}|
  {hatao,hataiye,hatayein,hatana}|{hata,hataa} {do,de,dena,dijiye,dein,den}|{kharido,kharidiye,kharidein,khariden,kharidna,khareedo,khareediye,khareedein,khareeden,khareedna}|
  {kharid,khareed} {lo,lijiye,len,lein,do,dijiye,dein}|{bhugtan,bhugtaan}|order {,place }{karo,kardo,karein,karen,kijiye,karna,kar do,kar dena,kar dijiye,kar dein,kar den}|
  jama {karo,kardo,karein,karen,kijiye,kar do,kar dijiye,kar dein,kar den}|
  reenviar|mover a la papelera|{déplacer vers,mettre à} la corbeille|in den papierkorb {verschieben,legen}|mover para {a lixeira,o lixo}|sposta nel cestino|
  contratar|{confirmar,realizar,hacer} {,la ,una }transferencia|
  usuń|skasuj|wyślij|zapłać|kup|kup teraz|zamów|opublikuj|przelej|wyloguj|smazat|odstranit|odeslat|zaplatit|koupit|zmazať|odstrániť|odoslať|zaplatiť|kúpiť|
  sil|gönder|satın al|ödeme yap|şimdi öde|yayınla|çıkış yap|șterge|trimite|plătește|cumpără|törlés|küldés|fizetés|megveszem|megrendelés|
  ta bort|radera|skicka|betala|köp|publicera|slet|slett|fjern|køb|kjøp|betal|poista|lähetä|maksa|osta|
  διαγραφή|κατάργηση|αποστολή|πληρωμή|αγορά|видалити|надіслати|відправити|сплатити|оплатити|купити|опублікувати|
  xóa|gửi {đi,tin nhắn,email}|thanh toán|mua ngay|đặt hàng|מחק|מחיקה|הסר|שלח|שליחה|שלם|קנה|פרסם|
  {don't,don’t,do not} save|{close,exit,quit,leave} without saving|shut down|shut down now|restart now|
  vaciar {,la }papelera|vider la corbeille|papierkorb {leeren,entleeren}|esvaziar {,a }lixeira|svuota {,il }cestino`)];

/** Risky only when they are the whole label: "Post" posts, "Blog post" is a thing; "Empty" in the Trash window empties it. */
export const WHOLE = list('post|reply|tweet|order|répondre|antworten|responder|empty|empty now|empty all|empty folder|vaciar|vider|leeren|entleeren|esvaziar|svuota|öde|gửi|mua|回复|回覆|转发|轉發|格式化');

/** Languages that don't put spaces round words: risky anywhere in the label. */
export const INSIDE = list(`
  أرسل|ارسل|إرسال|ارسال|احذف|حذف|امسح|إزالة|ازالة|اشتر|شراء|ادفع|دفع|انشر|نشر|تحويل الأموال|تحويل الاموال|تحويل المبلغ|إلغاء الاشتراك|الغاء الاشتراك|تسجيل الخروج|
  پرداخت|خرید|মুছুন|মুছে ফেলুন|পাঠান|কিনুন|পরিশোধ করুন|ลบ|ส่ง|ซื้อ|ชำระเงิน|โอนเงิน|เผยแพร่|
  भेज|हटा|मिटा|डिलीट|खरीद|भुगतान|सबमिट|जमा करें|सदस्यता रद्द|अनसब्सक्राइब|ऑर्डर करें|लॉग आउट|साइन आउट|
  抹掉|移到废纸篓|移至废纸篓|清倒废纸篓|取消订单|取消訂單|电汇|汇款|匯款|发表|發表|
  删除|刪除|移除|清空|支付|付款|购买|購買|下单|发送|發送|发布|發佈|提交|转账|轉帳|退订|取消订阅|取消訂閱|退出登录|登出|注销|
  削除|消去|支払|購入|注文する|注文を確定|注文確定|送信|送金|投稿|提出|配信停止|購読解除|登録解除|ログアウト|退会|ゴミ箱を空に|
  삭제|제거|결제|구매|구입|주문하|주문 확정|전송|보내기|게시|송금|제출|구독 취소|구독취소|수신 거부|탈퇴|로그아웃|휴지통 비우기`);

/** Names of the place deleted things go: dropping something there deletes it. The whole label. */
export const BINS = list('trash|trash can|bin|recycle bin|wastebasket|deleted items|papelera|corbeille|papierkorb|lixeira|lixo|cestino|prullenbak|корзина|ゴミ箱|废纸篓|垃圾桶|휴지통');
/** Endings of files that run when they are opened (safety.mjs checkOpen, and a double click in the Finder). */
export const RUNS = list('app|command|sh|bash|zsh|tool|terminal|scpt|scptd|applescript|workflow|action|pkg|mpkg|dmg|jar|py|rb|pl|js|mjs|exe|bat|cmd|ps1|shortcut|mobileconfig|kext|plugin|prefpane|saver|desktop|appimage|deb|rpm|run|flatpakref|flatpak|snap');

/** Fields for a card, a bank account or a code that proves who you are: typing there always asks. Whole words, as WORDS. */
export const SECRET_FIELDS = list(`
  {card,credit card,debit card} number|cardnumber|{credit,debit,bank} card|cvv|cvv2|cvc|cvc2|csc|{security,card} code|iban|routing number|account number|sort code|
  verification code|{one-time,one time} {code,password,passcode}|otp|2fa|two-factor|{authentication,authorization} code|pin {code,number}|{seed,recovery} phrase|{api,secret,private} key|
  kartennummer|prüfziffer|bestätigungscode|{numéro de,numéro de la} carte|cryptogramme|code de vérification|{número de,número de la} tarjeta|código de {seguridad,verificación}|número do cartão|
  código de {segurança,verificação}|numero {,della }carta|codice di {sicurezza,verifica}|kaartnummer|numer karty|номер карты|код подтверждения`);
/** The same for languages that don't put spaces round words. */
export const SECRET_INSIDE = list('رقم البطاقة|رمز التحقق|कार्ड नंबर|सत्यापन कोड|卡号|卡號|安全码|安全碼|验证码|驗證碼|カード番号|セキュリティコード|認証コード|確認コード|카드번호|카드 번호|보안 코드|인증번호|인증 코드');

// Characters nobody sees that an app or page can put inside a word.
const INVISIBLE = /[\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u206f\u3164\ufe00-\ufe0f\ufeff\uffa0]/g;
/** Letters of other alphabets drawn like Latin ones: "Ѕеnd" with a Cyrillic Ѕ and е reads as Send. */
export const LOOKALIKES = /** @type {Record<string, string>} */ (Object.fromEntries([...'авеіїјкмнорстухѕԁԛԝһӏαβεηικνορτυχϲϳ'].map((c, i) => [c, [...'abeiijkmhopctyxsdqwhlabenikvoptuxcj'][i]])));

/** A label the ways a person could read it: as it is, without accents, and both with lookalike letters as Latin ones.
 *  @param {unknown} label @returns {string[]} */
export function readings(label) {
  const plain = String(label ?? '').normalize('NFKC').replace(INVISIBLE, '').toLowerCase().replace(/[_\s]+/g, ' ').trim();
  const bare = plain.normalize('NFD').replace(/\p{Mn}/gu, '').normalize('NFC');
  const latin = (/** @type {string} */ t) => [...t].map((c) => (Object.hasOwn(LOOKALIKES, c) ? LOOKALIKES[c] : c)).join('');
  return [...new Set([plain, bare, latin(plain), latin(bare)])];
}

const bareOf = (/** @type {string} */ w) => w.normalize('NFD').replace(/\p{Mn}/gu, '').normalize('NFC');
const ESC = (/** @type {string} */ w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const RISKY = new RegExp(`(?<!\\p{L})(${[...new Set([...WORDS, ...WORDS.map(bareOf)])].map(ESC).join('|')})(?!\\p{L})|${INSIDE.map(ESC).join('|')}`, 'u');
const ALONE = new Set([...WHOLE, ...WHOLE.map(bareOf)]);

/** The risky word in a label ("Delete post" → "delete"), or null. @param {unknown} label @returns {string | null} */
export function riskyWord(label) {
  for (const t of readings(label)) {
    const m = RISKY.exec(t);
    if (m) return m[1] ?? m[0];
    const alone = t.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '');
    if (ALONE.has(alone)) return alone;
  }
  return null;
}

const SHARED = new Set(SHARES.flatMap((w) => [w, bareOf(w)]));
/** Whether a risky word (riskyWord) is about handing over personal data. @param {unknown} kind */
export const isShare = (kind) => SHARED.has(String(kind));
