// A Live call as Jarvis runs it: the glue between the Live brain (livebrain.mjs) and the rest of the app. A tap of the
// talk chord opens or hangs up the call (toggle), the helper's mic frames go in (pcm), her voice goes to the overlay's
// player as speech chunks, cutting in pauses it at once and stops it when the service heard them too, captions become
// bubbles (yours in the listening bubble, hers as a reply in the agent stream, the same one Classic uses), and the tool
// tags show as in Classic. A failure hangs up and shows one card offering Classic. Overlay messages (through ui):
//   {kind:'live', state, hint}  connecting | listening | thinking | closed; hint: the listening bubble's words
//   {kind:'live', heard}        what they're saying, so far
//   {kind:'live', turn:true}    she's answering: the listening bubble makes way for her reply
// The helper hears {type:'live_capture', on} (through send) to start and stop the call's mic.
import { answersInClassic } from '../core/outage.mjs';
import { createLiveClock } from '../core/turnclock.mjs';
import { toolLog } from '../safety/safety.mjs';
import { createEchoGate } from './echogate.mjs';

const ERRORS = {
  key: (s) => `Live mode needs a working ${s} key. Add one on the AI models page in Settings, or switch to Classic.`,
  quota: (s, other) => `${s === 'OpenAI' ? 'Your OpenAI account is out of credit or over its limit.' : `${s} Live has reached its usage limit for now.`}${other ? ` ${answersInClassic(other)}` : ''} Switch to Classic to keep talking?`,
  network: (s) => `I couldn't reach ${s} Live. Check the internet, or switch to Classic.`,
  silent: (s, other) => `${s} heard you but didn't answer, twice. That's a fault on ${s === 'Gemini' ? 'Google' : s}'s side.${other ? ` ${other} answers in Classic.` : ''} Switch to Classic to keep talking?`,
  dropped: () => 'The Live call dropped. Switch to Classic to keep talking?',
  mic: () => "I can't use the microphone for the Live call. Switch to Classic?",
  mic_permission: () => "macOS isn't letting me use the microphone for the Live call. Turn on Jarvis in the Privacy settings I just opened, or switch to Classic.",
};
/** What the card says. service: whose Live call it is ('Gemini' or 'OpenAI'). other: the AI that still answers in Classic ('' when unknown). */
export const liveErrorText = (reason, service = 'Gemini', other = '') => (ERRORS[reason] ?? ERRORS.dropped)(service, other);
export const SWITCH_TO_CLASSIC = 'Switch to Classic';
const tryVoice = (reason, service, { name, weak }) => `${reason === 'dropped' ? 'The Live call broke off' : `${service} heard you but didn't answer${weak ? '' : ', twice'}`}. That's a fault on Google's side${weak ? ': this voice model often goes silent when you ask it to do something' : ''}. Call again with ${name}? Or talk in Classic: you pick it on Home.`;
// ponytail: how long held draw marks wait for her voice before drawing anyway (a walkthrough step waiting for a click
// gets no voice until after it). A guess: needs a calibration pass on a real call, with a real mic and speakers.
export const DRAW_HOLD_MS = 5000;
// ponytail: cutting in on her locally (story 10). Mic loudness (RMS, fraction of full scale) held this long while her
// reply plays pauses it before Gemini's `interrupted` arrives. Only Gemini ends a reply: when it says nothing within waitMs
// it was a noise, and she goes on where she was. Guesses: they need a real-mic calibration pass (echo cancellation leaves
// some of her own voice in; too low and she pauses for herself, too high and she talks over him).
export const CUT_IN = { rms: 0.04, holdMs: 150, waitMs: 1200 };
const NOISES_MAX = 2; // paused for nothing this often in a call: it's a noisy room, and only Gemini decides from then on
// Louder than this is taken for them talking, for the timing lines only.
const TALKING_RMS = 0.02;
const ECHO_TAIL_MS = 300; // the room and the speakers go on this long after the voice
const REST_FRAMES = 30_000; // about ten minutes of them, for micQuiet
// After a hang-up the wake word waits until her voice sent so far has had time to play, plus this long, so her goodbye
// ("Very good, Jarvis signing off") can't open a new call.
export const WAKE_SETTLE_MS = 1000;
// A hung-up call gets a memory pass only when he said at least this many characters in it.
export const MIN_LEARN_CHARS = 20;

