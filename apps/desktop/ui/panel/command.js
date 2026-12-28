// The command centre: the panel's Home page. Ask, how we talk (Classic or a Live call) with what that way needs, the mode,
// what I can see, the microphone and what's going on. Only the settings of the way in use show.
// The agent owns every value, as for the settings pages: this draws the state it sends and sends back what was picked.
// The picker functions only turn that state into choices, so tests can run them without a page.
(() => {
  'use strict';

  // ---------------------------------------------------------------- what each picker offers
  // A picker is { value, groups: [{ label, items: [{ value, label }] }] }. 'add:…' values open a settings page instead.
  const more = (value, label) => ({ label: 'More', items: [{ value, label }] });

  // How much it may do by itself. The agent's list, weakest first.
  function modePicker(state) {
    if (!state.modes?.length) return null;
    return { value: `mode:${state.mode}`, groups: [{ label: 'How much I may do myself', items: state.modes.map((m) => ({ value: `mode:${m.id}`, label: m.label })) }] };
  }

  // Private mode: every app, or the only one I may look at and work in. Not offered where it can't be kept (Windows, Linux).
  function privatePicker(state) {
    const p = state.private;
    if (!p) return null;
    const apps = p.apps ?? [], gone = p.app && !apps.some((a) => a.id === p.app.id) ? [{ value: `private:${p.app.id}`, label: `${p.app.name} (not open)` }] : [];
    return { value: `private:${p.app?.id ?? ''}`, groups: [{ label: 'Private mode is off', items: [{ value: 'private:', label: 'Every app' }] },
      { label: 'Private mode: only this app', items: [...gone, ...apps.map((a) => ({ value: `private:${a.id}`, label: `Only ${a.name}` }))] }] };
  }

  function modelPicker(state) {
    const pick = state.chosen ?? state.model; // not the model a job is borrowing right now
    const now = pick ? `model:${pick.provider}:${pick.id}` : '';
    const on = (state.providers ?? []).filter((p) => p.on && p.models?.length);
    const items = (p) => p.models.map((m) => ({ value: `model:${p.id}:${m.id}`, label: m.name }));
    const gemini = on.find((p) => p.id === 'gemini');
    const groups = [
      { label: 'Gemini (recommended, has a free tier)', items: gemini ? items(gemini) : [{ value: 'add:gemini', label: 'Add a free Gemini key…' }] },
      ...on.filter((p) => p.id !== 'gemini').map((p) => ({ label: p.label, items: items(p) })),
    ];
    // Its service is away (a local server that's closed): it stays the pick, so it stays in the list.
    if (now && !groups.some((g) => g.items.some((i) => i.value === now))) groups.splice(1, 0, { label: pick.providerLabel ?? 'In use', items: [{ value: now, label: pick.name }] });
    return { value: now, groups: [...groups, more('add:ai', 'Add another AI…')] };
  }

  const geminiItems = (state, kind) => (state.geminiVoices ?? []).map((v) => ({ value: `output:${kind}:${v.id}`, label: `${v.id}, ${v.style.toLowerCase()}` }));
  const openaiItems = (state, kind) => (state.openaiVoices ?? []).map((v) => ({ value: `output:${kind}:${v.id}`, label: v.name }));
  // The voice of a call: only those of the service it's with (callPicker).
  const callVoicePicker = (state) => (liveWith(state) === 'openai' ? { value: `output:live-openai:${state.openaiVoice}`, groups: [{ label: 'OpenAI voices', items: openaiItems(state, 'live-openai') }] }
    : { value: `output:live:${state.liveVoice}`, groups: [{ label: 'Gemini voices', items: geminiItems(state, 'live') }] });

  // The voice that reads answers aloud in Classic (the Speaking page): one list of all that can be used now. With calls on
  // there is only the call's voice to pick.
  function answerPicker(state) {
    const groups = [], studio = 'output:voicestudio';
    if (state.geminiKey) groups.push({ label: 'Gemini voices', items: geminiItems(state, 'gemini') });
    if (state.openaiKey) groups.push({ label: 'OpenAI voices', items: openaiItems(state, 'openai') });
    if (state.fishKey) groups.push({ label: 'Fish Audio', items: [{ value: 'output:fish', label: `${state.name ?? 'Jarvis'}, Fish Audio` }] });
    if (state.macKey) groups.push({ label: `${state.macName ?? 'Mac voice'}s (free, no key)`, items: (state.macVoices ?? []).map((v) => ({ value: `output:mac:${v.id}`, label: v.name })) });
    const saved = (state.studio?.ok && state.studio.voices) || [];
    groups.push({ label: 'VoiceStudio (free app, on this computer)', items: [{ value: `${studio}:default`, label: 'VoiceStudio, its own voice' }, ...saved.map((v) => ({ value: `${studio}:${v.id}`, label: `${v.name}, VoiceStudio` }))] });
    const value = state.tts === 'voicestudio' ? `${studio}:${saved.some((v) => v.id === state.studio.voice) ? state.studio.voice : 'default'}`
      : state.tts === 'fish' ? 'output:fish' : `output:${state.tts}:${state[`${state.tts}Voice`]}`;
    // Their pick can't speak right now (its key is gone): it stays in the list, and says why.
    if (!groups.some((g) => g.items.some((i) => i.value === value))) groups.unshift({ label: 'Your pick', items: [{ value, label: `${(state.tts === 'mac' && state.macName) || (VOICES[state.tts] ?? 'Your voice')}${canSpeak(state) ? '' : ' (needs a key)'}` }] });
    if (!(state.geminiKey && state.openaiKey && state.fishKey)) groups.push(more('add:voice', 'Add another voice service…'));
    return { value, groups: groups.filter((g) => g.items.length) };
  }
  const VOICES = { gemini: 'Gemini', openai: 'OpenAI', mac: 'Mac voice', fish: 'Fish Audio', voicestudio: 'VoiceStudio' };
  const canSpeak = (state) => state.tts === 'voicestudio' || !!state[`${state.tts}Key`];
  // What "read it aloud" does: with calls on, the call's voice; else their own if it can speak, else the Mac's free one. Never another
  // billed service by itself. null: nothing can speak yet, so they pick a voice or add a key first.
  const aloudPick = (state) => (inLive(state) ? 'output:same' : canSpeak(state) ? 'replies:voice' : state.macKey ? 'output:mac' : null);

  // The Gemini models a call can use, by their real names, and what each is for.
  const callModels = (state) => (state.liveModels ?? []).map((m) => ({ id: m.id, name: m.name, ...(m.trial
    ? { tag: 'New', text: 'Newer, and tried less with Jarvis. A free key gets about 20 requests a day, so calls can end sooner.' }
    : m.until ? { tag: `Ends ${new Date(`${m.until}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}`, text: 'Only good for talking. It often goes silent when you ask it to do something.' }
      : { tag: 'Recommended', text: 'Tried the most with Jarvis, so it is the safe pick.' }) }));

  // What the AI in a call is for, in a sentence: it's the one they talk to, not only its ears and voice.
  function callWords(state) {
    const d = state.whoDoes ?? {}, main = (state.chosen ?? state.model)?.name;
    return `It listens, thinks and talks with you in a call. ${d.tasks === false || !main ? 'It does the longer tasks too.' : `Longer tasks go to ${d.worker || `your main AI, ${main}`}.`}`;
  }

  function outputPicker(state) {
    if (inLive(state)) return callVoicePicker(state);
    const vs = state.studio?.ok ? state.studio : null, studio = 'output:voicestudio';
    const groups = [{ label: 'No voice', items: [{ value: 'output:text', label: 'Text only' }] }];
    if (state.geminiKey) groups.push({ label: 'Gemini voices', items: geminiItems(state, 'gemini') });
    if (state.openaiKey) groups.push({ label: 'OpenAI voices', items: openaiItems(state, 'openai') });
    if (state.fishKey) groups.push({ label: 'Fish Audio', items: [{ value: 'output:fish', label: `${state.name ?? 'Jarvis'}, Fish Audio` }] });
    const saved = vs?.voices ?? [];
    const value = state.replies !== 'voice' ? 'output:text' : ['gemini', 'openai', 'mac'].includes(state.tts) ? `output:${state.tts}:${state[`${state.tts}Voice`]}` : state.tts === 'fish' ? 'output:fish'
      : saved.some((v) => v.id === vs.voice) ? `${studio}:${vs.voice}` : studio;
    // The computer's own voice (a Mac's or Windows'): the one picked, and the rest on the Speaking page (there can be a hundred).
    if (state.macKey) groups.push({ label: `Free, on this ${state.os === 'win' ? 'PC' : 'Mac'}`, items: [{ value: `output:mac:${state.macVoice}`, label: `${(state.macVoices ?? []).find((v) => v.id === state.macVoice)?.name ?? state.macVoice}, ${state.macName ?? 'Mac voice'}` }] });
    // VoiceStudio's saved voices; and the app itself, when there are none or it speaks in its engine's own voice.
    groups.push({ label: 'On this computer', items: [...(!saved.length || value === studio ? [{ value: studio, label: 'VoiceStudio (free app)' }] : []), ...saved.map((v) => ({ value: `${studio}:${v.id}`, label: `${v.name}, VoiceStudio` }))] });
    groups.push(more('add:voice', state.geminiKey && state.openaiKey && state.fishKey ? 'More voices…' : 'Add a voice…'));
    return { value, groups };
  }

  // Who a Live call is with: a service with a key, the way to a key for one without, and always the one in use.
  const LIVE = [['gemini', 'Gemini', 'Gemini: add a free key…'], ['openai', 'OpenAI', 'OpenAI: add a key…']];
  // Live picked without a key for it: Classic is what works, so that is what Home shows (the agent decides).
  const inLive = (state) => state.voiceMode === 'live' && !state.liveNeedsKey;
  const liveWith = (state) => (state.liveProvider === 'openai' ? 'openai' : 'gemini');
  function callPicker(state) {
    const now = liveWith(state);
    return { value: `liveprovider:${now}`, groups: [{ label: 'Call with', items: LIVE.map(([id, name, add]) => (state[`${id}Key`] ? { value: `liveprovider:${id}`, label: name }
      : id === now ? { value: `liveprovider:${id}`, label: `${name} (needs a key)` } : { value: `add:${id}`, label: add })) }] };
  }

  // The two ways to talk, in words: what it's like, what it works with, and whether it can start now. Live only needs a
  // key of one of its services; an account's plan (Claude, ChatGPT) has no voice calls in it.
  function talkWays(state) {
    const v = state.voice, id = state[`${liveWith(state)}Key`] ? liveWith(state) : LIVE.map(([x]) => x).find((x) => state[`${x}Key`]);
    const key = LIVE.find(([x]) => x === id)?.[1];
    return [
      { id: 'classic', name: 'Classic', ready: true, text: !v ? 'Type to me, and I answer.' : v.keys ? `Hold ${v.keys} and talk, or type.` : 'Press your talk shortcut, or type.', with: 'Any AI: Claude, ChatGPT, Gemini…' },
      { id: 'live', name: 'Live call', ready: !!id, provider: id, text: 'Hands-free, like a phone call.', with: key ? `Uses your ${key} key.` : "Needs a Gemini key (free) or an OpenAI key. A Claude or ChatGPT plan can't make calls." },
    ];
  }

  // What each AI does, in the same words on Home and on the AI models page. Every job has one name: the Live call AI talks,
  // the main AI thinks and works, the voice only reads out.
  function jobWords(state) {
    const live = inLive(state), who = liveWith(state), service = LIVE.find(([x]) => x === who)[1], d = state.whoDoes ?? {};
    const main = !state.model ? 'Nothing is connected yet. Gemini has a free tier.'
      : live ? (d.tasks === false ? 'Answers what you type.' : d.worker ? `Answers what you type. Longer tasks go to ${d.worker}.` : 'Does the longer tasks, and answers what you type.')
        : d.tasks === false ? 'Answers all you say or type.' : d.worker ? `Answers all you say or type. Tasks in apps go to ${d.worker}.` : 'Answers all you say or type, and does the tasks.';
    return {
      call: `Talks with you, and does quick things like opening an app.${!state[`${who}Key`] ? " It can't start without a key." : who === 'openai' ? ' Billed to your OpenAI account.' : ''}`,
      main: `${main}${state.model && onChatgptPlan(state) ? ' Using ChatGPT plan.' : ''}`,
      voice: live ? `How ${service} sounds in the call${state.voiceSame && state.replies === 'voice' ? ', and when I read answers aloud' : ''}.` : state.replies === 'voice' ? `Only reads my answers aloud. ${state.tts === 'mac' && state.os === 'win' ? "Windows' own voice. Free, no key." : SPEAKS[state.tts] ?? ''}`.trim() : 'I answer in writing.',
    };
  }

  // Whether what answers is used from a ChatGPT plan: OpenAI asks apps to say so where the model is picked.
  const onChatgptPlan = (state) => state.model?.provider === 'openai' && !!state.providers?.find((p) => p.id === 'openai')?.signedIn;
  // What the voice in use costs or needs, in a few words.
  const SPEAKS = { mac: "Your Mac's own voice. Free, no key.", gemini: 'Uses your Gemini key.', openai: 'Uses your OpenAI key, billed by use.', fish: 'Uses your Fish Audio key.', voicestudio: 'Free, on this computer.' };

  function micPicker(state) {
    const v = state.voice;
    if (!v) return null;
    const mics = v.mics ?? [], live = inLive(state);
    const items = [{ value: 'mic:', label: v.micAuto ? `Automatic (${v.micAuto})` : 'Automatic' }, ...mics.map((m) => ({ value: `mic:${m.id}`, label: m.name }))];
    if (v.mic && !mics.some((m) => m.id === v.mic)) items.push({ value: `mic:${v.mic}`, label: 'Your pick is unplugged, using automatic' });
    const groups = [{ label: 'Listen with', items }];
    if (!live) groups.push({ label: 'Not listening', items: [{ value: 'off', label: 'Off' }] });
    return { value: v.on || live ? `mic:${v.mic ?? ''}` : 'off', groups };
  }
  // The menu actions a microphone choice takes: 'voice' flips voice control.
  const micActs = (value, on) => (value === 'off' ? (on ? ['voice'] : []) : on ? [value] : [value, 'voice']);

  // The bottom line: what it's doing and for how long, else the last thing it did.
  function nowLine(state, now = Date.now()) {
    if (state.busy) {
      const s = Math.max(0, Math.floor((now - (state.busySince ?? now)) / 1000));
      return { text: state.status.text, time: `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`, stop: true };
    }
    if (state.listening === 'call') return { text: 'In a Live call', time: '', stop: false };
    const last = state.recent?.[0]?.text;
    return { text: last ? `Last: ${last}` : 'Nothing running', time: '', stop: false };
  }

  // ---------------------------------------------------------------- the view
  // root: its element. act(id): a menu action. ask(text): resolves to whether it was sent. openSettings(page, key): key 'gemini' or 'openai' opens that key field.
  function create({ root, el, act, ask, openSettings }) {
    let state = null, listening = false, words = false, clock = 0; // words: some were heard, and show in the field
    const BARS = 5;

    const field = el('input', { type: 'text', id: 'command-ask', autocomplete: 'off', spellcheck: true, 'aria-label': 'Ask Jarvis', dir: 'auto', maxLength: 8000 });
    const svg = (d) => `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="square" aria-hidden="true"><path d="${d}"/></svg>`;
    const mic = el('button', { className: 'cmd-mic', type: 'button', 'aria-pressed': 'false' });
    mic.innerHTML = svg('M6 2.5h4v6H6zM3.5 7.5v1.6L5.4 11h5.2l1.9-1.9V7.5M8 11v3M5.5 14h5');
    const go = el('button', { className: 'px btn primary cmd-go', type: 'submit', textContent: 'Ask', disabled: true }); // or, with no AI yet, the way to one
    const form = el('form', { className: 'px field cmd-ask' }, mic, field, go);
    const heard = el('p', { className: 'sr-only', role: 'status', 'aria-live': 'polite' });

    // Words to try: they go in the field, to be read and changed before asking. All work with nothing else set up.
    const fill = (text) => { field.value = text; typed(); field.focus(); };
    const ideas = el('div', { className: 'cmd-try', role: 'group', 'aria-label': 'Things to try' },
      ["What's on my screen?", "What's the weather today?", 'Open Safari'].map((t) => el('button', { className: 'px say', type: 'button', textContent: t, on: { click: (e) => fill(e.currentTarget.textContent) } })),
      el('button', { className: 'link', type: 'button', id: 'cmd-more', textContent: 'See what I can do', on: { click: () => openSettings('features') } }));

    // A setting: its name, the control, and under it what the choice in use means.
    const row = (id, name, control) => {
      const hint = el('small', { id: `cmd-${id}-hint` }), top = el('span', { className: 'cmd-name' }, el('span', { id: `cmd-${id}-name`, textContent: name }));
      return { hint, top, node: el('div', { className: 'cmd-row' }, top, control, hint) };
    };
    const picker = (id, name, onpick) => {
      const select = el('select', { id: `cmd-${id}`, 'aria-labelledby': `cmd-${id}-name`, 'aria-describedby': `cmd-${id}-hint`, on: { change: () => { const v = select.value; if (v.startsWith('add:')) select.value = shown.value; onpick(v); } } });
      const shown = { value: '', key: '' };
      const r = row(id, name, el('span', { className: 'px field select' }, select));
      return { ...r, select, draw(p, empty) {
        const key = JSON.stringify(p?.groups ?? null) + (empty ?? '');
        // Rebuilt only when the choices change, so an open menu isn't pulled away by an update.
        if (key !== shown.key) {
          shown.key = key;
          select.replaceChildren(...(p && p.value ? [] : [el('option', { value: '', textContent: empty ?? 'Pick one', disabled: true })]),
            ...(p?.groups ?? []).map((g) => { const o = el('optgroup', { label: g.label }); o.append(...g.items.map((i) => el('option', { value: i.value, textContent: i.label }))); return o; }));
        }
        shown.value = p?.value ?? ''; select.value = shown.value; select.disabled = !p;
      } };
    };
    const mode = picker('mode', 'Mode', act);
    const only = picker('private', 'What I can see', act);
    const model = picker('model', 'Main AI', (v) => (v === 'add:gemini' ? openSettings('model', 'gemini') : v === 'add:ai' ? openSettings('model', 'accounts') : act(v)));
    const output = picker('output', 'Voice', (v) => (v === 'add:voice' ? openSettings('speaking') : act(v)));
    const call = picker('call', 'Live call AI', (v) => (v.startsWith('add:') ? openSettings('model', v.slice(4)) : act(v)));
    const usage = el('button', { className: 'link', type: 'button', id: 'cmd-usage', textContent: 'Manage usage', 'aria-label': 'Manage usage of your ChatGPT plan (opens your browser)', hidden: true, on: { click: () => act('usage:openai') } });
    model.top.append(usage);
    const input = picker('mic', 'Microphone', (v) => micActs(v, !!state.voice?.on || inLive(state)).forEach((id) => act(id)));
    const meter = el('span', { className: 'cmd-meter', 'aria-hidden': 'true' }, Array.from({ length: BARS }, () => el('i')));
    input.top.append(meter);
    // How we talk: two cards, one of them in use. Arrow keys move between them (panel.js, as for every radio group).
    const ways = ['classic', 'live'].map((id) => {
      const name = el('b'), text = el('span'), needs = el('small');
      const b = el('button', { className: 'px way', type: 'button', role: 'radio', id: `talk-${id}`, 'data-k': `talk-${id}`, on: { click: () => talk(id) } }, name, text, needs);
      return { id, b, draw(w, on) { name.textContent = w.name; text.textContent = w.text; needs.textContent = w.with; b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; } };
    });
    const talkRow = el('div', { className: 'cmd-ways', role: 'radiogroup', id: 'cmd-talk', 'aria-labelledby': 'cmd-talk-name' }, ways.map((w) => w.b));
    // Live is picked but has no key yet.
    const typedBy = el('p', { className: 'cmd-typed', id: 'cmd-typed' });
    // Who does what: every AI at work, by its job. All of them stay in sight, and the line says if it's one or several.
    const line = el('p', { className: 'cmd-line', id: 'cmd-line' });
    const who = el('div', { className: 'cmd-who', id: 'cmd-who', role: 'group', 'aria-labelledby': 'cmd-who-name', 'aria-describedby': 'cmd-line' },
      el('div', { className: 'cmd-who-top' }, el('h2', { className: 'cmd-h', id: 'cmd-who-name', textContent: 'Who does what' }), line), call.node, model.node, output.node);

    const nowText = el('span', { className: 'cmd-doing', dir: 'auto' }), nowTime = el('span', { className: 'cmd-time', 'aria-hidden': 'true' });
    const nowBtn = el('button', { className: 'px btn ghost mini', type: 'button' });
    // Who gets the questions, the screen and the voice, with the settings above.
    const goes = el('p', { className: 'cmd-goes' });
    root.replaceChildren(form, heard, el('div', { className: 'cmd-scroll', id: 'cmd-scroll' }, ideas, el('div', { className: 'cmd-rows' },
      el('h2', { className: 'cmd-h', id: 'cmd-talk-name', textContent: 'How we talk' }), talkRow, typedBy, who,
      el('h2', { className: 'cmd-h', textContent: 'How I work' }), el('div', { className: 'cmd-three' }, mode.node, only.node, input.node)), goes), el('div', { className: 'cmd-now' }, nowText, nowTime, nowBtn));

    form.addEventListener('submit', (e) => { e.preventDefault(); if (state && !state.model) return openSettings('model', 'gemini'); const text = field.value.trim(); if (!text || !state) return; Promise.resolve(ask(text)).then((sent) => { if (sent) { field.value = ''; typed(); } }); }); // not sent: the words stay
    const typed = () => { const none = !!state && !state.model; go.textContent = none ? 'Add a free key' : 'Ask'; go.disabled = !none && !field.value.trim(); };
    field.addEventListener('input', typed);
    mic.addEventListener('click', () => act('talk'));
    // Live without a key leads to a free one instead of switching to calls that can't start.
    function talk(id) {
      if (id === (inLive(state) ? 'live' : 'classic')) return;
      if (id === 'classic') return act('voicemode_classic');
      const w = talkWays(state)[1];
      if (!w.ready) return openSettings('model', 'gemini');
      if (w.provider !== liveWith(state)) act(`liveprovider:${w.provider}`);
      act('voicemode_live');
    }
    nowBtn.addEventListener('click', () => act(state.busy ? 'stop' : 'new'));

    const placeholder = () => {
      const keys = state?.voice?.on && state.voice.keys;
      return !state?.model ? 'Connect an AI to start' : listening ? 'Listening…' : keys ? `Ask, or hold ${keys} to talk` : 'Ask me anything';
    };
    function drawNow() {
      const n = nowLine(state);
      if (nowText.textContent !== n.text) { nowText.textContent = n.text; nowText.title = n.text; }
      nowTime.textContent = n.time;
      nowBtn.textContent = n.stop ? 'Stop' : 'New chat';
      nowBtn.hidden = !n.stop && !state.canNew;
    }
    const level = (v) => [...meter.children].forEach((b, i) => b.classList.toggle('on', listening && v * BARS > i + 0.2));

    return {
      focus() { field.focus(); field.select(); },
      fill,
      update(s) {
        state = s; listening = !!s.listening;
        form.classList.toggle('listening', listening); mic.setAttribute('aria-pressed', String(listening));
        const says = listening ? 'Listening' : '';
        if (heard.textContent !== says) heard.textContent = says;
        if (!listening) level(0);
        ideas.hidden = !s.model;
        mode.draw(modePicker(s));
        mode.hint.textContent = s.modes?.find((m) => m.id === s.mode)?.short ?? '';
        const onlyOne = s.private?.app;
        only.node.hidden = !s.private; only.node.classList.toggle('private', !!onlyOne);
        only.draw(privatePicker(s));
        only.hint.textContent = onlyOne ? 'Private mode: the rest stays hidden from me.' : 'Pick one app for Private mode.';
        goes.textContent = s.whoGets?.text ?? '';
        model.draw(modelPicker(s), 'Not connected');
        const plan = onChatgptPlan(s), isLive = inLive(s);
        const does = jobWords(s);
        model.hint.textContent = does.main; line.textContent = s.whoDoes?.line ?? '';
        usage.hidden = !plan;
        talkWays(s).forEach((w, i) => ways[i].draw(w, (w.id === 'live') === isLive));
        call.node.hidden = !isLive;
        call.draw(callPicker(s));
        call.hint.textContent = does.call;
        typedBy.textContent = s.liveNeedsKey ? 'Live needs a key, so we talk in Classic for now. A free Gemini key adds it.' : '';
        typedBy.hidden = !typedBy.textContent;
        output.draw(outputPicker(s));
        output.hint.textContent = does.voice;
        input.draw(micPicker(s), 'Not available here');
        input.hint.textContent = !s.voice ? 'Type to me instead.' : s.voice.on || isLive ? 'How I hear you.' : 'Off, so I only read what you type.';
        ideas.children[2].textContent = s.os === 'win' ? 'Open Notepad' : 'Open Safari';
        mic.hidden = !s.voice; if (!listening || !words) field.placeholder = placeholder();
        if (!listening) words = false;
        const micName = isLive ? (s.listening === 'call' ? 'End the call' : 'Start a Live call') : listening ? 'Stop listening' : 'Talk';
        mic.setAttribute('aria-label', micName); mic.title = micName;
        typed(); drawNow();
        clearInterval(clock); if (s.busy) clock = setInterval(drawNow, 1000);
      },
      // While it listens: how loud, and the words so far. That it listens at all is part of the state.
      voice(m) {
        if (m.type === 'level') level(Number(m.v) || 0);
        else if (m.type === 'partial' && listening && m.text && !field.value) { words = true; field.placeholder = m.text; }
      },
      stop() { clearInterval(clock); },
    };
  }

  window.JarvisCommand = { modePicker, privatePicker, modelPicker, outputPicker, callVoicePicker, answerPicker, aloudPick, callModels, callWords, callPicker, talkWays, jobWords, onChatgptPlan, micPicker, micActs, nowLine, create };
})();
