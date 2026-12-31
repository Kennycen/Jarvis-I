// A finger on one of Jarvis's cards, from the phone's view of the screen (agent/src/phone/touches.mjs). This window lets
// clicks through unless the real pointer is over a card, so the click is made here, on what is at that spot.
(() => {
  const R = window.Jarvis;
  const SCROLLS = /auto|scroll/;
  const scroller = (el) => { for (let e = el; e && e !== document.documentElement; e = e.parentElement) if (e.scrollHeight > e.clientHeight + 1 && SCROLLS.test(getComputedStyle(e).overflowY)) return e; return null; };
  /** m: { x, y, how?, dx?, dy? } in screen points. True: it was on something of Jarvis's. null: another screen's. */
  R.touch = (m) => {
    const o = R.origin ?? { x: 0, y: 0 }, x = m.x - o.x, y = m.y - o.y;
    if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return null;
    if (!R.hitTest?.(x, y)) return false;
    const el = document.elementFromPoint(x, y) ?? document.body, at = { clientX: x, clientY: y, bubbles: true, cancelable: true, composed: true };
    if (m.dx !== undefined) {
      // What is under two fingers goes along with them.
      if (el.dispatchEvent(new WheelEvent('wheel', { ...at, deltaX: -m.dx, deltaY: -m.dy }))) scroller(el)?.scrollBy(-m.dx, -m.dy);
      return true;
    }
    if (m.how === 'right') return true; // cards have no menu
    const press = { ...at, button: 0, pointerId: 1, pointerType: 'mouse', isPrimary: true };
    el.dispatchEvent(new PointerEvent('pointerdown', { ...press, buttons: 1 }));
    el.dispatchEvent(new PointerEvent('pointerup', press));
    if (el.isConnected) el.dispatchEvent(new MouseEvent('click', { ...at, button: 0, detail: 1 }));
    return true;
  };
})();
