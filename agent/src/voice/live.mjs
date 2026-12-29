// One Gemini Live call (speech to speech over one open socket, with the user's own AI Studio key). Mic audio goes in
// as 16 kHz PCM, her voice comes back as 24 kHz PCM, and Gemini's own voice activity detection decides when you've
// stopped and when you cut in. Calls outlive Google's session limit: the server hands out resumption handles, and a
// goAway or a drop reconnects with the last good one. The socket is injected (connect has the SDK's shape,
// ai.live.connect), so tests drive a fake one, and an OpenAI call (openailive.mjs) looks the same from here. Everything Jarvis-specific (prompt, tools, playback, the panel) stays
// with the caller; this only reports what happened through emit():
//   {type:'state', state}          connecting | listening | thinking | speaking | closed
//   {type:'turn'}                  their new turn: the first words heard after her last turn ended (before its caption)
//   {type:'audio', id, rate, pcm}  a chunk of her voice (base64 PCM16 mono); one id per reply
//   {type:'audioEnd', id}          that reply's audio is all here
//   {type:'caption', who, text, done}  who: user | jarvis; text is the whole turn so far; done at the turn's end
//   {type:'interrupted'}           you cut in: stop playback now
//   {type:'toolCall', calls}       [{id, name, args}]; answer with respond()
//   {type:'toolCancel', ids}       Gemini dropped those calls (you cut in), or the call that asked is gone: abort them
//   {type:'silent', why, reason}  they were heard and nothing came back. why: empty (the turn ended without a word or an
//                                  action) | none (nothing at all) | tool (nothing after a tool's answer) | stall (her voice broke off) |
//                                  more (Google waits for more words); reason: Gemini's own. quiet: this model may do that on purpose
//   {type:'error', reason, message}  reason: key | quota | network | dropped; the call is over
import { DEFAULT_LIVE_MODEL, mayStayQuiet } from './voicemode.mjs';

export const LIVE_IN_RATE = 16000;
export const LIVE_OUT_RATE = 24000;
const RETRIES = 3; // reconnects in a row with nothing heard back before giving up
// The service broke or the line did ("Internal error occurred."), as opposed to a refusal or a normal goodbye.
const FAULTS = [1006, 1011, 1012, 1013, 1014];
// How long nothing may come back before it's called silence (ms). empty: after a turn that ended with nothing in it (their
// words can come in just before the end of her last turn, so the answer gets a moment). The first voice took 1.7 to 2.9 s in
// real calls. late: words this soon after an answered turn still belong to it.
const SILENCE = { empty: 6000, none: 12_000, tool: 20_000, late: 1500, stall: 12_000 };
const WORDS_MIN = 6; // characters heard: "uh" needs no answer

// The real socket, loaded only when a call is made.
export const geminiConnect = (key, load = () => import('@google/genai')) => async (params) => {
  const { GoogleGenAI } = await load();
  // v1alpha on purpose: @google/genai 3.0.0 defaults to v1, which has no Live endpoint (websocket handshake 404s).
  return new GoogleGenAI({ apiKey: key, httpOptions: { apiVersion: 'v1alpha' } }).live.connect(params);
};

export function reasonFor(text) {
  const s = String(text ?? '');
  if (/api[ _-]?key|permission[ _-]?denied|unauthori[sz]ed|response: 40[13]\b/i.test(s)) return 'key';
  if (/quota|resource[ _-]?exhausted|rate[ -]?limit/i.test(s)) return 'quota';
  return null;
}

const b64 = (x) => (typeof x === 'string' ? x : Buffer.from(x.buffer ?? x, x.byteOffset ?? 0, x.byteLength ?? x.length).toString('base64'));
/** A value, or a function returning it (read each time). */
export const val = (x) => (typeof x === 'function' ? x() : x);

/**
 * key, systemInstruction and tools may be values or functions (read again on every connect, so a reconnect gets
 * fresh context). language: the one she speaks in, a code like 'en-US' (a value or a function, '' for none); when the
 * service refuses it, the call opens without. connect defaults to the real Gemini socket for the key.
 */
