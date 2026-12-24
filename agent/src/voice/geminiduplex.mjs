// @ts-check
// A Live call with Google's voice that listens while it talks (gemini-live-duplex-1), with the shape live.mjs expects of
// a Gemini Live session. It runs on Google's Live Interactions API, which is another protocol than the ordinary call's:
// - The sound must never stop, or the call stalls and ends: silence is sent while the microphone says nothing.
// - Google doesn't say when they cut in, and drops no tool call for it. Their words starting are the sign, so her voice
//   and the tools at work are stopped here, and "stop" on its own stops everything (onStop).
// - It takes no text, and pictures only as JPEG.
// - When Google moves the call to another machine it is picked up there, by its id.
//
// Ported from Freefall's src/freefall/live/interactions.py and agent.py (https://github.com/walidboulanouar/freefall), under
// this licence:
//
// MIT License. Copyright (c) 2026 Freefall contributors
// Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
// documentation files (the "Software"), to deal in the Software without restriction, including without limitation the
// rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit
// persons to whom the Software is furnished to do so, subject to the following conditions: The above copyright notice and
// this permission notice shall be included in all copies or substantial portions of the Software.
// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE
// WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
// COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR
// OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
import { realtimeTools } from './openailive.mjs';
import { LIVE_IN_RATE, LIVE_OUT_RATE, reasonFor } from './live.mjs';
import { isStop } from './stopwords.mjs';

export const DUPLEX_MODEL = 'gemini-live-duplex-1';
const URL = 'wss://generativelanguage.googleapis.com/v1beta/interactions/live'; // the key goes in a header, never here
const OPEN_MS = 12_000, SILENCE_MS = 100, SLACK_MS = 300; // SLACK: her voice may be heard a little after it should be over
const RETRY_MS = [0, 500, 1500];
const KEEP_ANSWERS = 64;
const CUT_OFF = { error: 'Stopped: they spoke before it was done.' }, AFTER_STOP = { error: 'Not done: they said stop. Do nothing more until they ask again.' };

/** @param {any} params what live.mjs opens a call with @param {boolean} withVoice */
function createEvent({ model, config }, withVoice) {
  const voice = withVoice ? config.speechConfig?.voiceConfig?.prebuiltVoiceConfig?.voiceName : null;
  const sys = config.systemInstruction, tools = realtimeTools(config.tools);
  return {
    event_type: 'interaction.create', model: model || DUPLEX_MODEL, store: false,
    generation_config: { audio_config: { input_stream: `audio/pcm;rate=${LIVE_IN_RATE}` }, thinking_level: 'low', ...(voice ? { speech_config: [{ voice }] } : {}) },
    ...(sys ? { system_instruction: sys } : {}), ...(tools.length ? { tools } : {}),
  };
}

/**
 * connect(params) for createLive, with a Gemini key. toJpeg(base64, mime): a picture as a base64 JPEG. onStop(): they said
 * "stop" and nothing else.
 * @param {string} key
 * @param {{ WebSocketImpl?: any, toJpeg?: (data: string, mime: string) => Promise<string>, onStop?: () => void, now?: () => number, silenceMs?: number, log?: (m: string) => void }} [opts]
 */
