// @ts-check
// Which questions a risky step can go without: what the owner agreed to once and for all
// (docs/HANDOFF.md, "What the owner decided"), and what the user picked "Always allow here" for. The hands helper still stops at
// every such step and says where it is; this only decides whether that needs asking. Not sure means ask.
//
// With "Skip Allow prompts" on, these aren't asked: using the pointer, closing a window or tab, and deleting or
// discarding in a mail, notes or files app that keeps what was deleted. Always asked: paying, passwords, card details,
// quitting, signing out, and deleting for good.
import { readings } from './riskwords.mjs';

/** Where a step is, as the hands helper read it. site: the web page's or extension's origin. browser: many sites share this
 *  app, so without a site it can't be told where. near: the words of the dialog the button is in.
 *  @typedef {{ app?: string, bundle?: string, site?: string, title?: string, browser?: boolean, near?: string }} Where
 *  @typedef {{ kind: string, label?: string, key?: string, where?: Where | null }} Risk
 *  @typedef {{ kind: 'send' | 'delete', id: string, name: string }} Standing  one "Always allow here" */

const set = (/** @type {string} */ s) => new Set(s.split('|').flatMap(readings));
// The risky words (riskwords.mjs) that send a message, and those that delete one thing. Submitting, publishing,
// paying, signing out and wiping are in neither, so they always ask.
const SEND = set(`send|resend|reply|tweet|post|post now|post comment|post reply|post it|enviar|envía|mandar|reenviar|responder|envoyer|envoie|répondre|senden|sende|absenden|abschicken|versenden|verschicken|antworten|
invia|verzenden|versturen|hantar|kirim|отправить|отправь|отправьте|أرسل|ارسل|إرسال|ارسال|भेज|发送|發送|送信|전송|보내기`.replace(/\n/g, ''));
const DELETE = set(`delete|remove|discard|move to trash|move to the trash|move to bin|move to the bin|eliminar|elimina|borrar|borra|suprimir|supprimer|supprime|effacer|efface|löschen|lösche|entfernen|entferne|
excluir|apagar|remover|cancella|rimuovi|verwijderen|padam|hapus|удалить|удали|удалите|احذف|حذف|हटा|मिटा|डिलीट|删除|刪除|移除|削除|삭제|제거|
mover a la papelera|déplacer vers la corbeille|mettre à la corbeille|in den papierkorb verschieben|in den papierkorb legen|mover para a lixeira|mover para o lixo|sposta nel cestino`.replace(/\n/g, ''));

// Gone for good, or far more than one thing.
const FOREVER = /permanent|définitiv|endgültig|definitiv|para siempre|forever|immediately|irrevers|unrecover|(can.?t|cannot|can not|won.?t be able to) (be )?(undo|undone|recover|restore|get)|永久|彻底|徹底|完全に|元に戻せ|영구/iu;
const BIG = /(?<!\p{L})(accounts?|konto|cuenta|compte|conta|workspace|organi[sz]ation|repositor(y|ies)|repo|database|project|server|bucket|domain|mailbox|everything|all|alles|todo|tout|tutto)(?!\p{L})|账户|帳戶|アカウント|계정/iu;
const MONEY = /(?<!\p{L})(pay|payments?|money|cash|funds?|transfers?|wire|zelle|venmo|bitcoin|btc|eth|usdc|crypto|gift cards?|donat(e|ion)|orders?|dinero|argent|geld|dinheiro)(?!\p{L})|[$€£¥₹₩]/iu;

// Where something deleted can be got back: the app keeps it in Deleted Items, a bin or "Recently Deleted".
const KEEPS_APPS = new Set(['com.microsoft.Outlook', 'com.apple.mail', 'com.apple.Notes', 'com.apple.finder']);
const KEEPS_SITES = new Set(['https://mail.google.com', 'https://outlook.live.com', 'https://outlook.office.com', 'https://outlook.office365.com', 'https://outlook.cloud.microsoft', 'https://mail.yahoo.com']);

/** @param {unknown} s */
const one = (s, n = 80) => (typeof s === 'string' ? s.replace(/[\s\p{Cc}]+/gu, ' ').trim().slice(0, n) : '');
/** @param {string} kind @param {Set<string>} words */
const isKind = (kind, words) => readings(kind).some((k) => words.has(k));

