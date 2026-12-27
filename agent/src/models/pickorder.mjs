// @ts-check
// The order AI services are listed and tried in: Gemini first (it has a free tier, so it's the one recommended), then
// the two people can sign in to, then the rest, and the models on this computer last. Used for the menus and for the
// first automatic pick. It never replaces a model someone chose.

const FIRST = ['gemini', 'anthropic', 'openai'];

/**
 * @param {string[]} known every service that takes a key
 * @returns {string[]}
 */
export const providerOrder = (known) => [...new Set([...FIRST, ...known.filter((p) => p !== 'local'), 'local'])];

/**
 * The service to pick a model from when the one in use can't run: the same service while it still works, else the
 * first in `order` that does.
 * @param {string | undefined} current
 * @param {string[]} order
 * @param {(provider: string) => boolean} works
 * @returns {string | undefined}
 */
export const firstService = (current, order, works) => [...(current ? [current] : []), ...order].find(works);

/**
 * A service's models as the list shows them: the usual one first, the smallest ones last and named as such.
 * @template {{ id: string, name: string }} M
 * @param {M[]} models
 * @param {string | undefined} usual
 * @returns {M[]}
 */
export function modelList(models, usual) {
  const small = (/** @type {M} */ m) => /\blite\b/i.test(m.name);
  const place = (/** @type {M} */ m) => (m.id === usual ? 0 : small(m) ? 2 : 1);
  return models.map((m) => (small(m) && m.id !== usual ? { ...m, name: `${m.name} (small: talk only)` } : m)).sort((a, b) => place(a) - place(b));
}
