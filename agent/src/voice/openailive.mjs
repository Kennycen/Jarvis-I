// @ts-check
// An OpenAI Realtime call with the shape live.mjs expects of a Gemini Live session, so the rest of a Live call (tools,
// captions, cutting in, the panel) is the same for both. It turns the microphone's 16 kHz into the 24 kHz OpenAI
// wants, OpenAI's events into Gemini-shaped messages, and answers back the other way. There's no resuming a dropped
// OpenAI call, so a drop ends it (live.mjs says so).
import { OPENAI_DEFAULT_VOICE, OPENAI_LIVE_MODEL, OPENAI_RATE, openRealtime, openaiAccount } from './realtime.mjs';

const AUTO_MS = 3000; // OpenAI answers what they said by itself: how long that may take to begin
const KEEP_FRAMES = 2; // pictures from watching the screen that stay in the call: each is billed with every answer
const OPEN_MS = 12_000, HEARD_MS = 2500; // how long opening may take; how long a turn's end waits for the words you said

/** 16 kHz to 24 kHz 16-bit mono, straight lines between samples; keeps its place from one piece to the next. */
export function upsampler() {
  let last = 0, pos = 1; // where the next sample falls, counted from `last` (0) to the new piece (1…)
  return (/** @type {Buffer} */ b) => {
    const n = b.length >> 1, out = [];
    const at = (/** @type {number} */ i) => (i === 0 ? last : b.readInt16LE((i - 1) * 2));
    for (; pos < n + 1e-9 && n; pos += 2 / 3) { const i = Math.floor(pos + 1e-9), f = Math.max(0, pos - i), a = at(i); out.push(Math.round(a + (i < n ? at(i + 1) - a : 0) * f)); }
    if (n) { last = b.readInt16LE((n - 1) * 2); pos -= n; }
    const r = Buffer.alloc(out.length * 2);
    out.forEach((v, i) => r.writeInt16LE(v, i * 2));
    return r;
  };
}

/** Gemini's tool list as OpenAI's. @param {any} tools */
export const realtimeTools = (tools) => (tools ?? []).flatMap((/** @type {any} */ t) => (t.functionDeclarations ?? []).map((/** @type {any} */ f) => {
  const { $schema, ...parameters } = f.parametersJsonSchema ?? { type: 'object', properties: {} };
  return { type: 'function', name: f.name, description: f.description, parameters };
}));

/**
 * connect(params) for createLive, with an OpenAI key.
 * @param {string} key @param {{ WebSocketImpl?: any, account?: typeof openaiAccount, now?: () => number, heardMs?: number, log?: (m: string) => void }} [opts]
 */
