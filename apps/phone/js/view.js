// What the phone page shows, worked out from what is going on: where the orb is and what it does, the line that says
// what Jarvis is at, the Stop button, and the Mac's screen. No drawing here, so agent/tests/phone can run it.
(() => {
  const J = (globalThis.Jarvis ??= {});
  /**
   * link: on | connecting | lost (no answer from the Mac) | off (the Mac is there, Jarvis is closed) |
   * starting | stopping (on the way there).
   * busy, step, inApp: a request under way, what it does now, and whether it is working in an app.
   * screenPick: null, or 'open' / 'closed' by hand, which wins. full: the screen fills the phone. hands: hands-free.
   * empty: a new chat. focused: the keyboard is up. typed: there are words to send. along: a photo or file waits.
   */
  J.view = ({ link = 'on', busy = false, step = '', inApp = false, screenPick = null, full = false, hands = false, recording = false, speaking = false, typed = false, along = false, focused = false, empty = false } = {}) => {
    const on = link === 'on';
    return {
      orb: !on ? 'off' : recording ? 'listen' : speaking ? 'talk' : busy ? 'think' : 'rest',
      place: on && full ? 'full' : on && hands ? 'talk' : empty && !focused && !typed && !along ? 'home' : 'dock',
      line: !on ? '' : recording ? 'Listening' : speaking ? 'Speaking' : busy ? step || 'Thinking' : '',
      stop: on && (busy || speaking) && !recording,
      screen: on && (screenPick ? screenPick === 'open' : busy && inApp),
      closed: ['off', 'starting', 'stopping'].includes(link),
      send: (typed || along) && !['off', 'starting', 'stopping'].includes(link),
    };
  };
})();
