// @ts-check
// Who gets what: which company receives the questions, the screen and the voice with the settings as they are now, in
// plain sentences for the panel and the setup guide. Pure. A service this list doesn't know is named by its own id:
// something that leaves the computer is never left out.
// The company lists are adapted from Freefall's Disclosure.swift (https://github.com/walidboulanouar/freefall), under this licence:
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

/** @type {Record<string, string>} */
const COMPANIES = {
  gemini: 'Google', anthropic: 'Anthropic', 'claude-code': 'Anthropic', openai: 'OpenAI', codex: 'OpenAI', xai: 'xAI', 'kimi-code': 'Moonshot AI', moonshot: 'Moonshot AI', glm: 'Z.ai', minimax: 'MiniMax',
  xiaomi: 'Xiaomi', deepseek: 'DeepSeek', sakana: 'Sakana AI', openrouter: 'OpenRouter', huggingface: 'Hugging Face', 'opencode-go': 'OpenCode', opencode: 'OpenCode', fish: 'Fish Audio',
};
// These pass a request on to whichever company runs that model for them, which isn't always the one that made it.
const ROUTERS = new Set(['openrouter', 'huggingface', 'opencode', 'opencode-go']);
const own = (/** @type {Record<string, string>} */ o, /** @type {string} */ k) => (Object.hasOwn(o, k) ? o[k] : undefined);

/** @param {string} provider @param {Record<string, string>} [labels] the names Jarvis shows for providers */
export const companyOf = (provider, labels = {}) => own(COMPANIES, provider) ?? own(labels, provider) ?? provider;

/** Ollama's own names for models that run on its servers: they are listed next to the ones on this computer, and Ollama passes
 *  what they get on. From Freefall's pull request #3031. @param {unknown} id */
export const isCloudModel = (id) => /[:-]cloud$/i.test(String(id ?? ''));

/** Whether an address is this computer itself. @param {string} url */
function isHere(url) {
  try { return /^(localhost|127(\.\d{1,3}){3}|\[::1\])$/i.test(new URL(url).hostname); } catch { return false; }
}
const hostOf = (/** @type {string} */ url) => { try { return new URL(url).hostname; } catch { return url; } };
const list = (/** @type {string[]} */ a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);

/** @typedef {{ provider: string, id: string }} Pick
 *  @typedef {{ label: string, baseUrl: string }} Server  where a local model runs */

/** @param {{ model: Pick | null, others?: Pick[], serverOf?: (modelId: string) => Server | null | undefined, labels?: Record<string, string>, computer?: string, voice?: { on: boolean, online?: boolean | null, live?: string | null, watching?: boolean } | null, onlyApp?: string | null, hidden?: string[],
 *    replies?: string | null, phone?: string | null, phoneElse?: string | null, phoneVoice?: string | null, connections?: string[], outside?: string[] | null, shared?: boolean, worker?: Pick | null, visuals?: Pick | null, lately?: boolean, camera?: boolean | null, meetings?: boolean, recordings?: string | null, pictures?: string | null }} o
 *  model: the one that answers. others: models that heavier jobs, agents and backups use. serverOf: where a local model runs.
 *  computer: 'Mac' or 'computer'. voice.online: speech goes to Apple (null: not known). voice.live: who a Live call is with.
 *  voice.watching: a call gets pictures of the screen by itself (livewatch.mjs). onlyApp: the name of Private mode's app. hidden: the names of the apps the user hid.
 *  replies: what speaks, when replies are spoken. phone: who turns phone recordings into text, when the phone is on.
 *  phoneElse: who gets them only when this computer can't make them out. phoneVoice: what makes the voice that phones play, when the phone is on.
 *  connections: the names of the services that are connected (MCP servers).
 *  worker: the model that does a call's longer tasks (handover.mjs).
 *  lately: what was in front in the last ten minutes goes along with a question (core/lately.mjs).
 *  meetings: alerts before a meeting are on (planner/meetings.mjs).
 *  camera: whether Jarvis may use the camera; null: it can't on this computer (screen/camera.mjs).
 *  visuals: the model that makes a visual (visuals/desk.mjs).
 *  recordings: who turns a recording the user asks about into text ('this Mac' or a service). pictures: who makes AI pictures, when a key can.
 *  shared: calls and the chat know about each other (sharedtalk.mjs).
 *  outside: other AI apps may use Jarvis; the ones allowed so far. null: switched off.
 *  @returns {{ lines: { id: string, title: string, text: string }[], text: string }} */
