// @ts-check
// The command centre has one Output choice where Settings has three (replies on or off, the service, its voice).
// This reads that choice; sidekick.mjs applies it.

const VOICE_ID = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,99}$/;
const MAC_VOICE_ID = /^[\p{L}\p{N}][\p{L}\p{M}\p{N} ().,'_-]{0,99}$/u; // "Eddy (English (UK))"

/**
 * 'output:text', 'output:same' (the voice of a call), 'output:<service>', 'output:<service>:<voice>', 'output:live:<voice>' (Gemini) or 'output:live-openai:<voice>'.
 * @param {unknown} id
 * @returns {{ mode: 'text' } | { mode: 'same' } | { mode: 'live', service: 'gemini' | 'openai', voice: string } | { mode: 'voice', tts: string, voice: string | null } | null}
 */
export function parseOutput(id) {
  if (id === 'output:text') return { mode: 'text' };
  if (id === 'output:same') return { mode: 'same' };
  const m = /^output:(live|live-openai|gemini|openai|mac|fish|voicestudio)(?::(.+))?$/s.exec(String(id ?? ''));
  if (!m) return null;
  const [, kind, voice = null] = m;
  if (voice !== null && !(kind === 'mac' ? MAC_VOICE_ID : VOICE_ID).test(voice)) return null;
  if (kind.startsWith('live')) return voice === null ? null : { mode: 'live', service: kind === 'live' ? 'gemini' : 'openai', voice };
  return { mode: 'voice', tts: kind, voice };
}

/**
 * Applies a choice. Services can take seconds to answer, so each step first checks that this is still the latest
 * choice, and voice replies are only switched on at the end: a choice that fails or is replaced leaves them alone.
 * @param {{
 *   text: () => Promise<void>, live: (voice: string, service: 'gemini' | 'openai') => void, loaded: () => Promise<unknown>,
 *   hasKey: (tts: string) => boolean, needKey: (tts: string) => void, setVoice: (tts: string, voice: string) => void,
 *   call: () => { tts: string, voice: string },
 *   use: (tts: string) => Promise<void>, ready: (tts: string) => Promise<boolean>, on: () => void,
 * }} deps
 * @returns {(choice: ReturnType<typeof parseOutput>) => Promise<void>}
 */
export function createOutput(deps) {
  let latest = 0;
  return async (choice) => {
    if (!choice) return;
    const mine = ++latest, stale = () => mine !== latest;
    if (choice.mode === 'text') return deps.text();
    if (choice.mode === 'live') return deps.live(choice.voice, choice.service);
    await deps.loaded();
    if (stale()) return;
    const { tts, voice } = choice.mode === 'same' ? deps.call() : choice;
    if (!deps.hasKey(tts)) return deps.needKey(tts);
    if (voice) deps.setVoice(tts, voice);
    await deps.use(tts);
    if (stale()) return;
    if (await deps.ready(tts) && !stale()) deps.on();
  };
}
