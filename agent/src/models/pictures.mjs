// @ts-check
// A picture made by an AI service from a description, with the user's own OpenAI or Google (Gemini) API key. It costs a few cents, so
// make_file asks before every one. Only the description is sent. Docs: OpenAI's image generation guide (POST /v1/images/generations)
// and Google's Interactions API; Google's free keys can't make pictures.
import { OPENAI_API } from '../voice/realtime.mjs';

/** @typedef {'square' | 'wide' | 'tall'} Shape
 *  @typedef {{ id: 'openai' | 'gemini', name: string, cost: string }} Who
 *  @typedef {ReturnType<typeof createPainter>} Painter */
const SIZE = /** @type {Record<Shape, string>} */ ({ square: '1024x1024', wide: '1536x1024', tall: '1024x1536' });
const ASPECT = /** @type {Record<Shape, string>} */ ({ square: '1:1', wide: '3:2', tall: '2:3' });
/** @type {Who[]} */
const WHO = [{ id: 'openai', name: 'OpenAI', cost: 'about 4 cents' }, { id: 'gemini', name: 'Google', cost: 'about 3 cents' }];
export const NO_PAINTER = 'Pictures made by AI need an OpenAI or Gemini API key (Settings → Model). A sign-in alone, or a free Gemini key, can\'t make them. I can draw one myself instead: a poster, a chart, an icon or a simple scene.';
const NOTHING = (/** @type {string} */ who) => new Error(`${who} didn't make a picture this time. Describe it another way and try again.`);
const defaultGenai = async (/** @type {string} */ apiKey) => { const { GoogleGenAI } = await import('@google/genai'); return new GoogleGenAI({ apiKey }); };

/** The picture and its kind, or null when it isn't one. @param {unknown} b64 */
function picture(b64) {
  const data = Buffer.from(String(b64 ?? ''), 'base64');
  if (data.length > 64 && data.length < 30 << 20) {
    if (data.readUInt32BE(0) === 0x89504e47) return { data, ext: 'png' };
    if (data.readUInt16BE(0) === 0xffd8) return { data, ext: 'jpg' };
  }
  return null;
}
/** What went wrong, in plain words; never the service's own text, which can hold part of the key.
 *  @param {string} who @param {number} status @param {string} code */
function problem(who, status, code) {
  if (/moderation|safety|policy/i.test(code)) return new Error(`${who} won't make that picture: it's against its rules. Describe something else.`);
  if (status === 401 || status === 403) return new Error(`${who} didn't accept the API key, or it isn't allowed to make pictures. Check the key in Settings → Model.`);
  if (status === 429 || status === 402) return new Error(who === 'Google' ? "Google said the limit is reached. A free Gemini key can't make pictures at all: that needs billing switched on in Google AI Studio." : `${who} says the account's credit or limit is used up. Add credit on its website, or try again later.`);
  return new Error(`${who} couldn't make the picture just now. Try again in a minute.`);
}

/** keyFor(id): the API key saved for 'openai' or 'gemini', or null. prefer(): the AI they use, picked when it can do it.
 *  @param {{ keyFor: (id: string) => Promise<string | null>, prefer?: () => string, fetchImpl?: typeof fetch, genai?: (key: string) => Promise<any> }} o */
export function createPainter({ keyFor, prefer = () => '', fetchImpl = fetch, genai = defaultGenai }) {
  async function pick() {
    for (const w of [...WHO].sort((a, b) => Number(b.id === prefer()) - Number(a.id === prefer()))) { const key = await keyFor(w.id); if (key) return { ...w, key }; }
    return null;
  }
  return {
    /** Who would make it and what that costs; null when no key can. @returns {Promise<Who | null>} */
    async who() { const w = await pick(); return w && { id: w.id, name: w.name, cost: w.cost }; },
    /** @param {{ describe: string, shape?: Shape, signal?: AbortSignal }} o @returns {Promise<{ data: Buffer, ext: string }>} */
    async make({ describe, shape = 'square', signal }) {
      const w = await pick();
      if (!w) throw new Error(NO_PAINTER);
      let b64;
      if (w.id === 'openai') {
        let r;
        try {
          r = await fetchImpl(`${OPENAI_API}/images/generations`, { method: 'POST', signal, headers: { authorization: `Bearer ${w.key}`, 'content-type': 'application/json' },
            body: JSON.stringify({ model: 'gpt-image-2.6-flare', prompt: describe, size: SIZE[shape], quality: 'medium', output_format: 'png' }) });
        } catch { throw new Error(signal?.aborted ? 'Stopped.' : "I couldn't reach OpenAI. Check the internet connection, then try again."); }
        const a = /** @type {any} */ (await r.json().catch(() => ({})));
        if (!r.ok) throw problem(w.name, r.status, String(a?.error?.code ?? ''));
        b64 = a?.data?.[0]?.b64_json;
      } else {
        let a;
        try {
          a = await (await genai(w.key)).interactions.create({ model: 'gemini-nano-banana-3', input: describe, store: false, response_format: { type: 'image', aspect_ratio: ASPECT[shape] } }, { signal });
        } catch (e) {
          if (signal?.aborted) throw new Error('Stopped.');
          const x = /** @type {any} */ (e); throw problem(w.name, Number(x?.status ?? x?.statusCode ?? 0), String(x?.message ?? ''));
        }
        b64 = a?.output_image?.data;
      }
      const got = picture(b64);
      if (!got) throw NOTHING(w.name);
      return got;
    },
  };
}
