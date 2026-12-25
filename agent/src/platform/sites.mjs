// @ts-check
// Websites people open by name ("open YouTube"). Asked only when no app of that name is installed, so whoever has the
// Spotify app gets the app and everyone else the site. Names that aren't here go to the model, which knows many more.

/** @type {Map<string, string>} */
const SITES = new Map(Object.entries({
  youtube: 'www.youtube.com', 'you tube': 'www.youtube.com', 'youtube music': 'music.youtube.com', google: 'www.google.com', gmail: 'mail.google.com', 'google mail': 'mail.google.com',
  'google docs': 'docs.google.com', 'google sheets': 'sheets.google.com', 'google slides': 'slides.google.com', 'google drive': 'drive.google.com', 'google calendar': 'calendar.google.com',
  'google maps': 'www.google.com/maps', 'google photos': 'photos.google.com', 'google meet': 'meet.google.com', 'google translate': 'translate.google.com', 'google news': 'news.google.com', 'google ai studio': 'aistudio.google.com',
  gemini: 'gemini.google.com', chatgpt: 'chatgpt.com', 'chat gpt': 'chatgpt.com', claude: 'claude.ai', perplexity: 'www.perplexity.ai', copilot: 'copilot.microsoft.com',
  netflix: 'www.netflix.com', spotify: 'open.spotify.com', hulu: 'www.hulu.com', 'disney plus': 'www.disneyplus.com', 'prime video': 'www.primevideo.com', twitch: 'www.twitch.tv', soundcloud: 'soundcloud.com',
  facebook: 'www.facebook.com', instagram: 'www.instagram.com', linkedin: 'www.linkedin.com', 'linked in': 'www.linkedin.com', reddit: 'www.reddit.com', tiktok: 'www.tiktok.com', 'tik tok': 'www.tiktok.com', twitter: 'x.com', x: 'x.com',
  pinterest: 'www.pinterest.com', whatsapp: 'web.whatsapp.com', telegram: 'web.telegram.org', discord: 'discord.com/app', slack: 'app.slack.com', outlook: 'outlook.com',
  github: 'github.com', 'git hub': 'github.com', gitlab: 'gitlab.com', 'stack overflow': 'stackoverflow.com', notion: 'www.notion.so', figma: 'www.figma.com', canva: 'www.canva.com', overleaf: 'www.overleaf.com', excalidraw: 'excalidraw.com', trello: 'trello.com',
  amazon: 'www.amazon.com', ebay: 'www.ebay.com', etsy: 'www.etsy.com', wikipedia: 'www.wikipedia.org', 'hacker news': 'news.ycombinator.com', duolingo: 'www.duolingo.com', airbnb: 'www.airbnb.com',
}));
// A maker's name in front, or what kind of app it is: "Outlook" is "Microsoft Outlook".
const EXTRA = new Set(['microsoft', 'google', 'adobe', 'apple', 'app', 'desktop']);

/** @param {unknown} s */
const words = (s) => /** @type {string[]} */ (String(s ?? '').toLowerCase().replace(/\+/g, ' plus ').match(/[\p{L}\p{N}]+/gu) ?? []);

/** The address of a site known by this name, or null. @param {unknown} name @returns {string | null} */
export function siteFor(name) {
  const w = words(name);
  if (w[0] === 'the') w.shift();
  if (w.length > 1 && ['website', 'site'].includes(w[w.length - 1])) w.pop();
  const at = SITES.get(w.join(' '));
  return at ? `https://${at}` : null;
}

/** Whether an installed app is the thing they named, not another that only starts the same ("YouTube", "YouTube Music").
 *  @param {string} said @param {string} app */
export function isSameApp(said, app) {
  const want = words(said);
  return words(app).every((w) => want.includes(w) || EXTRA.has(w));
}
