// The page with sample data (?demo): a pretend Mac that sends the same messages as the real one, so the look can be
// tried and tested without Jarvis. Nothing here is real, and nothing leaves the phone.
'use strict';
(() => {
  const J = window.Jarvis;
  if (!J.demo) return;
  const CAN = ['chats', 'mode', 'control', 'hands', 'voice', 'power', 'files'];
  const FAST = new URLSearchParams(location.search).get('demo') === 'fast' ? 0.08 : 1; // for the tests
  let on = () => {}, state = () => {}, unlinked = () => {}, mode = 'background', speaks = 'phone', linked = true, viewing = false, run = 0, hands = false, answers = new Map(), n = 0;
  const wait = (ms) => new Promise((r) => { setTimeout(r, ms * FAST); });
  const id = (p) => `${p}${++n}`;

  // ---------- the pretend Mac's screen: a mail app, a calendar, a pointer ----------
  const W = 1280, H = 800, c = document.createElement('canvas'), x = c.getContext('2d');
  c.width = W; c.height = H;
  const MAILS = [
    ['Dana Whitfield', 'Lunch on Thursday?', '16:42', 'Are you free on Thursday at one? The place on the corner has a table for us. Let me know today if you can.'],
    ['City Library', 'Two books are due on Friday', '14:05', 'The books you borrowed on 11 December are due back on Friday. You can renew them once.'],
    ['Marco Reyes', 'Photos from the lake', '11:30', 'Here are the ones I like best. The third is my favourite, the light was perfect.'],
    ['Rail Tickets', 'Your seats for 3 January', '09:12', 'Coach 4, seats 21 and 22. Doors close two minutes before departure.'],
  ];
  const mac = { app: 'desk', mail: 0, reply: '', scroll: 0, p: { x: 700, y: 520 }, to: { x: 700, y: 520 }, press: 0 };
  const DAY = [['10:00', 'Dentist', 120], ['13:00', 'Lunch with Dana', 246], ['15:30', 'Call with Marco', 402]];
  const t = (s, px, py, size, colour, weight = 400) => { x.font = `${weight} ${size}px system-ui, sans-serif`; x.fillStyle = colour; x.fillText(s, px, py); };
  function wrap(s, px, py, width, size, colour) {
    x.font = `400 ${size}px system-ui, sans-serif`; x.fillStyle = colour;
    let line = '', y = py;
    for (const w of s.split(' ')) { if (x.measureText(`${line}${w}`).width > width) { x.fillText(line, px, y); line = ''; y += size * 1.55; } line += `${w} `; }
    x.fillText(line, px, y);
    return y;
  }
  function draw() {
    x.fillStyle = '#284b52'; x.fillRect(0, 0, W, H);
    x.fillStyle = '#31606a'; x.beginPath(); x.moveTo(0, 560); x.lineTo(420, 380); x.lineTo(760, 600); x.lineTo(1040, 430); x.lineTo(W, 590); x.lineTo(W, H); x.lineTo(0, H); x.fill();
    x.fillStyle = 'rgba(12, 24, 28, .8)'; x.fillRect(0, 0, W, 28);
    t(mac.app === 'calendar' ? 'Calendar' : mac.app === 'mail' ? 'Mail' : 'Finder', 24, 19, 14, '#fff', 600); t('Tue 18:04', W - 92, 19, 14, '#fff');
    if (mac.app !== 'desk') {
      x.fillStyle = '#f7f8f8'; x.fillRect(120, 70, 1040, 660); x.fillStyle = '#e4e8e9'; x.fillRect(120, 70, 1040, 44);
      ['#e8665d', '#e6b84a', '#63b35c'].forEach((k, i) => { x.fillStyle = k; x.beginPath(); x.arc(144 + i * 22, 92, 6, 0, 7); x.fill(); });
    }
    if (mac.app === 'mail') {
      t('Inbox', 230, 98, 16, '#1c2b2f', 600);
      MAILS.forEach(([who, what, at], i) => {
        const y = 114 + i * 86 - mac.scroll;
        if (y < 60) return;
        if (i === mac.mail) { x.fillStyle = '#cfe3ea'; x.fillRect(120, y, 380, 86); }
        t(who, 144, y + 34, 17, '#14262b', 600); t(at, 446, y + 34, 13, '#60757b'); t(what, 144, y + 60, 15, '#3b5056');
      });
      const [who, what, , body] = MAILS[mac.mail];
      x.fillStyle = '#d4dadc'; x.fillRect(500, 114, 1, 616);
      t(what, 536, 166, 25, '#14262b', 600); t(who, 536, 196, 16, '#60757b');
      const y = wrap(body, 536, 246, 580, 18, '#26383d');
      if (mac.reply) { x.fillStyle = '#eaf1f3'; x.fillRect(524, y + 40, 612, 190); t(`Reply to ${who}`, 546, y + 72, 15, '#60757b'); wrap(mac.reply, 546, y + 106, 560, 18, '#14262b'); x.fillStyle = '#2b7a90'; x.fillRect(1030, y + 184, 88, 32); t('Send', 1056, y + 205, 15, '#fff', 600); }
    }
    if (mac.app === 'calendar') { t('Tomorrow', 230, 98, 16, '#1c2b2f', 600); for (const [at, what, py] of DAY) { x.fillStyle = '#cfe3ea'; x.fillRect(230, py + 40, 880, 92); t(at, 144, py + 66, 16, '#60757b'); t(what, 254, py + 72, 20, '#14262b', 600); } }
    mac.p.x += (mac.to.x - mac.p.x) * 0.35; mac.p.y += (mac.to.y - mac.p.y) * 0.35;
    if (mac.press > 0) { x.strokeStyle = '#6fd6ff'; x.lineWidth = 3; x.beginPath(); x.arc(mac.p.x, mac.p.y, 26 - mac.press * 5, 0, 7); x.stroke(); mac.press--; }
    x.save(); x.translate(mac.p.x, mac.p.y); x.beginPath(); x.moveTo(0, 0); x.lineTo(0, 24); x.lineTo(6, 18); x.lineTo(11, 28); x.lineTo(15, 26); x.lineTo(10, 17); x.lineTo(18, 17); x.closePath(); x.fillStyle = '#111'; x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 1.5; x.stroke(); x.restore();
  }
  setInterval(() => { if (viewing && !document.hidden) { draw(); on({ kind: 'frame', jpeg: c.toDataURL('image/jpeg', 0.8).split(',')[1] }); } }, 160 * FAST);
  const go = (px, py) => { mac.to = { x: px, y: py }; mac.press = 4; };

  // ---------- what he does ----------
  async function say(words, me, r) {
    for (const part of words.match(/\S+\s*/g) ?? []) { if (me !== run) return; on({ kind: 'agent', id: r, delta: part }); await wait(38); }
    if (me !== run) return;
    on({ kind: 'agent', id: r, text: words, final: true });
    if (hands && speaks === 'phone') { on({ kind: 'speaking', on: true }); await wait(2600); if (me === run) on({ kind: 'speaking', on: false }); }
  }
  async function step(me, r, tool, ms, does) { if (me !== run) return false; on({ kind: 'agent', id: r, tool }); does?.(); await wait(ms); return me === run; }
  const question = (prompt, yes, no) => new Promise((done) => { const q = id('q'); answers.set(q, done); on({ kind: 'ask', id: q, prompt, choices: [yes, no] }); });

  const MAIL = "You have four new emails, sir. One needs an answer today:\n\n- **Dana Whitfield** asks if you're free for lunch on Thursday at one\n- **City Library** says two books are due on Friday\n- **Marco Reyes** sent photos from the lake\n- **Rail Tickets** confirms your seats for 3 January\n\nYour Thursday is clear at one. Shall I tell Dana yes?";
  async function answer(q) {
    const me = ++run, r = id('r');
    on({ kind: 'agent', id: r, state: 'start' });
    await wait(700);
    if (/mail/i.test(q)) {
      if (!(await step(me, r, 'opening Mail', 1300, () => { mac.app = 'mail'; mac.mail = 0; mac.reply = ''; go(300, 150); }))) return;
      if (!(await step(me, r, 'working in Mail', 1500, () => { mac.mail = 1; go(300, 240); }))) return;
      if (!(await step(me, r, 'reading 4 emails', 1700, () => { mac.mail = 0; go(820, 260); }))) return;
      return say(MAIL, me, r);
    }
    if (/yes|dana|reply|tell/i.test(q)) {
      if (!(await step(me, r, 'working in Mail', 1700, () => { mac.app = 'mail'; mac.mail = 0; mac.reply = 'Thursday at one is perfect. See you there!'; go(820, 420); }))) return;
      const yes = await question('Send "Thursday at one is perfect. See you there!" to Dana Whitfield?', 'Send', "Don't send");
      if (me !== run) return;
      if (yes) { if (!(await step(me, r, 'sending the reply', 900, () => go(1074, 480)))) return; mac.reply = ''; }
      return say(yes ? 'Sent. Dana knows you will be there on Thursday at one.' : 'Not sent. The reply is still open in Mail, if you want to change it.', me, r);
    }
    if (/screen/i.test(q)) { if (!(await step(me, r, 'looking at your screen', 1400))) return; return say(mac.app === 'mail' ? "Mail is open, on Dana's message about lunch on Thursday. Nothing else is waiting for you." : 'Just your desktop, sir. No windows are open.', me, r); }
    if (/next|today|calendar|tomorrow/i.test(q)) { if (!(await step(me, r, 'working in Calendar', 1500, () => { mac.app = 'calendar'; go(420, 200); }))) return; return say('Nothing more today. Tomorrow you have three things:\n\n| When | What |\n|---|---|\n| 10:00 | Dentist |\n| 13:00 | Lunch with Dana |\n| 15:30 | Call with Marco |', me, r); }
    return say('This page only has sample data, so I can\'t do that here. Try **Check my email**, then answer **yes**.', me, r);
  }
  const heard = async (words) => { on({ kind: 'heard', busy: true }); await wait(700); on({ kind: 'heard', busy: false, text: words }); ask(words); };
  let now = [];
  const sent = new Map();
  const ask = (text, picture) => { const m = { kind: 'you', id: id('u'), text, ...(picture ? { picture } : {}) }; now.push(m); on(m); return answer(text); };
  async function talk() {
    for (const words of ['Check my email', 'Yes, tell Dana I will be there']) {
      await wait(1500);
      let said = '';
      for (const w of words.split(' ')) { if (!hands) return; said += `${said ? ' ' : ''}${w}`; on({ kind: 'listening', words: said }); await wait(240); }
      await wait(500); if (!hands) return;
      on({ kind: 'listening', words: '' }); await ask(words); await wait(900);
      if (!hands) return;
    }
  }

  // ---------- past chats ----------
  const ago = (d, h = 12) => new Date(Date.now() - d * 86_400_000).setHours(h, 0, 0, 0);
  let past = [
    ['Why is my Mac slow this morning?', ago(1, 9), 'A browser tab was using most of the memory. I closed nothing: it is the one called **Holiday map**, if you want to shut it yourself.'],
    ['Rename the scans in Downloads by date', ago(1, 8), 'Done. Fourteen scans now start with their date, and two had none, so I left those alone.'],
    ['Draft a note for the neighbours about the party', ago(3), 'Here is a short one:\n\n> We have friends over on Saturday from seven. We will turn the music down at eleven. Knock any time if it is too loud.'],
    ['Compare train and plane to Lisbon', ago(6), 'The plane is quicker and the train is nicer. It takes a night and most of a day, with one change in Madrid.'],
    ['How do I add a drop-down list in a spreadsheet?', ago(12), '1. Select the cells\n2. Open **Data**, then **Data validation**\n3. Choose **List** and type the options, with commas between them'],
    ['What to cook with leeks and eggs', ago(20), 'A leek frittata: soften two leeks slowly in butter, pour over six eggs, and finish it under the grill.'],
  ].map(([title, at, text], i) => ({ id: `p${i}`, title, at, text }));
  const found = (q, list) => list.flatMap((y) => {
    if (!q) return [y];
    const t = (y.text ?? '').replace(/[*#>|]/g, ''), at = t.toLowerCase().indexOf(q.toLowerCase());
    return at >= 0 ? [{ ...y, hit: { id: `${y.id}r`, text: `${at > 30 ? '…' : ''}${t.slice(Math.max(0, at - 30), at + 70)}…` } }] : y.title.toLowerCase().includes(q.toLowerCase()) ? [{ ...y, hit: { id: `${y.id}u`, text: y.title } }] : [];
  });
  const hello = () => ({ kind: 'history', items: [], name: 'iPhone', taps: true, state: { address: 'sir', mode, speaks, can: CAN } });

  J.link = {
    linked: () => linked, fast: () => false,
    start(o) { ({ on, state, unlinked } = o); state('connecting'); setTimeout(() => { state('on'); on(hello()); }, 500 * FAST); },
    retry() { state('connecting'); setTimeout(() => state('on'), 900 * FAST); },
    async pair(code) { await wait(500); if (code.replace(/\W/g, '').length < 8) return "That code is too short. It has eight letters and numbers."; linked = true; return ''; },
    async attach(body, _name, photo) { const k = id('f'); await wait(400); if (photo) sent.set(k, URL.createObjectURL(body)); return k; },
    unlink(note) { linked = false; run++; unlinked(note); },
    send(m) {
      switch (m.type) {
        case 'ask': if (m.attach) return void ask(m.text, sent.get(m.attach)); if (m.chat) { const p = past.find((y) => y.id === m.chat); now = [{ kind: 'you', id: `${p.id}u`, text: p.title }, { kind: 'agent', id: `${p.id}r`, text: p.text, final: true }]; } return void ask(m.text);
        case 'audio': return void heard('Check my email');
        case 'answer': answers.get(m.id)?.(m.yes); return void answers.delete(m.id);
        case 'view': viewing = m.on; return;
        case 'quick': if (m.name === 'stop_talking') { run++; on({ kind: 'speaking', on: false }); on({ kind: 'agent', id: `r${n}`, final: true, text: 'Stopped.' }); } return;
        case 'tap': go(m.x * W, m.y * H); if (mac.app === 'mail' && m.x * W < 500) mac.mail = Math.max(0, Math.min(3, Math.floor((m.y * H - 114 + mac.scroll) / 86))); return;
        case 'scroll': mac.scroll = Math.max(0, Math.min(120, mac.scroll - m.dy * H)); return;
        case 'type': mac.reply = `${mac.reply}${mac.reply ? ' ' : ''}${m.text}`; mac.app = 'mail'; return;
        case 'mode': mode = m.mode; return on({ kind: 'state', state: { address: 'sir', mode, speaks, can: CAN } });
        case 'voice': speaks = m.on; return;
        case 'hands': hands = m.on; if (hands) talk(); else run++; return;
        case 'forget': past = m.all ? [] : past.filter((y) => y.id !== m.id); if (m.all || m.id === 'now') { now = []; run++; on({ kind: 'chat', now: true, items: [] }); } // falls through
        case 'chats': return on({ kind: 'chats', ...(m.q ? { q: m.q } : {}), items: found(m.q, [...(now.length ? [{ id: 'now', title: now[0].text, at: Date.now(), now: true }] : []), ...past]) });
        case 'chat': { const p = past.find((y) => y.id === m.id); run++; return on(p ? { kind: 'chat', ...p, items: [{ kind: 'you', id: `${p.id}u`, text: p.title }, { kind: 'agent', id: `${p.id}r`, text: p.text, final: true }] } : { kind: 'chat', now: true, items: now }); }
        case 'new': run++; now = []; return on({ kind: 'chat', now: true, items: [] });
        case 'power': state(m.on ? 'starting' : 'stopping'); if (m.on) setTimeout(() => { state('on'); on(hello()); }, 1800 * FAST); else setTimeout(() => state('off'), 500 * FAST); return;
        default:
      }
    },
  };

  // Ways to see what doesn't happen by itself, in the ⋯ menu, and a word that this isn't real.
  const rows = J.$('demo-rows');
  rows.hidden = false;
  rows.append(J.el('p', 'hint', 'This page has sample data. See it when:'));
  for (const [name, show] of [['Jarvis is off', () => state('off')], ["The Mac doesn't answer", () => state('lost')], ['The phone is not linked yet', () => J.link.unlink('')]]) {
    const b = J.el('button', 'btn', name); b.type = 'button'; b.addEventListener('click', () => { J.sheets.close('more-sheet'); run++; show(); }); rows.append(b);
  }
})();
