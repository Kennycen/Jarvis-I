// @ts-check
// "Claude is connected, but Gemini still answers you": the question after a second AI is connected. A model someone
// uses is never swapped by itself, but without a word people think the new one took over.

/** @typedef {{ provider: string, name: string }} Who */
/** @typedef {{ provider: string, model: string, text: string, yes: string, no: string }} SwitchOffer */

/**
 * What to ask, or null when there's nothing to choose.
 * @param {{ now: Who | null, added: Who & { model?: string }, calls?: boolean, already?: boolean, forCalls?: boolean }} o
 *   now: who answers today. added: the one just connected, with the model it would use. calls: they talk in Live calls,
 *   so only what's typed is at stake. already: it was connected before. forCalls: the key was added for the calls.
 * @returns {SwitchOffer | null}
 */
export function switchOffer({ now, added, calls = false, already = false, forCalls = false }) {
  if (!now || !added.model || already || forCalls || now.provider === added.provider) return null;
  return {
    provider: added.provider, model: added.model,
    text: `${added.name} is connected, but ${now.name} still answers ${calls ? 'what you type' : 'you'}. Use ${added.name}${calls ? ' for that' : ''} from now on?`,
    yes: `Use ${added.name}`, no: `Keep ${now.name}`,
  };
}
