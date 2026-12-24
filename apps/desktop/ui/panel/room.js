// The panel's room: whether a page needs a scrollbar at the window's size now. Loaded before panel.js.
(() => {
  'use strict';

  // A page that is only a little too long, because of the air around its parts, gets less air (.snug in panel.css)
  // instead of a scrollbar with nothing below it. One that is really longer keeps its air and scrolls (.scrolls).
  function settle(page) {
    if (!page) return;
    const over = () => page.scrollHeight > page.clientHeight, at = page.scrollTop;
    page.classList.remove('snug'); page.classList.remove('scrolls');
    if (!over()) return;
    page.classList.add('snug');
    if (over()) { page.classList.remove('snug'); page.classList.add('scrolls'); page.scrollTop = at; } // measuring may have moved it
  }

  window.JarvisRoom = { settle };
})();
