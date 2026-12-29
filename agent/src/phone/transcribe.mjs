// What the phone recorded (hold to talk), as words: Gemini when it has a key (free), else OpenAI, else this Mac's own
// speech recognition. When Gemini's free quota is used up, the Mac's own takes over if it can.
import { openaiReason, OPENAI_API } from '../voice/realtime.mjs';

export const QUOTA_MSG = "Gemini's free quota is used up for the moment, sir. Try again in a minute.";
export const TRANSCRIBE_MODEL = 'gemini-3.8-flash';
const PROMPT = 'Transcribe this recording exactly as spoken, in the language spoken. Reply with only the words, no notes or labels. If nothing is said, reply with nothing.';

const defaultGenai = async (apiKey) => { const { GoogleGenAI } = await import('@google/genai'); return new GoogleGenAI({ apiKey }); };
const isQuota = (e) => e?.status === 429 || e?.code === 429 || /\b429\b|RESOURCE_EXHAUSTED|quota/i.test(String(e?.message ?? ''));

/** The words in buf (audio of type mime). Rejects with code 'QUOTA' when the free quota is used up, 'NO_KEY' without a key. */
export async function transcribe(buf, mime, key, { model = TRANSCRIBE_MODEL, genai = defaultGenai } = {}) {
  if (!key) throw Object.assign(new Error('No Gemini key yet.'), { code: 'NO_KEY' });
  const ai = await genai(key);
  try {
    const r = await ai.models.generateContent({
      model,
      contents: [{ role: 'user', parts: [{ inlineData: { mimeType: String(mime || 'audio/wav').split(';')[0], data: Buffer.from(buf).toString('base64') } }, { text: PROMPT }] }],
      config: { temperature: 0 },
    });
    return String(r?.text ?? '').trim();
  } catch (e) {
    if (isQuota(e)) throw Object.assign(new Error(QUOTA_MSG), { code: 'QUOTA' });
    throw e;
  }
}

export const OPENAI_TRANSCRIBE_MODEL = 'gpt-transcribe';
/** The same with an OpenAI key. */
export async function transcribeOpenai(buf, mime, key, { fetchImpl = fetch, timeout = 60_000 } = {}) {
  const type = String(mime || 'audio/wav').split(';')[0], form = new FormData();
  form.set('model', OPENAI_TRANSCRIBE_MODEL);
  form.set('file', new Blob([buf], { type }), `note.${type.split('/')[1]?.replace(/^x-/, '') || 'wav'}`);
  const r = await fetchImpl(`${OPENAI_API}/audio/transcriptions`, { method: 'POST', headers: { authorization: `Bearer ${key}` }, body: form, signal: AbortSignal.timeout(timeout) });
  const said = await r.json().catch(() => null);
  if (r.ok) return String(said?.text ?? '').trim();
  const why = openaiReason({ ...said?.error, code: `${said?.error?.code ?? ''} ${r.status}` });
  if (why === 'quota') throw Object.assign(new Error('Your OpenAI account is out of credit or over its limit, so I can\'t turn recordings into text. Type it instead.'), { code: 'QUOTA' });
  if (why === 'key') throw Object.assign(new Error('Your OpenAI key didn\'t work. Check it in Jarvis on the Mac (Settings → Model).'), { code: 'KEY' });
  throw new Error(`OpenAI could not transcribe (${r.status})`);
}

export const NO_WAY_MSG = 'I need a Gemini or OpenAI key to hear phone notes on this computer: add one in Jarvis (Settings → Model), or type it.';
/**
 * The words, by the first way there is. keys: () => { gemini, openai }; device: this computer's own recognition
 * ((buf) => text), or null where there's none.
 */
export function createTranscriber({ keys, device = null, gemini = transcribe, openai = transcribeOpenai, log = () => {} }) {
  return async (buf, mime) => {
    const k = await keys();
    if (k.gemini) {
      try { return await gemini(buf, mime, k.gemini); } catch (e) {
        if (e?.code !== 'QUOTA' || !device) throw e;
        log('phone_note', { by: 'device', why: 'quota' });
        return device(buf, mime);
      }
    }
    if (k.openai) return openai(buf, mime, k.openai);
    if (device) return device(buf, mime);
    throw Object.assign(new Error(NO_WAY_MSG), { code: 'NO_KEY' });
  };
}
