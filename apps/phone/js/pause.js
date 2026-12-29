// Hands-free: when somebody starts to talk and when they have stopped, from how loud it is. What is quiet is measured
// against the room, so a fan isn't speech. No microphone here, so agent/tests/phone can run it.
(() => {
  const J = (globalThis.Jarvis ??= {});
  const START_MS = 100, PAUSE_MS = 800, WORDS_MS = 300, MOST_MS = 60_000, LEAST = 0.015, FIRST_MS = 300, NOTHING = 0.0003, LATELY_MS = 1500;
  /** hear(loudness 0 to 1, milliseconds) → 'start', 'end' (send it), 'drop' (too short to be words) or null. */
  J.pause = () => {
    let room = 0.05, first = 0, top = 0, lately = [], loud = 0, quiet = 0, words = 0, all = 0, on = false;
    const reset = () => { loud = quiet = words = all = 0; top = 0; lately = []; on = false; };
    return {
      reset,
      get on() { return on; },
      hear(v, ms) {
        // A microphone that isn't running yet gives nothing at all: that isn't what the room sounds like.
        if (!first && v < NOTHING) return null;
        // The first moment is only the room: the quietest of it.
        if (first < FIRST_MS) { first += ms; room = Math.min(room, v); return null; }
        // The room is learnt quickly when it gets quieter and slowly when it gets louder, more so from what may be a voice.
        if (!on) room += (v - room) * Math.min(1, ms / (v < room ? 200 : v > room * 1.6 ? 4000 : 800));
        // While somebody talks: speech has gaps, so what has been there all the time lately is the room. Phones turn
        // themselves up when it is quiet, and without this that would sound like talking that never stops.
        else {
          top = Math.max(v, top * (1 - ms / 4000)); lately.push([v, ms]);
          let had = lately.reduce((n, [, m]) => n + m, 0);
          while (had - lately[0][1] >= LATELY_MS) had -= lately.shift()[1];
          if (had >= LATELY_MS) room = Math.max(room, Math.min(top * 0.35, ...lately.map(([l]) => l)));
        }
        const speech = v > Math.max(LEAST, room * (on ? 1.8 : 2.1), top * 0.15);
        if (!on) {
          loud = speech ? loud + ms : 0;
          if (loud < START_MS) return null;
          on = true; words = all = loud; quiet = 0;
          return 'start';
        }
        all += ms;
        if (speech) { words += ms; quiet = 0; } else quiet += ms;
        if (quiet < PAUSE_MS && all < MOST_MS) return null;
        const enough = words >= WORDS_MS;
        reset();
        return enough ? 'end' : 'drop';
      },
    };
  };
})();
