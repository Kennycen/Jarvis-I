// @ts-check
// Which live cameras fit what they asked, a good mix for "around the world", and what a search or a channel's feed gives.
// Everything here is plain text work; desk.mjs does the asking.
import { parseVideo } from '../skills/builtin/youtube.mjs';

/** @typedef {import('./list.mjs').Cam} Cam @typedef {import('./channels.mjs').Operator} Operator
 *  @typedef {{ place?: string, country?: string, kind?: string }} Wanted */

const plain = (/** @type {unknown} */ s) => String(s ?? '').normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase();
const words = (/** @type {unknown} */ s) => /** @type {string[]} */ (plain(s).match(/[\p{L}\p{N}]+/gu) ?? []);
// Words that say what kind of thing it is, not where.
const LOOSE = new Set('the a an of in at on near and from live cam cams camera cameras webcam view beach city town street downtown area'.split(' '));
const telling = (/** @type {unknown} */ s) => { const all = words(s), some = all.filter((w) => !LOOSE.has(w)); return some.length ? some : all; };

/** @type {Record<string, string>} */
const ALSO = { us: 'united states', usa: 'united states', america: 'united states', 'united states of america': 'united states', uk: 'united kingdom', england: 'united kingdom', scotland: 'united kingdom', wales: 'united kingdom',
  britain: 'united kingdom', 'great britain': 'united kingdom', korea: 'south korea', 'st maarten': 'sint maarten', 'saint martin': 'sint maarten', holland: 'netherlands' };
const land = (/** @type {unknown} */ s) => { const c = words(s).filter((w) => w !== 'the').join(' '); return ALSO[c] ?? c; };
const hasAll = (/** @type {string[]} */ need, /** @type {string[]} */ have) => need.every((w) => have.includes(w));

/** The cameras of a list that fit, best first. @param {Cam[]} cams @param {Wanted} w @returns {Cam[]} */
export function matching(cams, { place, country, kind }) {
  const need = telling(place), said = words(place).filter((w) => !['the', 'a', 'in', 'of', 'at'].includes(w)), where = land(country), asLand = place ? land(place) : '';
  return cams.flatMap((c) => {
    if (kind && c.kind !== kind) return [];
    if (where && land(c.country) !== where) return [];
    if (!place) return [{ c, score: 0 }];
    if (asLand && land(c.country) === asLand) return [{ c, score: 1 }];
    const at = words(c.place), all = [...at, ...words(c.name)];
    if (!hasAll(need, [...all, ...words(c.country)])) return [];
    return [{ c, score: (hasAll(said, all) ? 4 : 0) + (hasAll(need, at) ? 2 : 0) }];
  }).sort((x, y) => y.score - x.score).map((x) => x.c);
}

/** What there is instead of a place without a camera (or without another one): others in its city, and others in its country. @param {Cam[]} cams @param {Wanted} w @returns {{ city: Cam[], country: Cam[] }} */
export function nearby(cams, { place, country, kind }) {
  const same = new Set(matching(cams, { place, country, kind })), here = matching(cams, { place, country }), town = (/** @type {Cam} */ c) => words(c.place.split(',')[0]), said = words(place);
  const towns = new Set(place && land(place) !== land(here[0]?.country) ? here.map((c) => town(c).join(' ')).filter(Boolean) : []), lands = new Set([...here.map((c) => c.country), country, place].map(land).filter(Boolean));
  const left = cams.filter((c) => !same.has(c) && (!country || land(c.country) === land(country)));
  const city = left.filter((c) => { const t = town(c); return t.length > 0 && (towns.has(t.join(' ')) || hasAll(t, said)); });
  return { city, country: left.filter((c) => !city.includes(c) && lands.has(land(c.country))) };
}

/** Whether someone who runs cameras may have one in that country. @param {Operator} op @param {Wanted} w */
export const mayHave = (op, { country }) => !op.country || !country || land(op.country) === land(country);

/** Whether a stream of someone who runs cameras is of that place, by its title. All the words must be there, unless all their cameras are in that place. @param {string} title @param {Operator} op @param {Wanted} w */
export function theirs(title, op, { place, country }) {
  if (!mayHave(op, { country })) return false;
  if (op.country && land(op.country) === land(place || country)) return true;
  return hasAll(telling(String(place || country).split(',')[0]), words(`${title} ${op.place ?? ''}`));
}

/** Whether there is little to see now: a beach or a landscape at night. A city has its lights, and animals come to drink. @param {Cam} c @param {number} at */
export function dark({ kind, tz, night }, at) {
  if (night || !tz || (kind !== 'beach' && kind !== 'nature')) return false;
  const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', hourCycle: 'h23' }).format(at));
  return h < 7 || h >= 18;
}