// RMS of a base64 16 kHz s16le mono frame, as a fraction of full scale, and its length in ms.
const frameLevel = (data) => {
  const b = Buffer.from(data, 'base64'), n = b.length >> 1;
  let sum = 0;
  for (let i = 0; i < n; i++) { const v = b.readInt16LE(i * 2) / 32768; sum += v * v; }
  return { rms: n ? Math.sqrt(sum / n) : 0, ms: n / 16 };
};

/**
 * makeBrain(emit): a Live brain for one call (async: the key is looked up first). ask: the app's yes/no card.
 * toClassic: switches the voice mode to Classic. anim(name): a tool's tag, as Classic shows it. hangUpHint: how to hang
 * up, for the listening bubble (a value or a function). newTurn: each of their turns in the call starts a new request,
 * the way Classic starts one per message (per-turn Allows, freshness and the hold after send_agent). onEnd(messages,
 * why): at hang-up, what was said in the call as conversation messages (brain.mjs transcript's shape: his words, hers,
 * the tools and what they returned), for the memory pass Classic runs when a conversation ends; only when he said
 * enough (MIN_LEARN_CHARS), and never when the app quits. watch: watches the screen for the call (livewatch.mjs), from
 * when it is up until it is hung up; null: it can't here. answered(): her voice came, once a call. failed(reason, message):
 * a call ended by a problem. otherVoice(): another voice model to offer when this one stays silent ({ name, use, weak }), or null. model(): the voice model a call uses, for the log. service: whose call it is, for the words of a failure;
 * other(): the AI that still answers in Classic, for the same words.
 */
