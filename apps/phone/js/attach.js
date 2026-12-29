// A photo or file that goes along with the next question: picked under +, sent to the Mac at once, and shown above the
// message bar until the question comes or it is taken away.
'use strict';
(() => {
  const J = window.Jarvis, { $ } = J;
  const MOST = 50 * 1024 * 1024, EDGE = 2048;
  let now = null; // { name, photo, url, sent: Promise<id | null> }
  const pictures = new Map(); // attach id → the picture, for the chat

  /** Smaller, and a JPEG whatever the phone took it as. */
  async function shrink(file) {
    const url = URL.createObjectURL(file), i = new Image();
    try {
      i.src = url; await i.decode();
      const k = Math.min(1, EDGE / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas');
      c.width = Math.round(i.naturalWidth * k); c.height = Math.round(i.naturalHeight * k);
      c.getContext('2d').drawImage(i, 0, 0, c.width, c.height);
      return await new Promise((r) => { c.toBlob(r, 'image/jpeg', 0.86); });
    } catch { return null; } finally { URL.revokeObjectURL(url); }
  }
  function draw() {
    $('along').hidden = !now;
    $('along-name').textContent = now ? now.photo ? 'Photo' : now.name : '';
    $('along-img').hidden = !now?.url; if (now?.url) $('along-img').src = now.url; else $('along-img').removeAttribute('src');
    J.app.set({ along: !!now });
  }
  function clear() { now = null; draw(); }
  $('along-drop').addEventListener('click', () => { clear(); $('say-text').focus(); });

  J.attach = {
    async pick(file, wantsPhoto) {
      const small = wantsPhoto ? await shrink(file) : null, body = small ?? file, photo = !!small;
      if (!body.size) return J.toast('That file is empty.');
      if (body.size > MOST) return J.toast('That file is too big. The most is 50 MB.');
      const it = { name: file.name || 'File', photo, url: photo ? URL.createObjectURL(small) : null, sent: null };
      it.sent = J.link.attach(body, it.name, photo).then((id) => { if (it.url) pictures.set(id, it.url); return id; }, (e) => { if (now === it) clear(); J.toast(e?.message || "That didn't reach your Mac. Try again."); return null; });
      now = it; draw();
    },
    /** What to say when nothing is written with it. */
    words: () => (!now ? '' : now.photo ? 'What is this?' : `Here is a file: ${now.name}`),
    /** Its id for the question that goes now, once the Mac has it; undefined when there is nothing, null when it failed. */
    async take() { const it = now; if (!it) return undefined; const id = await it.sent; if (now === it) clear(); return id; },
    clear,
    picture: (id) => pictures.get(id),
  };
})();