/** Shuffled, and from another country each time for as long as there are. The ones in the dark come last. @param {Cam[]} cams @param {() => number} rnd @param {number} at @returns {Cam[]} */
export function mixed(cams, rnd, at) {
  const all = [...cams];
  for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
  const last = new Map(all.map((c) => [c, dark(c, at)]));
  all.sort((x, y) => Number(last.get(x)) - Number(last.get(y)));
  /** @type {Map<string, Cam[]>} */
  const by = new Map();
  for (const c of all) { const k = c.country || c.place || c.id; by.set(k, [...(by.get(k) ?? []), c]); }
  /** @type {Cam[]} */
  const out = [];
  for (let n = 0; out.length < all.length; n++) for (const l of by.values()) if (l[n]) out.push(l[n]);
  return out;
}

/** The video a link is of, or null when it isn't one on YouTube. @param {unknown} link */
export const linkId = (link) => parseVideo(String(link ?? ''))?.id ?? null;

/** The YouTube videos named in what a search found, and the channels and playlists. @param {string} text */
export function idsIn(text) {
  /** @type {string[]} */
  const links = String(text).match(/https?:\/\/[^\s)\]>"']+/g) ?? [];
  const videos = links.map(linkId).filter((v) => v !== null);
  const channels = links.map((l) => /^https?:\/\/(?:www\.|m\.)?youtube\.com\/channel\/(UC[\w-]{22})(?:[/?#]|$)/.exec(l)?.[1] ?? '').filter(Boolean);
  const lists = links.map((l) => /^https?:\/\/(?:www\.|m\.)?youtube\.com\/[^#]*[?&]list=(PL[\w-]{10,60})/.exec(l)?.[1] ?? '').filter(Boolean);
  return { videos: [...new Set(videos)], channels: [...new Set([...channels, ...lists])] };
}

const LIVE = /\blive\b|\bcams?\b|\bcamera\b|webcam|livestream|en vivo|ao vivo|en direct|dal vivo|na żywo|canlı|прям|онлайн|ライブ|生配信|實況|即時|直播|실시간|라이브|مباشر/i;
const NOT = /\bwalk(?:s|ing|through)?\b|\bdrive\b|\bdriving\b|\bnews\b|breaking|#shorts?\b|episode|time.?lapse|highlights?|\bmusic\b|lo-?fi|\bradio\b|(?<!instant )\breplay\b|recorded|archive|expired|\btour\b|game ?play|simulator|podcast|concert|compilation|\bvlog\b|trailer/i;
/** Whether a title sounds like a live camera of what they asked for. A name in another script is let through: the search found it for that
 *  place. The player has the last word on whether it's live. @param {string} title @param {Wanted} w */
export function looksLive(title, { place, country }) {
  if (!LIVE.test(title) || NOT.test(title)) return false;
  const need = telling(place || country), have = words(title);
  return !need.length || need.some((w) => have.includes(w)) || /[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u.test(title);
}

/** A short name out of a title. @param {string} title */
export function nameOf(title) {
  const parts = String(title).replace(/[\p{Cc}\p{Cf}]+/gu, ' ').replace(/\p{Extended_Pictographic}|\p{Regional_Indicator}|\uFE0F/gu, ' ').split(/[|｜【】[\]•·–—]+|\s-\s/).map((p) => p.replace(/\s+/g, ' ').trim().replace(/^[:,\-\s]+|[:,\-\s]+$/g, ''));
  const name = parts.find((p) => /[\p{L}\p{N}]/u.test(p) && !/^(?:live|ライブ|24\/7 live|live now|live ?stream|live ?cam|live webcam|webcam)$/i.test(p)) ?? 'Live camera';
  return name.length <= 60 ? name : `${name.slice(0, 59).trimEnd()}…`;
}

/** @type {Record<string, string>} */
const MARKS = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", '#39': "'" };
/** The streams in a channel's feed, by title. YouTube makes these feeds for other programs to read. @param {string} xml @returns {{ id: string, title: string }[]} */
export function feedCams(xml) {
  return [...String(xml).matchAll(/<entry\b[^>]*>([\s\S]*?)<\/entry>/g)].flatMap(([, e]) => {
    const id = /<yt:videoId>([\w-]{11})<\/yt:videoId>/.exec(e)?.[1], title = (/<title>([^<]*)<\/title>/.exec(e)?.[1] ?? '').replace(/&(amp|lt|gt|quot|apos|#39);/g, (_, n) => MARKS[n]);
    return id && looksLive(title, {}) ? [{ id, title }] : [];
  });
}