export const openaiConnect = (key, { WebSocketImpl = globalThis.WebSocket, account = openaiAccount, now = Date.now, heardMs = HEARD_MS, log = (m) => console.error('[live]', m) } = {}) => (/** @type {any} */ params) => new Promise((resolve, reject) => {
  const { callbacks, config } = params;
  const ws = openRealtime(key, params.model || OPENAI_LIVE_MODEL, WebSocketImpl);
  const send = (/** @type {any} */ m) => { if (ws.readyState === 1) ws.send(JSON.stringify(m)); };
  const tell = (/** @type {any} */ m) => callbacks.onmessage(m);
  const up = upsampler();
  let ready = false, over = false;
  /** @type {string | null} */ let active = null; // the reply being made
  let wanted = false; // a reply is due as soon as nothing is in its way
  let speaking = false; // they're talking: nobody answers now
  /** @type {any} */ let auto = null; // OpenAI is about to answer what they said (a timer, in case it doesn't)
  const cut = new Set(); // replies you talked over: what still arrives of them is dropped
  /** @type {Set<string>} */ const calls = new Set(); // tool calls not answered yet
  /** @type {Set<string>} */ const unheard = new Set(); // things you said whose words haven't come yet
  /** @type {Set<string>} */ const partly = new Set(); // …whose words came in pieces
  /** @type {(() => void) | null} */ let ending = null; // a turn's end, waiting for those words
  /** @type {any} */ let endTimer = null;
  let playing = { item: '', from: 0, ms: 0 }, playEnd = 0; // the voice you're hearing: which item, since when, how long

  const timer = setTimeout(() => stop(new Error('OpenAI took too long to answer')), OPEN_MS);
  /** @param {Error} err */
  function stop(err) {
    if (over) return;
    over = true; clearTimeout(timer); clearTimeout(endTimer); autoOver();
    try { ws.close(); } catch {}
    if (ready) callbacks.onclose({ reason: err.message }); else reject(err);
  }
  // OpenAI refuses a second reply while one is being made, and answers what they say by itself, with everything told so far.
  const reply = () => {
    if (speaking) return;
    if (active || auto) wanted = true; else { wanted = false; active = 'asked'; send({ type: 'response.create' }); }
  };
  const autoOver = () => { clearTimeout(auto); auto = null; };
  const finishTurn = () => { clearTimeout(endTimer); const f = ending; ending = null; f?.(); };
  const heard = (/** @type {string} */ id) => { unheard.delete(id); if (!unheard.size) finishTurn(); };

  // You started talking: whatever is still playing or being made stops, and OpenAI is told how much of it you heard.
  function cutIn() {
    finishTurn();
    if (!active && now() >= playEnd) return;
    if (active) cut.add(active);
    if (playing.item && now() < playEnd) send({ type: 'conversation.item.truncate', item_id: playing.item, content_index: 0, audio_end_ms: Math.max(0, Math.min(Math.round(playing.ms), Math.round(now() - playing.from))) });
    playEnd = 0; playing = { item: '', from: 0, ms: 0 };
    tell({ serverContent: { interrupted: true, turnComplete: true } });
  }

  /** @param {any} r a finished reply */
  function done(r) {
    const mine = !cut.delete(r.id) && r.status !== 'cancelled';
    active = null;
    if (r.status === 'failed') return stop(new Error(errorText(r.status_details?.error) || 'OpenAI could not answer'));
    const asked = mine && r.status === 'completed' ? (r.output ?? []).filter((/** @type {any} */ o) => o.type === 'function_call') : [];
    const good = [];
    for (const c of asked) {
      try { good.push({ id: c.call_id, name: c.name, args: JSON.parse(c.arguments || '{}') }); calls.add(c.call_id); } catch { answer(c.call_id, { error: "Those arguments weren't valid JSON. Nothing was done; call it again." }); }
    }
    if (good.length) tell({ toolCall: { functionCalls: good } });
    else if (asked.length) reply();
    else if (mine) {
      ending = () => tell({ serverContent: { turnComplete: true } });
      if (unheard.size) endTimer = setTimeout(finishTurn, heardMs); else finishTurn();
    }
    if (wanted && !active) reply();
  }
  const answer = (/** @type {string} */ id, /** @type {any} */ out) => send({ type: 'conversation.item.create', item: { type: 'function_call_output', call_id: id, output: JSON.stringify(out) } });
  const errorText = (/** @type {any} */ e) => [e?.code, e?.message].filter(Boolean).join(': ');

  ws.onmessage = (/** @type {any} */ ev) => {
    if (over) return;
    let m; try { m = JSON.parse(String(ev.data)); } catch { return; }
    const theirs = cut.has(m.response_id);
    switch (m.type) {
      case 'session.created': {
        const sys = config.systemInstruction;
        return send({ type: 'session.update', session: { type: 'realtime', instructions: typeof sys === 'string' ? sys : (sys?.parts ?? []).map((/** @type {any} */ p) => p.text).join('\n'),
          output_modalities: ['audio'], tools: realtimeTools(config.tools), tool_choice: 'auto',
          audio: { input: { format: { type: 'audio/pcm', rate: OPENAI_RATE }, turn_detection: { type: 'semantic_vad', create_response: true, interrupt_response: true }, transcription: { model: 'gpt-transcribe' } },
            output: { format: { type: 'audio/pcm', rate: OPENAI_RATE }, voice: config.speechConfig?.voiceConfig?.prebuiltVoiceConfig?.voiceName || OPENAI_DEFAULT_VOICE } } } });
      }
      case 'session.updated':
        if (!ready) { ready = true; clearTimeout(timer); resolve(session); }
        return;
      case 'input_audio_buffer.speech_started': speaking = true; wanted = false; return cutIn();
      case 'input_audio_buffer.speech_stopped': speaking = false; autoOver(); auto = setTimeout(() => { auto = null; if (wanted) reply(); }, AUTO_MS); return;
      case 'input_audio_buffer.committed': {
        speaking = false; autoOver(); auto = setTimeout(() => { auto = null; if (wanted) reply(); }, AUTO_MS);
        // What they said is a request of its own from here on, before its words have arrived.
        unheard.add(m.item_id);
        if (calls.size) { // as Gemini does: talking over a tool drops it
          const ids = [...calls]; calls.clear();
          for (const id of ids) answer(id, { error: 'Stopped: they spoke before it was done.' });
          tell({ toolCallCancellation: { ids }, serverContent: { turnComplete: true } });
        }
        return tell({ turnStart: true });
      }
      case 'conversation.item.input_audio_transcription.delta':
        if (m.delta) { partly.add(m.item_id); tell({ serverContent: { inputTranscription: { text: m.delta } } }); }
        return;
      case 'conversation.item.input_audio_transcription.completed':
        if (!partly.delete(m.item_id) && m.transcript) tell({ serverContent: { inputTranscription: { text: m.transcript } } });
        return heard(m.item_id);
      case 'conversation.item.input_audio_transcription.failed': partly.delete(m.item_id); return heard(m.item_id);
      case 'response.created':
        autoOver();
        if (cut.delete('asked')) { cut.add(m.response.id); send({ type: 'response.cancel', response_id: m.response.id }); } // talked over before it had a name
        active = m.response.id; return;
      case 'response.output_audio.delta': {
        if (theirs || !m.delta) return;
        const ms = Buffer.byteLength(m.delta, 'base64') / 2 / (OPENAI_RATE / 1000);
        if (playing.item !== m.item_id) playing = { item: m.item_id, from: Math.max(now(), playEnd), ms: 0 };
        playing.ms += ms; playEnd = Math.max(now(), playEnd) + ms;
        return tell({ serverContent: { modelTurn: { parts: [{ inlineData: { data: m.delta, mimeType: `audio/pcm;rate=${OPENAI_RATE}` } }] } } });
      }
      case 'response.output_audio_transcript.delta': if (!theirs && m.delta) tell({ serverContent: { outputTranscription: { text: m.delta } } }); return;
      case 'response.done': return done(m.response ?? {});
      case 'error':
        // Most mean one message was refused and the call goes on; before it's up, or about the key or credit, it can't.
        log(errorText(m.error));
        if (!ready || /quota|api_key|session_expired|authentication/i.test(errorText(m.error))) stop(new Error(errorText(m.error)));
        else if (/already_has_active_response/.test(errorText(m.error))) { if (active === 'asked') { active = null; cut.delete('asked'); } wanted = true; }
        else if (active === 'asked') { active = null; cut.delete('asked'); } // the reply asked for isn't coming
    }
  };
  ws.onerror = () => {}; // a close follows
  ws.onclose = async (/** @type {any} */ e) => {
    if (over) return;
    if (ready) { over = true; clearTimeout(endTimer); autoOver(); return callbacks.onclose({ code: e?.code, reason: e?.reason }); }
    // Refused before it opened; the socket doesn't say why.
    const a = await account(key);
    stop(new Error(!a.ok && a.reason === 'key' ? 'invalid_api_key: unauthorized' : e?.reason || "I couldn't reach OpenAI"));
  };

  /** @type {string[]} */ const frames = [];
  let frameNo = 0;
  const session = {
    /** A picture from watching the screen: only the newest few stay. @param {{ data: string, mimeType: string }} v */
    sendFrame(v) {
      const id = `watch_${String(++frameNo).padStart(6, '0')}`;
      send({ type: 'conversation.item.create', item: { id, type: 'message', role: 'user', content: [{ type: 'input_image', image_url: `data:${v.mimeType};base64,${v.data}` }] } });
      frames.push(id);
      while (frames.length > KEEP_FRAMES) send({ type: 'conversation.item.delete', item_id: frames.shift() });
    },
    /** @param {any} m */
    sendRealtimeInput(m) {
      if (m.audio) return send({ type: 'input_audio_buffer.append', audio: up(Buffer.from(m.audio.data, 'base64')).toString('base64') });
      const content = m.video ? { type: 'input_image', image_url: `data:${m.video.mimeType};base64,${m.video.data}` } : { type: 'input_text', text: m.text };
      send({ type: 'conversation.item.create', item: { type: 'message', role: 'user', content: [content] } });
      if (!m.video) reply(); // a picture waits for words about it
    },
    /** @param {any} m */
    sendToolResponse({ functionResponses }) {
      let any = false;
      for (const r of functionResponses) if (calls.delete(r.id)) { any = true; answer(r.id, r.response); }
      if (any && !calls.size) reply(); // one answer once everything it asked for is in
    },
    close() { over = true; clearTimeout(timer); clearTimeout(endTimer); autoOver(); try { ws.close(); } catch {} },
  };
});
