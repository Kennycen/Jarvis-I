// @ts-check
// The practice page: one page that shows an exercise at a time (exercises.mjs) and tells the server what it received. It
// asks the server which exercise is next, so the whole test runs in one tab. Nothing on it sends, pays or deletes, and it
// loads nothing from anywhere else.

/** What each exercise shows. The first button is the big one. A mark around the shortcut is how Gmail writes its own. */
const SCENES = {
  'longer-label': '<button class="big">Preview</button> <button>More preview options</button>',
  'shortcut-label': '<button class="big">Preview \u202a(⌘Enter)\u202c</button> <button>More preview options</button>',
  'half-done': '<button>Two</button> <button>Equals</button>',
  'long-message': '<label>Letter<textarea aria-label="Letter" rows="16"></textarea></label>',
  'typed-message': '<label>Note<textarea aria-label="Note" rows="16"></textarea></label>',
  'new-line': '<div contenteditable="true" role="textbox" aria-multiline="true" aria-label="Page"><div>Languages: Python</div><div>Tools: Postman, Jest</div><div>Interests: chess</div></div>',
  'read-back': '<label>Reply<input aria-label="Reply"></label>',
  code: '<label>Code<textarea aria-label="Code" rows="12" spellcheck="false"></textarea></label>',
  'late-2': '<p>One moment.</p>',
  'late-6': '<p>One moment.</p>',
  popup: '<button class="big">Open report</button><div class="over"><div role="dialog" aria-modal="true" aria-label="Welcome"><h2>Welcome</h2><button>Close</button></div></div>',
  'double-click': '<p class="thing">Notes folder</p>',
  'right-click': '<p class="thing">Notes folder</p>',
  drag: '<p class="thing" draggable="true">Invoice</p><p class="thing pile">Done pile</p>',
};
const LATE = { 'late-2': 2000, 'late-6': 6000 };

const CSS = `body{margin:0;background:#020810;color:#e4f8ff;font:18px/1.5 system-ui,sans-serif}main{max-width:760px;margin:48px auto;padding:0 24px}
h1{font-size:22px;font-weight:600;color:#a8e8ff}button{font:inherit;color:#e4f8ff;background:#071c2c;border:1px solid #4fa6cc;padding:6px 12px;margin:8px}
.thing{display:table;padding:24px 48px;border:1px solid #4fa6cc;background:#071c2c;user-select:none}.pile{margin-top:96px;padding:48px 96px}.big{padding:24px 72px;font-size:22px}label{display:block}textarea,input,[contenteditable]{box-sizing:border-box;display:block;width:100%;margin-top:8px;padding:12px;font:inherit;color:#e4f8ff;background:#04111d;border:1px solid #1f5f82}
.over{position:fixed;inset:0;display:grid;place-items:center;background:#020810cc}[role=dialog]{padding:48px 96px;background:#071c2c;border:1px solid #6fd6ff}:focus-visible{outline:2px solid #6fd6ff;outline-offset:2px}`;

/** What runs in the browser: this function's text is put in the page, so it uses nothing from outside itself. @param {Record<string, string>} scenes @param {Record<string, number>} late */
function inPage(scenes, late) {
  const page = /** @type {any} */ (globalThis), { document } = page;
  const box = document.getElementById('scene'), here = page.location.pathname;
  let id = '';
  /** @type {string[]} */ let clicks = [];
  let sending = Promise.resolve();
  // One after another, so an older state never lands on a newer one.
  const tell = (/** @type {string} */ to, /** @type {object} */ o) => { const body = JSON.stringify(o); sending = sending.then(() => fetch(here + to, { method: 'POST', body })).then(() => {}, () => {}); };
  const state = () => tell('got', {
    id, clicks,
    fields: Object.fromEntries([...box.querySelectorAll('textarea,input')].map((f) => [f.getAttribute('aria-label'), f.value])),
    lines: [...box.querySelectorAll('[contenteditable] > *')].map((d) => d.textContent),
  });
  const button = (/** @type {string} */ words) => { const b = document.createElement('button'); b.className = 'big'; b.textContent = words; box.append(b); };
  box.addEventListener('click', (/** @type {any} */ e) => {
    const b = e.target.closest('button');
    if (b) { clicks.push(b.textContent.replace(/[\u202a-\u202e]/g, '')); state(); }
  });
  box.addEventListener('input', state);
  // The code box does what code editors do: a typed line break gets the indentation of the line before it, on top of what
  // is typed. Pasted text goes in as it is.
  box.addEventListener('beforeinput', (/** @type {any} */ e) => {
    const text = e.inputType === 'insertLineBreak' ? '\n' : e.data ?? '';
    if (id !== 'code' || e.inputType === 'insertFromPaste' || !text.includes('\n')) return;
    e.preventDefault();
    const f = e.target;
    for (const part of text.split(/(\n)/)) {
      const line = f.value.slice(0, f.selectionStart).split('\n').at(-1);
      f.setRangeText(part === '\n' ? `\n${line.match(/^ */)[0]}` : part, f.selectionStart, f.selectionEnd, 'end');
    }
    state();
  });
  // Double and right clicks, with the page's own menu instead of the browser's, and a card dropped on a pile.
  const thing = (/** @type {any} */ e) => e.target.closest?.('.thing')?.textContent ?? '';
  let dragged = '';
  const did = (/** @type {string} */ what) => { clicks.push(what); state(); };
  box.addEventListener('dblclick', (/** @type {any} */ e) => { if (thing(e)) did(`double ${thing(e)}`); });
  box.addEventListener('contextmenu', (/** @type {any} */ e) => {
    e.preventDefault();
    if (!thing(e)) return;
    did(`right ${thing(e)}`);
    const b = document.createElement('button'); b.textContent = 'Rename'; box.append(b);
  });
  box.addEventListener('dragstart', (/** @type {any} */ e) => { dragged = thing(e); e.dataTransfer?.setData('text/plain', dragged); });
  box.addEventListener('dragover', (/** @type {any} */ e) => { if (e.target.closest?.('.pile')) e.preventDefault(); });
  box.addEventListener('drop', (/** @type {any} */ e) => { e.preventDefault(); if (dragged && thing(e)) did(`${dragged} → ${thing(e)}`); dragged = ''; });
  const show = (/** @type {string} */ next) => {
    id = next; clicks = [];
    box.innerHTML = scenes[id];
    if (late[id]) setTimeout(() => { if (id === next) button('Show results'); }, late[id]);
    tell('shown', { id });
    page.dispatchEvent(new CustomEvent('shown', { detail: id }));
  };
  (async () => {
    for (;;) {
      try {
        const r = await fetch(here + 'next'), next = /** @type {any} */ (await r.json()).id;
        if (next && next !== id && document.visibilityState === 'visible') show(next); // not while another tab is in front
      } catch { box.innerHTML = '<p>The test is over. You can close this tab.</p>'; return; }
      await new Promise((r) => { setTimeout(r, 100); });
    }
  })();
}

/** @param {string} nonce lets this page's own script and style run, and no others @returns {string} */
export const practicePage = (nonce) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Jarvis practice page</title><style nonce="${nonce}">${CSS}</style></head>
<body><main><h1>Jarvis practice page: leave the mouse alone for a minute</h1><div id="scene"></div></main>
<script nonce="${nonce}">(${inPage})(${JSON.stringify(SCENES)}, ${JSON.stringify(LATE)});</script></body></html>`;
