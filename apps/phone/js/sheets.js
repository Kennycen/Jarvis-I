// What slides up from the bottom: a question from Jarvis, "sure?" from the page itself, and the menus. They are
// <dialog>s, so the browser keeps the focus inside and gives it back after.
'use strict';
(() => {
  const J = window.Jarvis, { $ } = J;
  // The sheet itself gets the focus, not the first thing in it, which would then look chosen.
  const open = (id) => { const d = $(id); if (d.open) return; d.tabIndex = -1; d.showModal(); d.focus({ preventScroll: true }); };
  const close = (id) => { const d = $(id); if (d.open) d.close(); };
  // A touch beside a sheet puts it away; a question stays until it is answered.
  for (const d of document.querySelectorAll('dialog')) {
    d.addEventListener('click', (e) => { if (e.target.closest('[data-close]') || (e.target === d && d.id !== 'ask')) d.close(); });
  }
  let now = null; // { id, done } of the question that is open
  function ask({ id = null, q, choices = null, placeholder = '', danger = false }, done) {
    now = { id, done };
    $('ask-q').textContent = q;
    const two = Array.isArray(choices) && choices.length === 2;
    $('ask-answers').hidden = !two; $('ask-form').hidden = two;
    if (two) { $('ask-yes').textContent = choices[0]; $('ask-no').textContent = choices[1]; } else { $('ask-text').value = ''; $('ask-text').placeholder = placeholder; $('ask-text').setAttribute('aria-label', q); }
    $('ask-yes').classList.toggle('btn-stop', danger); $('ask-yes').classList.toggle('btn-main', !danger);
    for (const d of document.querySelectorAll('dialog[open]')) if (d.id !== 'ask') d.close();
    open('ask');
    if (!two) $('ask-text').focus();
  }
  function answer(yes, text) { const n = now; now = null; close('ask'); n?.done(yes, text); }
  $('ask').addEventListener('cancel', (e) => { e.preventDefault(); if (now && !now.id) answer(false); });
  $('ask-yes').addEventListener('click', () => answer(true));
  $('ask-no').addEventListener('click', () => answer(false));
  $('ask-form').addEventListener('submit', (e) => { e.preventDefault(); answer(true, $('ask-text').value); });

  J.sheets = {
    open, close,
    /** Jarvis waits for an answer. */
    get asking() { return !!now; },
    /** Jarvis asks. */
    ask(m) {
      J.buzz([20, 40, 20]); J.voice.tone();
      ask({ id: m.id, q: m.prompt || m.placeholder || 'Jarvis has a question.', choices: m.choices, placeholder: m.placeholder || '' }, (yes, text) => J.link.send({ type: 'answer', id: m.id, yes, ...(text !== undefined ? { text } : {}) }));
    },
    /** Answered on the Mac, or no longer needed. */
    asked(id) { if (now?.id === id) { now = null; close('ask'); } },
    sure: (q, yes, no) => new Promise((r) => { ask({ q, choices: [yes, no], danger: true }, r); }),
  };
})();