export function createLiveCall({ makeBrain, ui, send, ask, toClassic, anim = () => null, hangUpHint = '', newTurn = () => {}, log = () => {}, inkStarted = () => {}, onEnd = () => {}, other = () => '', answered = () => {}, failed = () => {}, otherVoice = () => null, model = () => '', watch = null, service = () => 'Gemini', holdMs = DRAW_HOLD_MS, cutIn = CUT_IN, now = Date.now }) {
  let brain = null, call = 0, capturing = false, opening = false;
  let ready = false, pending = []; // ready: the call is up; pending: crops waiting for it
  let watched = false; // the screen is being watched for this call
  let silences = 0; // in a row
  let used = ''; // the voice model this call uses
  let turn = null; // her reply on screen: { shown, speech }
  let request; // the request their turn started (newTurn's), for the log
  const clock = createLiveClock((d) => log('timing', d), now);
  let speechId = null; // the reply audio playing now
  let playEnd = 0, wakeAfter = 0; // when her voice received so far ends playing; no wake opens a call before wakeAfter
  let voiceFrom = 0, loudAt = 0; // when she began this stretch of talking; when the mic was last loud
  let talkEnd = 0, loudMs = 0; // when her voice stops being heard; how long he's been loud
  // Paused because he may be cutting in, until Gemini agrees or the timer runs out. noiseIn: the reply that was paused for
  // nothing. Both belong to one call: every call numbers its replies from the start again.
  let pause = null, noiseIn = null; // pause: { at, timer }
  const unpause = () => { clearTimeout(pause?.timer); pause = null; };
  const hush = () => { unpause(); talkEnd = 0; ui({ kind: 'speech', stop: true }); };
  const goOn = () => {
    const d = now() - pause.at;
    unpause(); playEnd += d; talkEnd += d;
    ui({ kind: 'speech', hold: false });
  };
  let sounded = false; // this turn of hers had sound
  let gate = createEchoGate(() => {}); // one per call: her own voice stays out of the mic
  // draw in the call: its lines are said by her after the tool answers, so its overlay segments are held here (by
  // tool call id) and released when her voice after that answer starts. answered: the answer went out.
  const held = new Map(); // id → { segs: [ui message], answered, timer }
  // The call's words, for the memory pass at hang-up. A caption is the whole turn so far; kept: how much of it is in
  // messages already (a tool call keeps his words up to it, so his turn comes before the tool it led to).
  let messages = [], words = { user: { text: '', kept: 0 }, jarvis: { text: '', kept: 0 } };
  const keep = (who) => {
    const w = words[who], t = w.text.slice(w.kept).trim();
    w.kept = w.text.length;
    if (t) messages.push(who === 'user' ? { role: 'user', content: t } : { role: 'assistant', content: [{ type: 'text', text: t }] });
  };
  const keepAll = () => { keep('user'); keep('jarvis'); };
  const turnDone = (who) => { keep(who); words[who] = { text: '', kept: 0 }; };
  const release = (id, voiced) => {
    const h = held.get(id);
    if (!h) return;
    held.delete(id); clearTimeout(h.timer);
    for (const m of h.segs) ui(voiced ? m : { ...m, e: { ...m.e, beats: m.e.beats.map((b) => ({ ...b, voiced: false })) } });
  };
  const flushDraws = () => { for (const id of [...held.keys()]) release(id, false); };
  const holdTimer = (id) => { const h = held.get(id); clearTimeout(h.timer); h.timer = setTimeout(() => release(id, false), holdMs); };

  const capture = (on) => { if (capturing !== on) { capturing = on; send({ type: 'live_capture', on }); } };
  const startTurn = () => {
    if (turn) return;
    turn = { shown: '', speech: speechId };
    ui({ kind: 'live', turn: true });
    ui({ kind: 'agent', e: { type: 'start' } });
  };
  const endTurn = () => {
    if (!turn) return;
    ui({ kind: 'agent', e: { type: 'done', speech: turn.speech ?? undefined } });
    turn = null;
  };
  const hint = () => `Live · ${watch?.source === 'camera' ? "I'm looking through your camera" : watch?.sees ? 'I can see your screen' : 'Listening…'} ${watch?.source === 'camera' || watch?.sees ? '· ' : ''}${typeof hangUpHint === 'function' ? hangUpHint() : hangUpHint}`.replace(/[\s·]+$/, '');
  // Pictures of the screen for this call only: after it, none goes anywhere.
  const startWatch = () => {
    if (!watch || watched) return;
    watched = true;
    const me = call;
    watch.start((jpg) => { const ok = me === call && !!brain?.pushFrame(jpg); if (ok) stats.frames++; return ok; });
  };
  const closed = () => {
    if (watched) { watched = false; watch.stop(); }
    flushDraws();
    ready = false; pending = [];
    capture(false);
    hush();
    endTurn();
    speechId = null;
    ui({ kind: 'live', state: 'closed' });
  };

  function onEvent(me, e) {
    if (me !== call) return; // a call already hung up
    switch (e.type) {
      case 'turn':
        clock.done(); clock.turn();
        stats.turns++;
        // They talk while the end of her last reply still plays. She is done making it, so Gemini won't say `interrupted`.
        if (!speechId && (pause || now() < talkEnd) && loudAt > voiceFrom) { if (pause) stats.cutsReal++; hush(); }
        request = newTurn();
        return;
      case 'state':
        if (e.state === 'closed') return; // closed() runs once, from hangUp or the error
        if (e.state !== 'connecting') { ready = true; for (const [d, m] of pending.splice(0)) brain?.pushImage(d, m); }
        if (e.state === 'listening') { watch?.speaking?.(false); clock.done(); capture(true); startWatch(); flushDraws(); if (turn && !speechId) endTurn(); }
        if (e.state !== 'speaking') ui({ kind: 'live', state: e.state, hint: e.state === 'listening' ? hint() : undefined });
        return;
      case 'audio':
        silences = 0; sounded = true;
        if (!stats.voice++) answered();
        watch?.speaking?.(true);
        clock.mark('voice');
        if (e.id !== speechId) stats.replies++;
        if (now() >= talkEnd) voiceFrom = now();
        for (const [id, h] of [...held]) if (h.answered) release(id, true);
        speechId = e.id;
        playEnd = talkEnd = Math.max(playEnd, now()) + (Buffer.byteLength(e.pcm ?? '', 'base64') / 2 / (e.rate || 24000)) * 1000;
        if (turn) turn.speech ??= e.id;
        ui({ kind: 'speech', id: e.id, rate: e.rate, pcm: e.pcm, queue: true });
        return;
      case 'audioEnd':
        watch?.speaking?.(false); sounded = false; // after the turn's last caption
        flushDraws();
        ui({ kind: 'speech', id: e.id, end: true });
        if (speechId === e.id) speechId = null;
        return;
      case 'interrupted':
        watch?.speaking?.(false); stats.stopped++; sounded = false;
        if (pause) stats.cutsReal++;
        if (loudAt < voiceFrom) stats.stoppedQuiet++;
        turnDone('jarvis'); // her half-said reply
        flushDraws();
        hush();
        speechId = null;
        endTurn();
        return;
      case 'caption':
        words[e.who === 'user' ? 'user' : 'jarvis'].text = e.text;
        if (e.done) turnDone(e.who === 'user' ? 'user' : 'jarvis');
        if (e.who === 'user' && !e.done) { clock.words(); watch?.talking(); }
        if (e.who === 'user') stats.heard = Math.max(stats.heard, e.text.length);
        if (e.who === 'user') { if (!e.done) ui({ kind: 'live', heard: e.text }); return; }
        startTurn();
        if (e.text.length > turn.shown.length && e.text.startsWith(turn.shown)) {
          ui({ kind: 'agent', e: { type: 'text', text: e.text.slice(turn.shown.length) } });
          turn.shown = e.text;
        }
        if (e.done) { if (!sounded) stats.mute++; sounded = false; endTurn(); }
        return;
      case 'repeat': stats.repeats++; return;
      case 'refused': log('tool_refused', { turn: request, id: e.id, name: e.name, where: e.where }); return;
      case 'silent': { // heard, and nothing came back: asked once more, then they're told
        stats.silent++;
        if (e.quiet) { log('live_silent', { why: e.why, reason: e.reason, quiet: true }); return; } // this model may choose to
        silences++;
        const weak = !!otherVoice()?.weak; // asking such a model again only makes them wait longer
        const again = !weak && silences === 1 && brain?.nudge() === true;
        log('live_silent', { why: e.why, reason: e.reason, again });
        if (weak || silences > 1) fail('silent', `${e.why} ${e.reason}`.trim());
        return;
      }
      case 'tool':
        clock.mark('tool'); silences = 0;
        watch?.toolStart(e.name);
        log('tool', toolLog({ turn: request, id: e.id, name: e.name, args: e.args }));
        keepAll();
        messages.push({ role: 'assistant', content: [{ type: 'tool_call', name: e.name, args: e.args }] });
        startTurn();
        ui({ kind: 'agent', e: { type: 'tool', id: e.id, anim: anim(e.name) } });
        return;
      case 'toolEnd':
        clock.mark('acted');
        watch?.toolEnd(e.name);
        messages.push({ role: 'tool', content: [{ content: String(e.output ?? ''), isError: !e.ok }] });
        // Cancelled or failed: what it held never draws (a cancelled drawing is taken off the overlay).
        if (held.has(e.id)) { if (e.ok) { held.get(e.id).answered = true; holdTimer(e.id); } else { clearTimeout(held.get(e.id).timer); held.delete(e.id); } }
        ui({ kind: 'agent', e: { type: 'tool_end', id: e.id, isError: !e.ok } });
        return;
      case 'error':
        fail(e.reason, e.message);
    }
  }

  // A call still being made: dropped before it opens (whatever it makes is stopped), and its crops with it.
  const dropOpening = () => { opening = false; call++; pending = []; ui({ kind: 'live', state: 'closed' }); };

  // What each call heard, for the log (no words, only counts and levels): mic seconds and level, Gemini's turns,
  // how many characters it transcribed from him, and how many chunks of her voice came back. micQuiet: how loud a quiet
  // moment is (a fifth of the time it is quieter). micWhileTalking: how loud while she talks, so her own voice or noise
  // coming in shows. cuts: how often a loud moment paused her here; cutsReal: how often Gemini then heard them too.
  // replies: how often she started to talk (several a turn: she repeats herself). stopped: how often Gemini said they cut
  // in; stoppedQuiet: while the mic heard nobody. mute: replies that came with words and without a voice. repeats:
  // actions Gemini asked for twice. echoHeld: the loudest sound kept from the service while she talked (echogate.mjs).
  const newStats = () => ({ ms: 0, sq: 0, peak: 0, turns: 0, heard: 0, voice: 0, frames: 0, rest: [], herMs: 0, herSq: 0, cuts: 0, cutsReal: 0, replies: 0, stopped: 0, stoppedQuiet: 0, mute: 0, repeats: 0, silent: 0 });
  let stats = newStats();
  const callStats = () => ({ micSecs: +(stats.ms / 1000).toFixed(1), micRms: +(stats.ms ? Math.sqrt(stats.sq / stats.ms) : 0).toFixed(4),
    micPeak: +stats.peak.toFixed(4), turns: stats.turns, heardChars: stats.heard, voiceChunks: stats.voice,
    micQuiet: +(stats.rest.sort((a, b) => a - b)[Math.floor(stats.rest.length / 5)] ?? 0).toFixed(4), micWhileTalking: +(stats.herMs ? Math.sqrt(stats.herSq / stats.herMs) : 0).toFixed(4), cuts: stats.cuts, cutsReal: stats.cutsReal, replies: stats.replies, stopped: stats.stopped, stoppedQuiet: stats.stoppedQuiet, mute: stats.mute, echoHeld: +gate.held().toFixed(4), repeats: stats.repeats, silent: stats.silent, ...(watch ? { frames: stats.frames } : {}) });

  function hangUp(why = 'tap') {
    if (opening) { dropOpening(); return true; }
    if (!brain) return false;
    const b = brain;
    brain = null; call++;
    clock.done();
    b.stop();
    wakeAfter = Math.max(now(), playEnd) + WAKE_SETTLE_MS;
    closed();
    log('live_end', { why, model: used, ...callStats(), trace: b.trace?.() ?? '' });
    keepAll();
    const said = messages; messages = [];
    // Quitting cuts a pass off at exit (maybe after forgetting a fact, before adding its replacement); a call where he
    // said under ~20 characters ("Hey", "Stop") has nothing to learn.
    const heard = said.filter((m) => m.role === 'user').reduce((n, m) => n + m.content.length, 0);
    if (why !== 'quit' && heard >= MIN_LEARN_CHARS) {
      try { Promise.resolve(onEnd(said, why)).catch((err) => console.error('[live] memory pass', err?.message)); } catch (err) { console.error('[live] memory pass', err?.message); }
    }
    return true;
  }

  async function fail(reason, message) {
    if (brain) { hangUp(reason); log('live_error', { reason, message: String(message ?? '').slice(0, 200) }); }
    failed(reason, message);
    const voice = reason === 'silent' || reason === 'dropped' ? otherVoice() : null; // another voice model of the same service
    if (voice) {
      if (!(await ask({ placeholder: tryVoice(reason, service(), voice), choices: [`Use ${voice.name}`, 'Not now'] }))) return;
      voice.use();
      return void (brain || opening || api.toggle());
    }
    const yes = await ask({ placeholder: liveErrorText(reason, service(), other()), choices: [SWITCH_TO_CLASSIC, 'Not now'] });
    if (yes) toClassic();
  }

  const api = {
    get open() { return !!brain || opening; },
    /** What they said this turn, as far as it was heard; '' between turns. */
    said: () => words.user.text.trim(),
    /** The last things said in the call, oldest first, for whoever takes a task over. */
    recent(n = 12) {
      const all = messages.flatMap((m) => (m.role === 'user' ? [{ who: 'user', text: m.content }] : m.role === 'assistant' && m.content[0]?.type === 'text' ? [{ who: 'jarvis', text: m.content[0].text }] : []));
      for (const who of ['user', 'jarvis']) { const t = words[who].text.slice(words[who].kept).trim(); if (t) all.push({ who, text: t }); }
      return all.slice(-n);
    },
    /** Whether a wake word may open a call now: none is open, and her last voice has had time to play out. */
    wakeOk() { return !brain && !opening && now() >= wakeAfter; },
    /** Opens the call, or hangs up the open one. */
    async toggle() {
      if (brain) return hangUp('tap');
      if (opening) return hangUp('tap');
      const me = ++call;
      opening = true;
      ui({ kind: 'live', state: 'connecting', hint: 'Live · Connecting…' });
      let b;
      try { b = await makeBrain((e) => onEvent(me, e)); } catch (err) {
        if (me !== call) return;
        dropOpening();
        return fail('network', err?.message);
      }
      if (me !== call) return b.stop(); // hung up (a mode switch, sleep) while it was being made
      opening = false;
      brain = b;
      gate = createEchoGate((d) => b.pushAudio(d));
      stats = newStats(); silences = 0;
      noiseIn = null; loudMs = 0; loudAt = voiceFrom = 0; sounded = false;
      messages = []; words = { user: { text: '', kept: 0 }, jarvis: { text: '', kept: 0 } };
      used = model();
      log('live_start', { model: used });
      await b.start();
    },
    hangUp,
    /** What can be seen has changed (the screen, or the camera instead): the listening bubble says so, unless their words are in it. */
    seesChanged() { if (brain && ready && brain.state === 'listening' && !words.user.text) ui({ kind: 'live', state: 'listening', hint: hint() }); },
    /** A problem outside the call itself (the helper's mic): hang up and show the card. */
    fail,
    pcm(data) {
      if (!brain) return;
      const { rms, ms } = frameLevel(data);
      gate.push(data, rms, ms, !!speechId || !!pause || now() < talkEnd + ECHO_TAIL_MS);
      if (rms >= TALKING_RMS) { loudAt = now(); clock.loud(); watch?.talking(); }
      stats.ms += ms; stats.sq += rms * rms * ms; stats.peak = Math.max(stats.peak, rms);
      if (speechId || now() < talkEnd) { stats.herMs += ms; stats.herSq += rms * rms * ms; } else if (stats.rest.length < REST_FRAMES) stats.rest.push(rms);
      if (!speechId || pause || speechId === noiseIn || stats.cuts - stats.cutsReal >= NOISES_MAX) { loudMs = 0; return; }
      loudMs = rms >= cutIn.rms ? loudMs + ms : 0;
      if (loudMs < cutIn.holdMs) return;
      // He may be talking over her: she pauses now. Gemini's `interrupted` ends the reply; without it she goes on.
      loudMs = 0; stats.cuts++;
      const id = speechId;
      pause = { at: now(), timer: setTimeout(() => { noiseIn = id; goOn(); }, cutIn.waitMs) };
      ui({ kind: 'speech', hold: true });
    },
    pushImage(data, mimeType) { brain?.pushImage(data, mimeType); },
    /** A crop for the call: straight in when it is up, held until it is listening while it connects, and it opens a call when there is none. */
    async look(data, mimeType) {
      pending.push([data, mimeType]);
      if (!brain && !opening) await this.toggle();
      if (brain && ready) for (const [d, m] of pending.splice(0)) brain.pushImage(d, m);
    },
    /** draw's speak() while the call is open: the line is said by her after the tool answers ('later'). */
    say: () => (brain ? 'later' : false),
    /**
     * draw's overlay messages while the call is open: a segment is held until her voice for it (true: held). The tool
     * is told it started, so it answers and she can say the lines.
     */
    holdDraw(m) {
      if (!brain || m?.kind !== 'agent' || m.e?.type !== 'draw') return false;
      const { id, seg } = m.e;
      if (!held.has(id)) held.set(id, { segs: [], answered: false, timer: null });
      held.get(id).segs.push(m);
      holdTimer(id);
      setImmediate(() => inkStarted(id, seg)); // after draw starts waiting for it
      return true;
    },
    /** Busy: a call is open and something is going on in it (she's talking or thinking, or a tool runs). */
    busy: () => !!brain && !brain.quiet(),
    /** A background agent's news for the open call; false when there's no call to take it, or it takes no text. */
    news(text) { return !!brain && brain.news(text) !== false; },
  };
  return api;
}