/** A site's origin, or '' for one that says nothing about where it is (about:blank, a file). @param {unknown} site */
function origin(site) {
  const m = /^(https?|chrome-extension|moz-extension|safari-web-extension):\/\/([^/?#\s@]+)(?=[/?#]|$)/i.exec(typeof site === 'string' ? site : '');
  return m ? `${m[1]}://${m[2]}`.toLowerCase() : '';
}
/** What a yes for good is kept under: the app, and in a browser the site too. null when that isn't known. @param {Where | null | undefined} where */
export function placeOf(where) {
  const bundle = one(where?.bundle, 200), app = one(where?.app), site = origin(where?.site);
  if (!bundle || !app || (where?.browser && !site)) return null;
  // An extension's address is only a code, so its own title says which one; a web page is named by its address, never its title.
  const name = !site ? app : /^https?:/.test(site) ? `${site.replace(/^https?:\/\//, '')} in ${app}` : `the ${one(where?.title, 40) ? `“${one(where?.title, 40)}” ` : ''}extension in ${app}`;
  return { id: site ? `${bundle}|${site}` : bundle, name };
}

/** What kind of yes for good this could get: sending, or deleting one thing. null: always asked. @param {Risk} risk @returns {'send' | 'delete' | null} */
export function standingKind({ kind, label = '', key = '', where }) {
  if (isKind(kind, SEND)) return MONEY.test(label) ? null : 'send';
  if (!isKind(kind, DELETE)) return null;
  // Shift+Delete deletes for good in Outlook; with no name (emptying the Trash) it can't be told what goes.
  if (!label.trim() || /shift|opt|alt/i.test(key)) return null;
  return FOREVER.test(`${label} ${where?.near ?? ''}`) || BIG.test(label) ? null : 'delete';
}

/** Whether a question can go without being asked, and what "Always allow here" would cover if not.
 *  @param {{ risk?: Risk, pointer?: boolean }} q @param {{ skip: boolean, standing: Standing[] }} o
 *  @returns {{ yes: '' | 'pointer' | 'close' | 'kept' | 'standing', offer: Standing | null }} */
export function standingYes({ risk, pointer }, { skip, standing }) {
  const no = { yes: /** @type {''} */ (''), offer: null };
  if (pointer) return skip ? { yes: 'pointer', offer: null } : no;
  if (!risk) return no;
  if (risk.kind === 'close') return skip ? { yes: 'close', offer: null } : no;
  const kind = standingKind(risk), place = placeOf(risk.where);
  if (!kind || !place) return no;
  if (standing.some((s) => s.kind === kind && s.id === place.id)) return { yes: 'standing', offer: null };
  const site = origin(risk.where?.site);
  if (skip && kind === 'delete' && (site ? KEEPS_SITES.has(site) : KEEPS_APPS.has(String(risk.where?.bundle)))) return { yes: 'kept', offer: null };
  return { yes: '', offer: { kind, ...place } };
}

export const ALWAYS = 'Always allow here';
/** What that button covers, after the question. @param {Standing} s */
export const alwaysNote = (s) => ` “${ALWAYS}” covers ${s.kind === 'send' ? 'sending' : 'deleting'} in ${s.name} from now on.`;

/** The saved ones, as they may be used. @param {unknown} list @returns {Standing[]} each once, at most 50 */
export function cleanStanding(list) {
  /** @type {Standing[]} */
  const out = [];
  for (const s of Array.isArray(list) ? list : []) {
    if (!s || !['send', 'delete'].includes(s.kind) || !one(s.id, 300) || !one(s.name, 160) || out.some((x) => x.kind === s.kind && x.id === s.id)) continue;
    out.push({ kind: s.kind, id: one(s.id, 300), name: one(s.name, 160) });
  }
  return out.slice(-50);
}

/** Puts the above in front of a way of asking. `asks` gets the question without what is only for this.
 *  @param {{ ask: (opts: any, signal?: AbortSignal) => Promise<string | null>, skip: () => boolean, standing: () => Standing[], add: (s: Standing) => void, log?: (why: string) => void }} o */
export function askUnlessStanding({ ask, skip, standing, add, log = () => {} }) {
  return async (/** @type {any} */ opts, /** @type {AbortSignal | undefined} */ signal) => {
    const { risk, pointer, ...plain } = opts ?? {};
    if (signal?.aborted) return null;
    const { yes, offer } = standingYes({ risk, pointer }, { skip: skip(), standing: standing() });
    if (yes) { log(yes); return 'yes'; }
    const answer = await ask(offer ? { ...plain, placeholder: plain.placeholder + alwaysNote(offer), more: ALWAYS } : plain, signal);
    if (answer !== 'always') return answer;
    if (!offer) return null;
    add(offer);
    return 'yes';
  };
}
