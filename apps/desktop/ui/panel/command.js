// The command centre: the panel's Home page. Ask, the mode, the model, the output, the microphone, Live voice and what's going on.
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

  function outputPicker(state) {
    const gemini = (kind) => (state.geminiVoices ?? []).map((v) => ({ value: `output:${kind}:${v.id}`, label: `${v.id}, ${v.style.toLowerCase()}` }));
    const openai = (kind) => (state.openaiVoices ?? []).map((v) => ({ value: `output:${kind}:${v.id}`, label: v.name }));
    if (state.voiceMode === 'live') {
      // Who the call is with, and its voice: a service without a key isn't offered, except the one it's on now.
      const withOpenai = state.liveProvider === 'openai', live = [];
      if (state.geminiKey || !withOpenai) live.push({ label: 'Live call with Gemini', items: gemini('live') });
      if (state.openaiKey || withOpenai) live.push({ label: 'Live call with OpenAI', items: openai('live-openai') });
      if (!state.geminiKey || !state.openaiKey) live.push(more('add:voice', 'Use another service…'));
      return { value: withOpenai ? `output:live-openai:${state.openaiVoice}` : `output:live:${state.liveVoice}`, groups: live };
    }
    const vs = state.studio?.ok ? state.studio : null, studio = 'output:voicestudio';
    const groups = [{ label: 'No voice', items: [{ value: 'output:text', label: 'Text only' }] }];
    if (state.geminiKey) groups.push({ label: 'Gemini voices', items: gemini('gemini') });
    if (state.openaiKey) groups.push({ label: 'OpenAI voices', items: openai('openai') });
    if (state.fishKey) groups.push({ label: 'Fish Audio', items: [{ value: 'output:fish', label: `${state.name ?? 'Jarvis'}, Fish Audio` }] });
    const saved = vs?.voices ?? [];
    const value = state.replies !== 'voice' ? 'output:text' : ['gemini', 'openai', 'mac'].includes(state.tts) ? `output:${state.tts}:${state[`${state.tts}Voice`]}` : state.tts === 'fish' ? 'output:fish'
      : saved.some((v) => v.id === vs.voice) ? `${studio}:${vs.voice}` : studio;
    // The Mac's own voice: the one picked, and the rest on the Speaking page (there can be a hundred).
    if (state.macKey) groups.push({ label: 'Free, on this Mac', items: [{ value: `output:mac:${state.macVoice}`, label: `${(state.macVoices ?? []).find((v) => v.id === state.macVoice)?.name ?? state.macVoice}, Mac voice` }] });
    // VoiceStudio's saved voices; and the app itself, when there are none or it speaks in its engine's own voice.
    groups.push({ label: 'On this computer', items: [...(!saved.length || value === studio ? [{ value: studio, label: 'VoiceStudio (free app)' }] : []), ...saved.map((v) => ({ value: `${studio}:${v.id}`, label: `${v.name}, VoiceStudio` }))] });
    groups.push(more('add:voice', state.geminiKey && state.openaiKey && state.fishKey ? 'More voices…' : 'Add a voice…'));
    return { value, groups };
  }

  function micPicker(state) {
    const v = state.voice;
    if (!v) return null;
    const mics = v.mics ?? [], live = state.voiceMode === 'live';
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
      ["What's on my screen?", "What's the weather today?", 'Open Safari'].map((t) => el('button', { className: 'px say', type: 'button', textContent: t, on: { click: () => fill(t) } })),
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
    const model = picker('model', 'Model', (v) => (v === 'add:gemini' ? openSettings('model', 'gemini') : v === 'add:ai' ? openSettings('model', 'accounts') : act(v)));
    const output = picker('output', 'Output', (v) => (v === 'add:voice' ? openSettings('speaking') : act(v)));
    const input = picker('mic', 'Microphone', (v) => micActs(v, !!state.voice?.on || state.voiceMode === 'live').forEach((id) => act(id)));
    const meter = el('span', { className: 'cmd-meter', 'aria-hidden': 'true' }, Array.from({ length: BARS }, () => el('i')));
    input.top.append(meter);
    const liveSwitch = el('button', { className: 'px switch', type: 'button', role: 'switch', id: 'cmd-live', 'aria-labelledby': 'cmd-live-name', 'aria-describedby': 'cmd-live-hint' });
    const live = row('live', 'Live voice', liveSwitch);

    const nowText = el('span', { className: 'cmd-doing', dir: 'auto' }), nowTime = el('span', { className: 'cmd-time', 'aria-hidden': 'true' });
    const nowBtn = el('button', { className: 'px btn ghost mini', type: 'button' });
    // Who gets the questions, the screen and the voice, with the settings above.
    const goes = el('p', { className: 'cmd-goes' });
    root.replaceChildren(form, heard, ideas, el('div', { className: 'cmd-rows' }, mode.node, only.node, model.node, output.node, input.node, live.node), goes, el('div', { className: 'cmd-now' }, nowText, nowTime, nowBtn));

    form.addEventListener('submit', (e) => { e.preventDefault(); if (state && !state.model) return openSettings('model', 'gemini'); const text = field.value.trim(); if (!text || !state) return; Promise.resolve(ask(text)).then((sent) => { if (sent) { field.value = ''; typed(); } }); }); // not sent: the words stay
    const typed = () => { const none = !!state && !state.model; go.textContent = none ? 'Add a free key' : 'Ask'; go.disabled = !none && !field.value.trim(); };
    field.addEventListener('input', typed);
    mic.addEventListener('click', () => act('talk'));
    liveSwitch.addEventListener('click', () => (state.voiceMode === 'live' ? act('voicemode_classic') : state[`${state.liveProvider ?? 'gemini'}Key`] ? act('voicemode_live') : openSettings('model', state.liveProvider ?? 'gemini')));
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
        only.hint.textContent = onlyOne ? 'Private mode: the rest stays hidden from me.' : 'Pick one app to turn on Private mode.';
        goes.textContent = s.whoGets?.text ?? '';
        model.draw(modelPicker(s), 'Not connected');
        model.hint.textContent = s.model ? 'The AI that answers you.' : 'Gemini has a free tier.';
        output.draw(outputPicker(s));
        output.hint.textContent = s.voiceMode === 'live' ? 'The voice you talk with.' : s.replies === 'voice' ? 'How my answers sound.' : 'I answer in writing.';
        input.draw(micPicker(s), 'Not available here');
        input.hint.textContent = !s.voice ? 'Type to me instead.' : s.voice.on || s.voiceMode === 'live' ? 'How I hear you.' : 'Off, so I only read what you type.';
        const isLive = s.voiceMode === 'live';
        liveSwitch.setAttribute('aria-checked', String(isLive));
        const who = s.liveProvider === 'openai' ? 'OpenAI' : 'Gemini';
        live.hint.textContent = s[`${s.liveProvider ?? 'gemini'}Key`] ? `Talk hands-free, in a call with ${who}.` : who === 'OpenAI' ? 'Needs an OpenAI key.' : 'Needs a Gemini key, or OpenAI on the Speaking page.';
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

  window.JarvisCommand = { modePicker, privatePicker, modelPicker, outputPicker, micPicker, micActs, nowLine, create };
})();
