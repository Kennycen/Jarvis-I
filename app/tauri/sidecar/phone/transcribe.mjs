// What the phone recorded (hold to talk), as words: one Gemini call with the free key Jarvis already has.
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