export function whoGets({ model, others = [], serverOf = () => null, labels = {}, computer = 'Mac', voice = null, replies = null, phone = null, phoneElse = null, phoneVoice = null, connections = [], outside = null, onlyApp = null, hidden = [], shared = false, worker = null, visuals = null, lately = false, camera = null, meetings = false, recordings = null, pictures = null }) {
  const here = `this ${computer}`;
  /** Who receives what a model is asked; [] when it runs here. @param {Pick} m @returns {string[]} */
  const receivers = (m) => {
    const server = m.provider === 'local' ? serverOf(m.id) : null;
    if (m.provider === 'local' && isCloudModel(m.id)) return [!server || isHere(server.baseUrl) ? 'Ollama Cloud (Ollama passes them on to its own servers)' : `Ollama Cloud (through ${server.label} at ${hostOf(server.baseUrl)})`];
    if (m.provider === 'local') return !server ? ['your model server'] : isHere(server.baseUrl) ? [] : [`${server.label} at ${hostOf(server.baseUrl)}`];
    const to = companyOf(m.provider, labels);
    return [ROUTERS.has(m.provider) ? `${to} (which passes them on to whoever runs that model)` : to];
  };
  // A Live call answers by itself, so its company gets the questions and the pictures as well.
  const live = voice?.live ? companyOf(voice.live, labels) : '';
  const first = model || live ? [...new Set([...(live ? [live] : []), ...(model ? receivers(model) : [])])] : [];
  const extra = model ? [...new Set(others.flatMap(receivers))].filter((c) => !first.includes(c)) : [];
  const all = [...first, ...extra];
  const lines = [];

  const asked = !model && !live ? 'Nowhere yet: no AI is connected.' : all.length ? `Go to ${list(all)}, when you ask something.` : `They stay on ${here}.`;
  const watched = live && voice?.watching;
  lines.push({ id: 'screen', title: 'Your questions and screen pictures', text: `${asked}${watched ? ` During a call, ${live} gets a new picture of ${onlyApp ?? 'your screen'} about once a second while something changes.` : ''}${hidden.length ? ` I never see ${list(hidden)}.` : ''}` });

  if (camera != null) {
    const where = all.length ? `The pictures go to ${list(all)}.` : model ? `The pictures stay on ${here}.` : '';
    const copy = first.includes('Anthropic') ? " I don't save them, but with a Claude sign-in Claude Code may keep a copy on this computer." : " I don't save them.";
    lines.push({ id: 'camera', title: 'Your camera', text: !camera ? 'It is off for me.' : onlyApp ? 'I leave it off while Private mode is on.' : `I look only when you ask: one picture${live ? `, or, in a call, a new one about once a second for ${live} until you say stop` : ''}. ${where}${copy}` });
  }

  if (model || live) lines.push({ id: 'read', title: 'What I read for you', text: `${all.length ? `Calendar entries, files, pages and the names of running programs, when you ask about them, go to ${list(all)}, with your question.` : `Calendar entries, files, pages and the names of running programs stay on ${here}.`}${!recordings ? '' : recordings.startsWith('this ') ? ` The sound of a recording you ask about stays on ${here}; only its words go along.` : ` The sound of a recording you ask about goes to ${recordings}, to turn it into text.`}` });

  if (model || live) lines.push({ id: 'apps', title: 'Your apps', text: `${onlyApp ? `The title and address of what you have open in ${onlyApp}` : `The names of the apps you have, the one you're in with its title and address, and your usual browser and email app`} ${all.length ? `go to ${list(all)} with every question` : `stay on ${here}`}.${lately ? ` So does what was in front in the last 10 minutes. I keep that list in memory only, never in a file.${first.includes('Anthropic') ? ' With a Claude sign-in, Claude Code keeps a copy of our chats on this computer, with what I sent along.' : ''}` : ''}` });

  if (visuals) {
    const to = receivers(visuals);
    lines.push({ id: 'visuals', title: 'Visuals I make for you', text: to.length ? `What to show and any facts it needs go to ${list(to)}: never your screen, your files or our chat themselves.` : `They're made on ${here}.` });
  }
  if (pictures) lines.push({ id: 'pictures', title: 'Pictures made by AI', text: `Only the description of the picture goes to ${pictures}, and I ask you each time. PDFs and drawings are made on ${here}.` });
  let spoken = '';
  if (voice) {
    spoken = live ? `goes to ${live} during a call` : !voice.on ? 'is off' : voice.online ? 'goes to Apple, to turn it into text' : voice.online === null ? 'may go to Apple, to turn it into text' : `stays on ${here}`;
    lines.push({ id: 'voice', title: 'Your voice', text: `${spoken === 'is off' ? 'The microphone is off' : `It ${spoken}`}.` });
  }
  // A call's words are read again afterwards by the chat's model, on this computer or not (memoryPass).
  const passed = live && model;
  if (passed) {
    const by = worker ? receivers(worker) : [], does = by.length ? `go to ${list(by)}, with what you said, what I know about you and pictures of ${onlyApp ?? 'the screen'}` : `stay on ${here}`;
    const to = receivers(model), why = `to ${shared ? 'sum it up and ' : ''}remember lasting facts about you`;
    lines.push({ id: 'calls', title: 'Calls and typed chats', text: `${worker ? `Longer tasks in a call ${does}. ` : ''}After a call, ${to.length ? `${list(to)} gets what was said, ${why}` : `what was said is read again on ${here}, ${why}`}.${shared ? ` A new call starts with the latest of today's chat and calls, so ${live} gets that.` : ''}` });
  }
  const said = !replies ? '' : ['mac', 'voicestudio'].includes(replies) ? `are made on ${here}` : `go to ${companyOf(replies, labels)}, to be read out`;
  if (said) lines.push({ id: 'replies', title: 'Answers read aloud', text: `They ${said}.` });
  if (meetings) {
    const to = replies && !['mac', 'voicestudio'].includes(replies) ? companyOf(replies, labels) : '';
    lines.push({ id: 'meetings', title: 'Meeting alerts', text: `I look in your calendar on ${here}, and no AI gets it.${to ? ` The sentence I say, with the meeting's name and time, goes to ${to}, to be read out.` : ''}` });
  }
  if (phone) lines.push({ id: 'phone', title: 'Recordings from your phone', text: phone === here ? (phoneElse ? `They stay on ${here}. Only one it can't make out goes to ${phoneElse}, to turn it into text.` : `They stay on ${here}.`) : `They go to ${phone}, to turn them into text.` });
  if (phone || phoneVoice) {
    lines.push({ id: 'phonefiles', title: 'Photos and files from your phone', text: `A photo ${all.length ? `goes to ${list(all)} with your question` : `stays on ${here}`}, and I don't keep it. A file is saved on ${here}, and ${all.length ? `goes to ${list(all)} only when you ask about it` : 'stays there'}.` });
  }
  if (phoneVoice) lines.push({ id: 'phonevoice', title: 'Answers your phone reads out', text: `They ${['mac', 'voicestudio'].includes(phoneVoice) ? `are made on ${here}` : `go to ${companyOf(phoneVoice, labels)}, to be read out`}, and then to the phone over your Wi-Fi.` });
  if (connections.length) lines.push({ id: 'connections', title: 'Your connections', text: `${list(connections)} ${connections.length === 1 ? 'gets' : 'get'} what I look up or change there.` });
  const apps = !outside ? '' : outside.length ? list(outside) : 'The AI apps you allow';
  if (outside) lines.push({ id: 'outside', title: 'Other AI apps', text: `${apps} can see your screen when they ask, and ${outside.length === 1 ? 'gets' : 'get'} the results of ${outside.length === 1 ? 'its' : 'their'} tasks. They pass that on to the company behind them.` });
  lines.push({ id: 'abilities', title: computer === 'Mac' ? 'Weather, videos, flights and messages' : 'Weather, videos and flights', text: `The place you name goes to Open-Meteo, the video to YouTube, and the trip to Google Flights, when you ask for them.${computer === 'Mac' ? ' A message goes out through Messages or WhatsApp, after you say yes to it.' : ''}` });
  lines.push({ id: 'livecams', title: 'Live cameras of the world', text: 'They play from YouTube, which sees that somebody here is watching, as on its website. A place I have no camera of goes to the search engine. Nothing of your own camera or screen is part of it.' });
  // web/aisearch.mjs and sideSearchFor in tools.mjs: these three can search the web themselves.
  const searchers = [...new Set((model ? [model, ...others] : []).filter((m) => ['anthropic', 'gemini', 'openai'].includes(m.provider)).map((m) => companyOf(m.provider, labels)))];
  lines.push({ id: 'web', title: 'What I look up on the web', text: `Goes to the search engines (DuckDuckGo, Brave and Bing)${searchers.length ? ` or to ${searchers.join(' or ')}` : ''}, and to the sites I open for you. If none of them answers, it goes to Bing News and Wikipedia. News comes from Google News and Bing: they get the topic you ask about.` });
  lines.push({ id: 'reader', title: "Web pages that won't load", text: 'Their address goes to Jina, a service that reads the page for me. Never an address that looks private, like a share link.' });

  const text = [
    !model && !live ? 'Nothing leaves this computer until you connect an AI.' : all.length ? `Your questions and screen pictures go to ${list(all)}.` : `Your questions and screen pictures stay on ${here}.`,
    ...(watched ? [`During a call, ${live} sees ${onlyApp ?? 'your screen'} the whole time.`] : []),
    ...(spoken && spoken !== 'is off' ? [`Your voice ${spoken}.`] : []),
    ...(passed && shared ? ['Calls and typed chats share what was said.'] : []),
    ...(replies && !['mac', 'voicestudio'].includes(replies) && !all.includes(companyOf(replies, labels)) ? [`${companyOf(replies, labels)} reads replies out.`] : []),
    ...(phone && phone !== here && !all.includes(phone) ? [`${phone} gets recordings from your phone.`] : []),
    ...(connections.length ? [`Your connections (${connections.length > 3 ? `${connections.slice(0, 2).join(', ')} and ${connections.length - 2} more` : list(connections)}) get what I look up or change there.`] : []),
    ...(outside ? [`${apps} can see your screen when they ask.`] : []),
  ].join(' ');
  return { lines, text };
}