export const duplexConnect = (key, { WebSocketImpl = globalThis.WebSocket, toJpeg = async (d) => d, onStop = () => {}, now = Date.now, silenceMs = SILENCE_MS, log = (m) => console.error('[live]', m) } = {}) => async (/** @type {any} */ params) => {
  const { callbacks } = params;
  const tell = (/** @type {any} */ m) => callbacks.onmessage(m);
  const clean = (/** @type {unknown} */ s) => String(s ?? '').replaceAll(key, '…').slice(0, 300);
  /** @type {any} */ let ws = null; // null: between two connections
  /** @type {any[]} */ let waiting = []; // for the next connection
  let id = '', over = false, tries = 0, sentAt = -Infinity;
  /** @type {Promise<unknown>} */ let pictures = Promise.resolve(); // pictures being turned into JPEG
  let turnOpen = false, muted = false, playEnd = -Infinity; // muted: after "stop", until they speak again
  /** @type {Map<string, { source: string, text: string }>} */ const words = new Map(); // what is being said, by transcript
  /** @type {Map<string, string>} */ const calls = new Map(); // tool calls at work: id → name
  /** @type {Map<string, any>} */ const answers = new Map(); // and the ones answered

  const put = (/** @type {any} */ m) => ws.send(JSON.stringify(m));
  /** Sound and pictures of the screen are only worth sending now; anything else waits for the connection. @param {any} m */
  const send = (m) => { if (over) return; if (ws) put(m); else waiting.push(m); };
  const live = (/** @type {any} */ m) => { if (over || !ws) return false; put(m); return true; };
  /** @param {string} callId @param {string} name @param {any} result */
  function answer(callId, name, result) {
    calls.delete(callId); answers.set(callId, result);
    if (answers.size > KEEP_ANSWERS) answers.delete(/** @type {string} */ (answers.keys().next().value));
    send({ event_type: 'function_result', call_id: callId, name, result, ...(result.error != null ? { is_error: true } : {}) });
  }
  /** Ends her turn, with the tools at work; her voice too when it can still be heard. @param {boolean} silence */
  function endTurn(silence) {
    const ids = [...calls.keys()];
    for (const [callId, name] of [...calls]) answer(callId, name, CUT_OFF);
    playEnd = -Infinity; turnOpen = false;
    tell({ ...(ids.length ? { toolCallCancellation: { ids } } : {}), serverContent: { ...(silence ? { interrupted: true } : {}), turnComplete: true } });
  }

  /** @param {any} m */
  function hear(m) {
    switch (m.event_type) {
      case 'output.transcript.start': {
        tries = 0;
        words.set(String(m.transcript_id), { source: m.source, text: '' });
        if (m.source !== 'user') return;
        muted = false;
        if (turnOpen || calls.size || now() < playEnd) endTurn(now() < playEnd + SLACK_MS);
        turnOpen = true;
        return tell({ turnStart: true });
      }
      case 'output.transcript.delta': {
        if (!m.text || m.transcription_type === 'interim') return;
        const w = words.get(String(m.transcript_id)), source = m.source ?? w?.source;
        if (w) w.text += m.text;
        if (source === 'user') tell({ serverContent: { inputTranscription: { text: m.text } } });
        else if (!muted) tell({ serverContent: { outputTranscription: { text: m.text } } });
        return;
      }
      case 'output.transcript.stop': {
        const w = words.get(String(m.transcript_id));
        words.delete(String(m.transcript_id));
        if ((w?.source ?? m.source) !== 'user') { if (!muted) { turnOpen = false; tell({ serverContent: { turnComplete: true } }); } return; }
        if (!isStop(w?.text)) return;
        muted = true;
        endTurn(true);
        return onStop();
      }
      case 'output.audio.append':
        if (!m.data || muted) return;
        tries = 0;
        playEnd = Math.max(now(), playEnd) + Buffer.byteLength(m.data, 'base64') / 2 / (LIVE_OUT_RATE / 1000);
        return tell({ serverContent: { modelTurn: { parts: [{ inlineData: { data: m.data, mimeType: `audio/pcm;rate=${LIVE_OUT_RATE}` } }] } } });
      case 'function_call': {
        const callId = String(m.call_id ?? m.id ?? ''), name = String(m.name ?? '');
        if (calls.has(callId)) return; // it answers when it's done
        if (answers.has(callId)) return answer(callId, name, answers.get(callId)); // asked again: never done twice
        if (muted) return answer(callId, name, AFTER_STOP);
        let args = m.arguments ?? {};
        if (typeof args === 'string') try { args = JSON.parse(args || '{}'); } catch { return answer(callId, name, { error: "Those arguments weren't valid JSON. Nothing was done; call it again." }); }
        calls.set(callId, name);
        return tell({ toolCall: { functionCalls: [{ id: callId, name, args }] } });
      }
      case 'interaction.requires_reconnection': return void again();
      case 'interaction.completed': case 'interaction.cancelled': case 'interaction.canceled': return stop('Google ended the call');
      case 'error': {
        const why = errorText(m);
        log(why);
        if (reasonFor(why)) stop(why); // otherwise it goes on, or a close follows
      }
    }
  }
  const errorText = (/** @type {any} */ m) => clean([m.error?.code, m.error?.message].filter(Boolean).join(': ') || 'error');
  /** The call is over, and not because it was hung up. @param {string} reason */
  function stop(reason) { if (over) return; shut(); callbacks.onclose({ reason: clean(reason) }); }
  function shut() { over = true; clearInterval(beat); const w = ws; ws = null; waiting = []; try { w?.close(); } catch {} }

  /** One connection, up once Google has answered the first message. @param {any} first */
  const open = (first) => new Promise((resolve, reject) => {
    const sock = new WebSocketImpl(URL, { headers: { 'x-goog-api-key': key } });
    let up = false;
    const fail = (/** @type {string} */ why) => { clearTimeout(timer); sock.onmessage = sock.onclose = null; try { sock.close(); } catch {} reject(new Error(clean(why))); };
    const timer = setTimeout(() => fail('Google took too long to answer'), OPEN_MS);
    sock.onopen = () => sock.send(JSON.stringify(first));
    sock.onerror = () => {}; // a close follows
    sock.onclose = (/** @type {any} */ e) => {
      if (!up) return fail(e?.reason || "I couldn't reach Google");
      if (over || ws !== sock) return;
      if (reasonFor(e?.reason)) stop(e.reason); else again();
    };
    sock.onmessage = async (/** @type {any} */ ev) => {
      let m;
      try { m = JSON.parse(typeof ev.data === 'string' ? ev.data : ev.data?.text ? await ev.data.text() : Buffer.from(ev.data).toString('utf8')); } catch { return; }
      for (const e of Array.isArray(m?.events) ? m.events : [m]) {
        if (up) { if (!over && ws === sock) hear(e); continue; }
        if (e?.event_type === 'error') return fail(errorText(e));
        if (e?.event_type !== 'interaction.created' && e?.event_type !== 'interaction.connected') continue;
        up = true; clearTimeout(timer);
        if (over) { try { sock.close(); } catch {} return resolve(null); }
        id = e.interaction_id ?? id; ws = sock;
        for (const w of waiting.splice(0)) put(w);
        resolve(null);
      }
    };
  });
  /** Google moved the call, or the line dropped: pick it up again. */
  async function again() {
    const old = ws;
    ws = null;
    try { old?.close(); } catch {}
    let why = 'The call dropped';
    while (!over && id && tries < RETRY_MS.length) {
      await new Promise((r) => { setTimeout(r, RETRY_MS[tries++]); });
      if (over) return;
      try { return await open({ event_type: 'interaction.connect', id }); } catch (/** @type {any} */ err) { why = err.message; }
    }
    stop(why);
  }

  const silence = Buffer.alloc((LIVE_IN_RATE * SILENCE_MS) / 1000 * 2).toString('base64');
  const beat = setInterval(() => { if (now() - sentAt >= SILENCE_MS) live({ event_type: 'input.audio.append', data: silence }); }, silenceMs);
  try {
    // Its voices aren't the ones of the ordinary call for certain: when it doesn't know this one, it speaks in its own.
    await open(createEvent(params, true)).catch((err) => { if (!/voice|speech_config/i.test(err.message)) throw err; log(err.message); return open(createEvent(params, false)); });
  } catch (err) { over = true; clearInterval(beat); throw err; }

  const picture = (/** @type {string} */ data) => ({ event_type: 'input.video.append', mime_type: 'image/jpeg', stream_id: 'screen', data });
  return {
    /** @param {any} m */
    sendRealtimeInput(m) {
      if (m.audio) { sentAt = now(); return live({ event_type: 'input.audio.append', data: m.audio.data }); }
      if (!m.video) return false; // text: it takes none
      if (/jpe?g/i.test(m.video.mimeType)) return send(picture(m.video.data));
      pictures = pictures.then(() => toJpeg(m.video.data, m.video.mimeType)).then((d) => send(picture(d)), (err) => log(clean(err?.message)));
    },
    /** @param {{ data: string }} v */
    sendFrame: (v) => live(picture(v.data)),
    /** After its pictures, so she never talks about one she hasn't got. @param {any} m */
    sendToolResponse({ functionResponses }) {
      pictures = pictures.then(() => { for (const r of functionResponses) if (calls.has(r.id)) answer(r.id, r.name, r.response); });
    },
    close() { if (ws && !over) try { put({ event_type: 'interaction.complete' }); } catch {} shut(); },
  };
};

/**
 * The listening voice, or the ordinary call when it can't be had (its few free calls a day are used up, or Google switched
 * it off). From then on it stays with the ordinary one, which can only pick up a call of its own. A bad key isn't tried twice.
 * @param {(p: any) => Promise<any>} duplex @param {(p: any) => Promise<any>} ordinary @param {{ model: string, onFallback?: (why: string) => void }} o  model: the ordinary call's
 */
export function withFallback(duplex, ordinary, { model, onFallback = () => {} }) {
  let fell = false;
  return {
    duplex: () => !fell,
    connect: async (/** @type {any} */ params) => {
      if (!fell) {
        try { return await duplex(params); } catch (/** @type {any} */ err) {
          if (reasonFor(err?.message) === 'key') throw err;
          fell = true;
          onFallback(String(err?.message ?? err));
        }
      }
      return ordinary({ ...params, model });
    },
  };
}
