// The "What I can do" page's list: each thing I can do, words to try it with, or the page where it's switched on.
// It turns the agent's state into rows, so tests can run it without a page; panel.js draws them.
// A new ability gets a row here, and keep the wording as someone would say it.
(() => {
  'use strict';

  // A row: { id, name, text, say?, page?, tab?, act?, plain?, missing?, go?, words? }
  //   say: words to put in the ask field. page/tab: where to go instead. act: a menu action. plain: nothing to press.
  //   missing: what it needs first (its button then goes to page/tab). go: the button's label. words: for searching.
  // Rows left out (null) are things this computer can't do.
  function features(state) {
    const mac = state.os === 'mac', win = state.os === 'win', here = mac ? 'Mac' : 'computer', v = state.voice, watching = ['guide', 'dry-run'].includes(state.mode);
    const modeName = state.mode === 'guide' ? 'Guide' : 'Dry run';
    const live = !!state[`${state.liveProvider ?? 'gemini'}Key`];
    // Words to try need an AI; without one the row leads to connecting it.
    const ask = (row) => (state.model || row.missing ? row : { ...row, say: undefined, missing: 'Connect an AI first', page: 'model', tab: 'accounts' });
    const acts = watching ? { say: undefined, missing: `You're in ${modeName} mode, so I won't click`, page: 'home', go: 'Change mode' } : {};
    const list = [
      { id: 'screen', label: 'On screen', items: [
        ask({ id: 'explain', name: 'Explain what you see', text: 'I look at your screen when you ask about it.', say: 'What does this error mean?', words: 'see screen picture read understand error' }),
        ask({ id: 'visual', name: 'Explain it with a visual', text: 'I make a moving picture for your question, with steps or a slider.', say: 'Show me how bubble sort works', words: 'diagram animation chart how works teach learn picture slider' }),
        state.camera != null ? ask({ id: 'camera', name: 'Look at what you hold up', text: 'I look through the camera, say what it is, and find where to buy it.', say: 'What am I holding?', words: 'camera webcam photo see object shop price barcode label friend glasses',
          ...(state.camera ? {} : { say: undefined, missing: 'The camera is off for me', page: 'general' }) }) : null,
        ask({ id: 'show', name: 'Show you where to click', text: 'I point at the button and draw on the screen.', say: 'Show me where to change my wallpaper', words: 'guide point draw teach how learn' }),
        ask({ id: 'act', name: 'Do it for you', text: 'I click and type in your apps.', say: `Open ${win ? 'Notepad' : 'Notes'} and start a shopping list`, words: 'click type app control automate', ...acts }),
        mac ? ask({ id: 'drag', name: 'Drag things', text: 'I drag a card, a file or a slider inside a window, with your mouse.', say: 'Drag the first card to Done', words: 'move drop card file slider mouse', ...acts }) : null,
        state.snap ?? mac ? { id: 'area', name: 'Ask about one area', text: 'Draw a box round something, then ask about it.', act: 'snap', go: 'Pick an area', words: 'snip crop part region box' } : null,
        ask({ id: 'quick', name: 'Quick commands', text: `Scroll, ${mac ? 'click, double click, right click, ' : ''}change tabs, zoom, open apps. Done at once, without the AI.`, say: win ? 'Open Notepad' : 'Open Safari', words: 'fast scroll tab zoom instant pointer menu', ...acts }),
        ask({ id: 'agents', name: 'Work in the background', text: 'An agent does a longer job while you carry on.', say: 'Send an agent to compare three standing desks', words: 'subagent research long task job' }),
      ] },
      { id: 'everyday', label: 'Everyday', items: [
        ask({ id: 'weather', name: 'Weather', text: 'Now and the days ahead, anywhere.', say: "What's the weather this weekend?", words: 'rain forecast temperature' }),
        ask({ id: 'web', name: 'Look things up', text: 'The news, or a longer question: I read the pages and sum them up on a card.', say: "What's in the news today?", words: 'search web news headlines internet research' }),
        ask({ id: 'video', name: 'Find a video', text: 'I find it on YouTube and play it.', say: 'Play some relaxing piano music', words: 'youtube music watch song' }),
        ask({ id: 'livecams', name: 'Watch the world live', text: 'I put up live cameras from other countries, or one of the place you name.', say: 'Show me live footage around the world', words: 'camera webcam cams travel city beach animals space footage stream' }),
        ask({ id: 'flights', name: 'Look up flights', text: 'I open the search with your dates filled in.', say: 'Find flights from New York to Lisbon in May', words: 'travel plane ticket trip' }),
        mac ? ask({ id: 'calendar', name: 'Your calendar', text: 'I read it, and add or move events.', say: "What's on my calendar tomorrow?", words: 'event meeting appointment schedule' }) : null,
        mac ? ask({ id: 'message', name: 'Send a message', text: 'I always show it and ask you before it goes.', say: "Message Sam that I'm running late", words: 'text chat whatsapp imessage email write' }) : null,
      ] },
      { id: 'files', label: 'Files and computer', items: [
        ask({ id: 'files', name: mac ? 'Work on files' : 'Read files', text: mac ? 'Read or convert PDF, Word, Excel, pictures, sound and video.' : 'Word, PowerPoint, Excel and more.', say: mac ? 'Turn the PDF on my desktop into a Word file' : 'Sum up the Word file on my desktop',
          words: 'pdf word excel document convert compress zip picture photo audio video',
          ...(mac && !state.actions ? { say: undefined, missing: 'I can read them. To convert them, turn on “Allow file edits and commands”', page: 'general' } : {}) }),
        mac ? ask({ id: 'make', name: 'Make a PDF or picture', text: 'It shows on a card, with a button to download it.', say: "Make a PDF about today's news", words: 'pdf png document poster drawing image create file download' }) : null,
        ask({ id: 'transcribe', name: 'Write down a recording', text: 'I turn what is said in a sound file or video into text.', say: 'Sum up the newest recording in my Downloads', words: 'transcribe transcript audio video voice memo speech text',
          ...(mac || state.geminiKey || state.openaiKey ? {} : { say: undefined, missing: 'That needs a Gemini or OpenAI key', page: 'model', tab: 'accounts' }) }),
        mac ? ask({ id: 'settings', name: 'Change Mac settings', text: 'Volume, dark mode, Wi-Fi and more.', say: 'Turn on dark mode', words: 'brightness volume wifi bluetooth system' }) : null,
        ask({ id: 'health', name: `How your ${here} is doing`, text: 'Battery, space, memory and what slows it down.', say: `How is my ${here} doing?`, words: 'slow battery disk space storage performance cpu' }),
      ] },
      { id: 'talking', label: 'Talking', items: [
        v ? { id: 'talk', name: 'Talk instead of typing', text: v.on ? (v.keys ? `Hold ${v.keys} anywhere and speak.` : 'Press your talk shortcut and speak.') : 'Off. Switch on Voice control.', page: 'listening', tab: 'talking', go: v.on ? 'Options' : 'Set up', words: 'voice speak microphone dictate mic' } : null,
        { id: 'live', name: 'Have a conversation', text: `${state.voiceMode === 'live' ? 'On. ' : ''}A hands-free call, no keys to hold.${state.liveWatch ? ' I see your screen during it.' : ''}`, page: live ? 'speaking' : 'model', tab: live ? undefined : 'accounts', missing: live ? undefined : 'Needs a Gemini or OpenAI key', go: live ? 'Open' : undefined, words: 'live voice call hands free' },
        { id: 'replies', name: 'Hear my answers', text: state.replies === 'voice' ? 'On. Pick the voice you like.' : 'Off. I answer in writing.', page: 'speaking', go: state.replies === 'voice' ? 'Change voice' : 'Set up', words: 'speak voice aloud sound output' },
        v?.wake ? { id: 'wake', name: `Say “Hey ${v.wakeName || 'Jarvis'}”`, text: v.handsFree ? 'On. Say it once, then keep talking.' : v.wakeWord ? 'On. The microphone stays on to hear it.' : 'Off. It keeps the microphone on.', page: 'listening', tab: 'handsfree', go: v.wakeWord ? 'Options' : 'Set up', words: 'wake word hands free hey conversation keep talking' } : null,
        { id: 'phone', name: 'Use me from your phone', text: state.phone?.enabled ? 'On. Link a phone, or see the ones linked.' : 'Ask, talk and see your screen on the same Wi-Fi.', page: 'phone', go: state.phone?.enabled ? 'Open' : 'Set up', words: 'mobile iphone android remote qr' },
        { id: 'shortcuts', name: 'Keyboard shortcuts', text: 'Keys to talk, type to me or see your list from any app.', page: 'shortcuts', words: 'keys hotkey shortcut type ask' },
      ] },
      { id: 'remember', label: 'Remembering', items: [
        ask({ id: 'remember', name: 'Remember things about you', text: 'You can see and remove everything I keep.', say: 'Remember that I like short answers', words: 'memory facts know forget' }),
        ask({ id: 'remind', name: 'Reminders', text: 'I tell you when it’s time.', say: 'Remind me to call Mum at six', words: 'reminder todo task list commitment alarm' }),
        ask({ id: 'jobs', name: 'Do something every day', text: 'A job that runs by itself at set times.', say: 'Every weekday at 8, sum up the tech news', words: 'schedule routine repeat automatic daily job' }),
        state.meetings ? { id: 'meetings', name: 'Meeting alerts', text: state.meetings.on ? `On. I tell you ${state.meetings.lead} minutes before.` : 'Off. I can tell you before a meeting starts.', page: 'abilities', tab: 'routines', words: 'calendar appointment event alert zoom teams meet remind notify' } : null,
        { id: 'briefing', name: 'Morning briefing', text: 'What’s due today, the first time we talk.', page: 'abilities', tab: 'routines', words: 'routine day start focus todoist' },
        state.macros ? { id: 'macros', name: 'Repeat a task', text: 'Do it once with me, save it, then say “run” and its name.', page: 'abilities', tab: 'macros', words: 'macro record replay automate' } : null,
        { id: 'skills', name: 'Learn how you do things', text: 'Say “remember how to do this” after a task.', page: 'abilities', tab: 'skills', words: 'skill how-to teach' },
        { id: 'connections', name: 'Connect your apps', text: 'Linear, Notion, GitHub and others.', page: 'abilities', tab: 'connections', go: 'Connect', words: 'mcp service gmail email slack integration' },
        { id: 'notes', name: 'Work from your notes', text: 'Point me at a folder of your own notes.', page: 'secondbrain', words: 'second brain folder obsidian wiki' },
      ] },
      { id: 'control', label: 'Control', items: [
        { id: 'stop', name: 'Stop everything', text: 'Press Esc twice, in any app.', plain: true, words: 'escape cancel halt' },
        { id: 'mode', name: 'Choose how much I do', text: 'From only explaining to using your pointer.', page: 'home', go: 'Pick a mode', words: 'mode guide dry run background drive permission' },
        state.private ? { id: 'private', name: 'Let me see one app only', text: state.private.app ? `On. I only see ${state.private.app.name}.` : 'Private mode hides everything else from me.', page: 'home', go: 'Pick an app', words: 'private privacy hide screen' } : null,
        state.hidden ? { id: 'hide', name: 'Hide apps from me', text: state.hidden.apps.length ? `${state.hidden.apps.length} app${state.hidden.apps.length === 1 ? '' : 's'} hidden. I never see or use them.` : 'Pick apps I never see or use, like your bank.', page: 'general', words: 'private privacy hide bank black out secret screen picture' } : null,
        state.steadyPointer != null ? { id: 'steady', name: 'Steady pointer', text: state.steadyPointer ? 'On. Small drift doesn’t pause me.' : 'For a head pointer or joystick that drifts by itself.', page: 'general', words: 'assistive accessibility eye tracker joystick gamepad drift mouse' } : null,
        { id: 'allow', name: 'File and command permission', text: state.actions ? 'On. I can change files and run commands.' : 'Off. I can’t change files or run commands.', page: 'general', words: 'allow permission safety terminal edit' },
        { id: 'ai', name: 'Choose the AI', text: state.model ? `Now: ${state.model.name}. Gemini has a free tier.` : 'None yet. Gemini has a free tier.', page: 'model', words: 'model gemini claude openai chatgpt key account local ollama' },
        { id: 'look', name: 'How I look', text: 'My size on the screen.', page: 'appearance', words: 'appearance size theme name' },
        { id: 'quit', name: 'Quit or update me', text: 'On the General page, with help and logs.', page: 'general', words: 'exit close turn off version update help logs' },
      ] },
    ];
    return list.map((g) => ({ ...g, items: g.items.filter(Boolean).map((x) => ({ ...x, go: x.missing ? x.go ?? 'Set up' : x.say ? 'Try it' : x.go ?? 'Open' })) }));
  }

  // Every word typed has to be in the row's own words, wherever they are.
  function find(groups, q) {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return groups.flatMap((g) => g.items).filter((x) => { const all = `${x.name} ${x.text} ${x.say ?? ''} ${x.words ?? ''}`.toLowerCase(); return words.every((w) => all.includes(w)); });
  }

  window.JarvisFeatures = { features, find };
})();
