// Everything Jarvis can do, for the list on the page. It follows the app's own "What I can do" page
// (apps/desktop/ui/panel/features.js): the ids are the same, and a test fails when one is added there and not here.

export type Feature = { id: string; name: string; text: string; say?: string; mac?: true };
export type FeatureGroup = { id: string; label: string; items: Feature[] };

export const FEATURES: FeatureGroup[] = [
  { id: 'screen', label: 'On your screen', items: [
    { id: 'explain', name: 'Explains what you see', text: 'It looks at your screen when you ask about it.', say: 'What does this error mean?' },
    { id: 'visual', name: 'Draws the answer', text: 'A moving picture made for your question, with steps or a slider.', say: 'Show me how bubble sort works' },
    { id: 'camera', name: 'Looks at what you hold up', text: 'It says what the thing is, reads its barcode and finds shops.', say: 'What am I holding?', mac: true },
    { id: 'show', name: 'Shows you where to click', text: 'It points at the button and draws on the screen.', say: 'Show me where to change my wallpaper' },
    { id: 'act', name: 'Clicks and types for you', text: 'It uses the real buttons in your own apps.', say: 'Open Notes and start a shopping list' },
    { id: 'drag', name: 'Drags things', text: 'A card, a file or a slider inside a window, with your mouse.', say: 'Drag the first card to Done', mac: true },
    { id: 'area', name: 'Answers about one area', text: 'Draw a box round something, then ask about it.' },
    { id: 'quick', name: 'Runs quick commands', text: 'Scrolling, tabs, zoom and opening apps, at once and without the AI.', say: 'Open Safari' },
    { id: 'agents', name: 'Works in the background', text: 'An agent does a longer job while you carry on.', say: 'Send an agent to compare three standing desks' },
  ] },
  { id: 'everyday', label: 'Every day', items: [
    { id: 'weather', name: 'Weather', text: 'Now and the days ahead, anywhere.', say: 'What’s the weather this weekend?' },
    { id: 'web', name: 'News and web search', text: 'It reads the pages and sums them up on a card.', say: 'What’s in the news today?' },
    { id: 'video', name: 'Videos and music', text: 'It finds the video on YouTube and plays it.', say: 'Play some relaxing piano music' },
    { id: 'livecams', name: 'Live cameras of the world', text: 'Four from different countries, or one of the place you name.', say: 'Show me live footage around the world' },
    { id: 'flights', name: 'Flights', text: 'It opens the search with your dates filled in.', say: 'Find flights from New York to Lisbon in May' },
    { id: 'calendar', name: 'Your calendar', text: 'It reads it, and adds or moves events.', say: 'What’s on my calendar tomorrow?', mac: true },
    { id: 'message', name: 'Messages', text: 'It shows you the message and asks before it goes.', say: 'Message Sam that I’m running late', mac: true },
  ] },
  { id: 'files', label: 'Files and computer', items: [
    { id: 'files', name: 'Files', text: 'It reads PDF, Word and Excel files. On a Mac it converts them too.', say: 'Turn the PDF on my desktop into a Word file' },
    { id: 'make', name: 'PDFs and pictures', text: 'It makes them and shows them on a card to download.', say: 'Make a PDF about today’s news', mac: true },
    { id: 'transcribe', name: 'Recordings', text: 'It writes down what is said in a sound file or video.', say: 'Sum up the newest recording in my Downloads' },
    { id: 'settings', name: 'Mac settings', text: 'Volume, dark mode, Wi-Fi and more.', say: 'Turn on dark mode', mac: true },
    { id: 'health', name: 'Computer check-up', text: 'Battery, space, memory and what slows it down.', say: 'How is my computer doing?' },
  ] },
  { id: 'talking', label: 'Talking to it', items: [
    { id: 'talk', name: 'Two keys to talk', text: 'Hold them in any app and speak. Typing works too.' },
    { id: 'live', name: 'Live call', text: 'A hands-free conversation. It can watch your screen during the call.' },
    { id: 'replies', name: 'Spoken answers', text: 'Pick the voice you like, or have it answer in writing.' },
    { id: 'wake', name: '“Hey Jarvis”', text: 'Say it once and keep talking. The name can be changed.' },
    { id: 'phone', name: 'Your phone', text: 'Ask, talk and see your screen from the same Wi-Fi.' },
    { id: 'shortcuts', name: 'Keyboard shortcuts', text: 'Keys to talk, type or see your list from any app.' },
  ] },
  { id: 'remember', label: 'Remembering', items: [
    { id: 'remember', name: 'Facts about you', text: 'You can see and remove everything it keeps.', say: 'Remember that I like short answers' },
    { id: 'remind', name: 'Reminders', text: 'It tells you when it’s time.', say: 'Remind me to call Mum at six' },
    { id: 'jobs', name: 'Daily jobs', text: 'They run by themselves at set times.', say: 'Every weekday at 8, sum up the tech news' },
    { id: 'meetings', name: 'Meeting alerts', text: 'It tells you before something in your calendar starts. Off until you switch it on.', mac: true },
    { id: 'briefing', name: 'Morning briefing', text: 'What’s due today, the first time you talk.' },
    { id: 'macros', name: 'Repeated tasks', text: 'Do a task once with it, save it, then say “run” and its name.' },
    { id: 'skills', name: 'Your way of working', text: 'Say “remember how to do this” after a task.' },
    { id: 'connections', name: 'Connected services', text: 'Linear, Notion, GitHub and others.' },
    { id: 'notes', name: 'Your notes', text: 'Point it at a folder of your own notes and ask about them.' },
  ] },
  { id: 'control', label: 'Staying in charge', items: [
    { id: 'stop', name: 'Stop everything', text: 'Press Esc twice, in any app.' },
    { id: 'mode', name: 'Four modes', text: 'From only explaining to using your pointer.' },
    { id: 'private', name: 'One app only', text: 'Private mode hides everything else from it.', mac: true },
    { id: 'hide', name: 'Hidden apps', text: 'Pick apps it never sees or uses, like your bank.', mac: true },
    { id: 'steady', name: 'Steady pointer', text: 'For a head pointer or joystick that drifts by itself.', mac: true },
    { id: 'allow', name: 'File permission', text: 'It can’t change files or run commands until you allow it.' },
    { id: 'ai', name: 'Choice of AI', text: 'Change the AI behind it at any time.' },
    { id: 'look', name: 'Its size', text: 'From a full orb to a small pointer beside your own.' },
    { id: 'quit', name: 'Updates', text: 'It tells you about a new version and installs it when you say so.' },
  ] },
];
