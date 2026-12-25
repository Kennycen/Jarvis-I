// Websites by the name people say ("open YouTube"), and when an app with a longer name isn't the one they mean.
// Run: npm test -- sites
import assert from 'node:assert/strict';
import { isSameApp, siteFor } from '../../src/platform/sites.mjs';

for (const [said, url] of [['YouTube', 'https://www.youtube.com'], ['you tube', 'https://www.youtube.com'], ['  the YouTube website ', 'https://www.youtube.com'], ['Google Docs', 'https://docs.google.com'], ['gmail', 'https://mail.google.com'], ['Disney+', 'https://www.disneyplus.com'], ['ChatGPT', 'https://chatgpt.com']]) assert.equal(siteFor(said), url, said);
for (const said of ['', 'Notes', 'Qwertyuiop', 'youtube and play jazz', 'constructor', '__proto__', null]) assert.equal(siteFor(said), null, String(said));
// Outlook is Microsoft Outlook; YouTube isn't YouTube Music.
for (const [said, app] of [['Outlook', 'Microsoft Outlook'], ['Chrome', 'Google Chrome'], ['Spotify', 'Spotify'], ['Slack', 'Slack Desktop']]) assert.ok(isSameApp(said, app), said);
for (const [said, app] of [['YouTube', 'YouTube Music'], ['Notion', 'Notion Calendar']]) assert.ok(!isSameApp(said, app), said);
console.log('sites: ok');
