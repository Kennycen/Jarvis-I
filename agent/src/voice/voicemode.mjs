// Voice mode: how Jarvis talks. 'classic' is on-device speech-to-text, the text brain, then text-to-speech; 'live' is a
// call with Gemini or OpenAI (speech to speech). Stored in config as voiceMode; read at startup, flipped from Settings.
export const VOICE_MODES = ['classic', 'live'];
export const DEFAULT_VOICE_MODE = 'classic';
export const DEFAULT_LIVE_MODEL = 'gemini-3.8-live';

/** The Gemini Live models to pick from. until: the last day Google runs it.
 *  weak: it talks, but goes silent when asked to do something: no action in 4 calls of 24 December 2026, where the newest did 27.
 *  @type {{ id: string, name: string, until?: string, weak?: boolean }[]} */
export const LIVE_MODELS = [
  { id: DEFAULT_LIVE_MODEL, name: 'Newest' },
  { id: 'gemini-2.5-flash-native-audio-preview-12-2025', name: 'Steadier voice', until: '2027-03-31', weak: true },
];

/** Picks the Gemini Live model; false (nothing changed) for one that isn't on the list. */
export function setLiveModel(config, id) {
  if (!LIVE_MODELS.some((m) => m.id === id)) return false;
  config.liveModel = id;
  return true;
}

/** The model a Gemini call uses: their pick, or the default once Google has switched that one off. */
export function liveModelOf(config, now = Date.now()) {
  const id = config?.liveModel || DEFAULT_LIVE_MODEL, until = LIVE_MODELS.find((m) => m.id === id)?.until;
  return until && now > Date.parse(`${until}T23:59:59Z`) ? DEFAULT_LIVE_MODEL : id;
}

/** Whether a Live model may stay quiet by itself when it thinks nobody talks to it (Google's guide: always on in 3.8). */
export const mayStayQuiet = (model) => /^gemini-3\.8-live/.test(String(model ?? ''));

/** Whether a Live model takes the language to speak in as a setting (Google's guide: 3.8 does, the older ones don't). */
export const takesLanguage = (model) => /^gemini-3\.8-live/.test(String(model ?? ''));

// The active mode: anything but 'live' (a missing field, a hand-edit gone wrong) is Classic.
export const voiceModeOf = (config) => (config?.voiceMode === 'live' ? 'live' : DEFAULT_VOICE_MODE);

/** How they talk right now. Live needs a key for calls: without one it's Classic, as long as that can listen (classic), and
 *  the pick stays Live. When Classic can't either, it's still Live, whose call says what it needs.
 *  @param {any} config @param {{ key: boolean, classic: boolean }} can */
export const talkModeOf = (config, { key, classic }) => (voiceModeOf(config) === 'live' && !key && classic ? 'classic' : voiceModeOf(config));

// Sets the mode; false (nothing changed) for a value that is not a mode.
export function setVoiceMode(config, mode) {
  if (!VOICE_MODES.includes(mode)) return false;
  config.voiceMode = mode;
  return true;
}

// The Gemini Live voice: the one in config, else the Gemini voice the current look speaks in (closest to Jarvis today).
export const liveVoiceOf = (config, lookVoice) => config?.liveVoice || lookVoice;

// Picks the Live voice (setup's reply step in Live); false (nothing changed) for a name not in the prebuilt list.
export function setLiveVoice(config, voice, voices) {
  if (!voices.some((v) => v.id === voice)) return false;
  config.liveVoice = voice;
  return true;
}

// Who a Live call is with. Their pick when they made one; else Gemini (it has a free tier), or OpenAI when that's the
// only key there is. keys: { gemini, openai }, whether each has one.
export const LIVE_PROVIDERS = ['gemini', 'openai'];
export const liveProviderOf = (config, keys = {}) => (LIVE_PROVIDERS.includes(config?.liveProvider) ? config.liveProvider : !keys.gemini && keys.openai ? 'openai' : 'gemini');