/**
 * Holding the highlight keys (⌃⌘) in Live (the voice helper's live_open): open the call right away, so she listens
 * while the circle is drawn. quiet runs first, to stop a Classic reply. An open call is left as it is (a hold never
 * hangs up). True: a call was opened.
 */
export async function openForHighlight(call, { quiet = () => {} } = {}) {
  if (call.open) { heldOpen.delete(call); return false; }
  heldOpen.add(call);
  quiet();
  await call.toggle();
  return true;
}

// The calls the latest highlight hold opened (openForHighlight), so a shortcut caught later hangs up only those.
const heldOpen = new WeakSet();

/**
 * The highlight hold was a shortcut after all (a slow ⌃⌘Q, a ⌃⌘-click; the voice helper's live_cancel): hang up the
 * call that hold opened, even while it's still connecting. A call that was already open is left alone. True: hung up.
 */
export function cancelHighlightOpen(call) {
  if (!heldOpen.has(call)) return false;
  heldOpen.delete(call);
  return call.hangUp('shortcut');
}

/**
 * A circle drawn with the highlight keys in a call (the voice helper's live_look): the circled shot goes in as a look, the
 * same as ⌃⌥A's crop, so it opens a call when there is none. prepare/read/remove: the file steps (sidekick passes
 * fitImage and node:fs); the file is the helper's temp shot and is removed either way. quiet: run before a call opens,
 * to stop a Classic reply still streaming or speaking. False: no area to look at.
 */
export async function lookAtArea(call, area, { prepare = async () => {}, read, remove = () => {}, quiet = () => {} }) {
  const file = area?.file;
  if (typeof file !== 'string' || !file) return false;
  try {
    if (!call.open) quiet(); // opening a call: stop a Classic reply first, the same as a tap of the talk chord
    await prepare(file);
    await call.look(await read(file), 'image/png');
    return true;
  } finally { remove(file); }
}
