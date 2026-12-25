// @ts-check
// An act_in_app that stops halfway: its error says which steps already ran, so the model goes on from there instead of
// doing them again (22 in a calculator, a message typed twice).

const SAID = /already ran\b|Done before it:/;

/** The same error, with the steps that ran (err.done, from the hands helper) at the end of its message. @param {any} err */
export function withRan(err) {
  const done = (Array.isArray(err?.done) ? err.done : []).filter((/** @type {string} */ d) => !/^waited\b/.test(d));
  if (!done.length || SAID.test(err.message)) return err;
  const list = done.join(', '), end = /[.!?]$/.test(err.message) ? '' : '.';
  err.message += err.declined ? `${end} Done before it: ${list}.` : `${end} Steps that already ran: ${list}. Don't repeat them; go on from there.`;
  return err;
}