export function createLive({ emit, key, model = DEFAULT_LIVE_MODEL, voice, language = '', systemInstruction = '', tools, connect, silence = SILENCE }) {
  let session = null, gen = 0, handle = null, stopped = true, tries = 0;
  let turn = 0, audioOut = false, heard = '', said = '';
  let userTurn = true; // the next words heard start a new turn of theirs
  let refreshed = false; // opened again after a fault: once a call
  const owed = new Set(); // tool calls not answered yet, by id
  let noLanguage = false, heardBack = false; // the service refused the language; it has said something on this connection
  // They are waiting for her: `due` runs until she says or does something. out: she has, this turn.
  let due = null, dueFor = '', out = false;
  let told = false, answeredAt = 0, marksTurns = false, toolTurn = false; // told: this silence is reported; toolTurn: the turn that asked for an action is still open
  const settle = () => { clearTimeout(due); due = null; };
  const expect = (why, ms, reason = '') => {
    settle(); dueFor = why;
    // A model that answers only when it's spoken to: nothing at all can be its choice, stopping half way can't.
    const quiet = () => !reason && mayStayQuiet(model) && live.state === 'listening' && dueFor !== 'tool' && !nudged;
    const report = () => { due = null; told = true; if (!stopped) emit({ type: 'silent', why, reason, ...(quiet() ? { quiet: true } : {}) }); };
    if (ms) { due = setTimeout(report, ms); due.unref?.(); } else report(); // waiting for her never keeps the program running
  };
  const answers = () => { out = true; settle(); };
  // More has to come, or the end of the turn. She makes her voice faster than it plays, and the end may come only when it has
  // been heard: the wait starts after the sound there is. made: she is done making it, so nothing more has to come.
  let playsUntil = 0, made = false;
  const talks = () => { answers(); if (!owed.size && !made) expect('stall', silence.stall + Math.max(0, playsUntil - Date.now())); };
  let nudged = false; // asked again for an answer: then nothing isn't a choice
  // What came back in this call, for the log: kinds and counts, never words ("words×3 thought voice×31 end").
  const seen = [];
  const note = (kind) => { const last = seen.at(-1); if (last?.kind === kind) last.n++; else { seen.push({ kind, n: 1 }); if (seen.length > 60) seen.shift(); } };
  const live = { state: 'closed' };
  const setState = (s) => { if (live.state !== s) { live.state = s; emit({ type: 'state', state: s }); } };
  // Hangs up: the session is closed and anything still arriving from it is ignored.
  const hangUp = () => {
    stopped = true; gen++; settle();
    try { session?.close(); } catch {}
    session = null;
  };
  const fail = (reason, message) => {
    hangUp();
    emit({ type: 'error', reason, message: String(message || reason) });
    setState('closed');
  };
  const endTurn = () => {
    if (heard) emit({ type: 'caption', who: 'user', text: heard, done: true });
    if (said) emit({ type: 'caption', who: 'jarvis', text: said, done: true });
    if (audioOut) emit({ type: 'audioEnd', id: `live-${turn}` });
    if (out) answeredAt = Date.now();
    heard = said = ''; audioOut = told = toolTurn = made = false; turn++; userTurn = true;
    out = marksTurns && out; // OpenAI marks a new turn itself, and may send the words of this one much later
  };

  const languageNow = () => (noLanguage ? '' : val(language) || '');
  // Whether a connection ended because of the language: then it is left out from here on.
  const languageRefused = (why) => { if (heardBack || handle || !languageNow() || reasonFor(why) || !/\b1007\b|language/i.test(why)) return false; noLanguage = true; return true; };

  const config = () => ({
    responseModalities: ['AUDIO'],
    ...(voice || languageNow() ? { speechConfig: { ...(languageNow() ? { languageCode: languageNow() } : {}), ...(voice ? { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } } : {}) } } : {}),
    systemInstruction: val(systemInstruction),
    ...(val(tools) ? { tools: val(tools) } : {}),
    inputAudioTranscription: {},
    outputAudioTranscription: {},
    contextWindowCompression: { slidingWindow: {} },
    sessionResumption: handle ? { handle } : {},
    realtimeInputConfig: { automaticActivityDetection: { disabled: false } },
  });

  function onMessage(m) {
    tries = 0; heardBack = true;
    if (m.sessionResumptionUpdate?.resumable && m.sessionResumptionUpdate.newHandle) handle = m.sessionResumptionUpdate.newHandle;
    if (m.goAway) { if (handle) open(true); return; }
    // turnStart: an OpenAI call knows a new turn has begun before it has the words.
    if (m.turnStart) { marksTurns = true; out = told = false; }
    if (userTurn && (m.turnStart || m.serverContent?.inputTranscription?.text)) { userTurn = told = nudged = false; emit({ type: 'turn' }); }
    if (m.toolCall) {
      note('action'); answers(); toolTurn = true;
      setState('thinking');
      for (const f of m.toolCall.functionCalls ?? []) owed.add(f.id);
      emit({ type: 'toolCall', calls: (m.toolCall.functionCalls ?? []).map(({ id, name, args }) => ({ id, name, args: args ?? {} })) });
    }
    if (m.toolCallCancellation) emit({ type: 'toolCancel', ids: m.toolCallCancellation.ids ?? [] });
    const c = m.serverContent;
    if (!c) return;
    if (c.interrupted) {
      note('cut');
      emit({ type: 'interrupted' });
      audioOut = out = made = false; playsUntil = 0; said = ''; turn++; settle();
      setState('listening');
    }
    if (c.inputTranscription?.text) {
      note('words'); heard += c.inputTranscription.text;
      emit({ type: 'caption', who: 'user', text: heard, done: false });
      if (!out && !told && !owed.size && Date.now() - answeredAt > silence.late && heard.trim().length >= WORDS_MIN) expect('none', silence.none);
    }
    for (const p of c.modelTurn?.parts ?? []) {
      const d = p.inlineData;
      if (!d?.data || !/^audio\//.test(d.mimeType ?? '')) { note(p.thought ? 'thought' : p.text ? 'text' : 'other'); continue; }
      const rate = Number(d.mimeType.match(/rate=(\d+)/)?.[1]) || LIVE_OUT_RATE;
      playsUntil = Math.max(playsUntil, Date.now()) + (Buffer.byteLength(d.data, 'base64') / 2 / rate) * 1000;
      note('voice'); audioOut = true; made = false; talks();
      setState('speaking');
      emit({ type: 'audio', id: `live-${turn}`, rate, pcm: d.data });
    }
    // Thinking starts with her first output that isn't already her voice (or a tool call), never while they still talk.
    if (live.state === 'listening' && (c.modelTurn?.parts?.length || c.outputTranscription?.text)) setState('thinking');
    if (c.outputTranscription?.text) {
      said += c.outputTranscription.text; talks();
      emit({ type: 'caption', who: 'jarvis', text: said, done: false });
    }
    if (c.generationComplete && out && !owed.size) { note('made'); made = true; if (dueFor === 'stall') settle(); }
    if (c.turnComplete) {
      // After a tool's answer a quiet end is fine: the thing is done. One that failed isn't.
      const why = /UNSPECIFIED/.test(c.turnCompleteReason ?? '') ? '' : c.turnCompleteReason ?? '';
      const waiting = !out && !told && (due ? dueFor !== 'tool' || !!why : heard.trim().length >= WORDS_MIN);
      note(`end${why ? `:${why}` : ''}${c.waitingForInput ? ':waiting' : ''}`);
      endTurn(); setState('listening');
      // Gemini says why only sometimes. It wants to hear more: they get longer, and then it's silence too.
      if (!waiting) settle();
      else if (why === 'NEED_MORE_INPUT' || c.waitingForInput) expect('more', silence.none);
      else expect('empty', why ? 0 : silence.empty, why);
    }
  }

  function onClose(e) {
    const why = reasonFor(e?.reason);
    if (why) return fail(why, e.reason);
    if (languageRefused(`${e?.code ?? ''} ${e?.reason ?? ''}`)) return open(false);
    if (handle) return open(true);
    if (refreshed || !FAULTS.includes(e?.code)) return fail('dropped', e?.reason || `The Live call closed (code ${e?.code ?? '?'})`);
    // Nothing to resume: a new call, once. It knows nothing of the old one, so that one's turn and actions end here.
    refreshed = true;
    if (owed.size) { emit({ type: 'toolCancel', ids: [...owed] }); owed.clear(); }
    endTurn();
    open(false);
  }

  // Opens a connection (a resumption when resuming); the one before it, if any, is hung up and ignored from then on.
  async function open(resuming) {
    if (resuming && ++tries > RETRIES) return fail('dropped', 'The Live call kept dropping');
    const g = ++gen, old = session;
    let ready = false; // until connect() returns, a failure comes back as its error, not as a close
    session = null; heardBack = false;
    try { old?.close(); } catch {}
    if (!resuming) setState('connecting');
    const k = val(key);
    if (!k) return fail('key', 'No key for the Live call');
    try {
      const s = await (connect ?? geminiConnect(k))({
        model,
        config: config(),
        callbacks: {
          onmessage: (m) => { if (g === gen && !stopped) onMessage(m); },
          onerror: () => {}, // a close always follows; that's where it's handled
          onclose: (e) => { if (ready && g === gen && !stopped) onClose(e); },
        },
      });
      if (g !== gen || stopped) { try { s.close(); } catch {} return; }
      session = s; ready = true;
      setState('listening');
    } catch (err) {
      if (g !== gen || stopped) return;
      if (languageRefused(String(err?.message ?? ''))) return open(false);
      fail(reasonFor(err?.message) ?? 'network', err?.message);
    }
  }

  const send = (fn, m) => { if (!session || stopped) return false; return session[fn](m) !== false; };
  return Object.assign(live, {
    async start() {
      if (!stopped) return;
      stopped = false; handle = null; tries = 0; userTurn = true; refreshed = made = false; playsUntil = 0; owed.clear();
      await open(false);
    },
    stop() {
      if (stopped) return;
      hangUp();
      setState('closed');
    },
    /** Mic audio: 16 kHz 16-bit mono PCM, as bytes or base64. */
    pushAudio(pcm) { send('sendRealtimeInput', { audio: { data: b64(pcm), mimeType: `audio/pcm;rate=${LIVE_IN_RATE}` } }); },
    /** One picture (a screenshot or a crop) into the call. */
    pushImage(data, mimeType = 'image/png') { send('sendRealtimeInput', { video: { data: b64(data), mimeType } }); },
    /** One picture from watching the screen (base64 JPEG). False: it didn't go in, there is no connection right now. */
    pushFrame(data) {
      const video = { data, mimeType: 'image/jpeg' };
      return session?.sendFrame ? send('sendFrame', video) : send('sendRealtimeInput', { video });
    },
    /** A line of text for her to take in and answer (e.g. a background agent's news). */
    pushNote(text) { send('sendRealtimeInput', { text: String(text) }); },
    /** Asks for the answer that didn't come. False: it couldn't go in. */
    nudge(text) { if (send('sendRealtimeInput', { text: String(text) }) === false) return false; note('asked again'); out = told = false; nudged = true; expect('none', silence.none); return true; },
    /** Tool results: [{id, name, response}] with the ids from toolCall. */
    trace: () => seen.map(({ kind, n }) => (n > 1 ? `${kind}×${n}` : kind)).join(' '),
    respond(functionResponses) { note('done'); for (const r of functionResponses) owed.delete(r.id); send('sendToolResponse', { functionResponses }); if (toolTurn && !owed.size && session && !stopped) { out = false; expect('tool', silence.tool); } },
  });
}
