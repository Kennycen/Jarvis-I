// The JARVIS manner (Iron Man's AI butler): one line added to the prompt when the look is JARVIS, Classic and Live alike.
// address: what they want to be called ("sir", "ma'am" or a name), from the setup guide or the Appearance page.
// The voice is a prebuilt Gemini voice with an accent asked for in words; never a clone of the film's voice.
export const DEFAULT_ADDRESS = 'sir';
export const ADDRESS_MAX = 30;

/** A saved or typed address, cleaned: letters, digits, spaces, apostrophes, dots and dashes; 'sir' when empty. */
export function cleanAddress(a) {
  const s = String(a ?? '').replace(/[^\p{L}\p{N} .'’-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, ADDRESS_MAX);
  return s || DEFAULT_ADDRESS;
}

/** The persona line for the prompt; '' unless the look is JARVIS. */
export function personaLine({ look, address } = {}) {
  if (look !== 'jarvis') return '';
  const a = cleanAddress(address);
  return `You're JARVIS, Tony Stark's AI: composed, British phrasing, dry wit, never flustered. Call them "${a}" now and then, not every sentence. Brief by default. Out loud, speak with a calm, refined British accent at a measured pace.`;
}

/** How the JARVIS look's Gemini voice is asked to sound (a speech style, added to each sentence's mood). */
export const JARVIS_ACCENT = 'a calm, refined British accent';
export const accentFor = (look) => (look === 'jarvis' ? JARVIS_ACCENT : '');
