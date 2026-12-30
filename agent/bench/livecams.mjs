// Which cameras of the built-in list are still there: asks YouTube for each one's title. The player has the last word on
// whether one is live; this finds the ones that are gone, blocked, or something else by now. Run: node agent/bench/livecams.mjs
import { looksLive } from '../src/livecams/find.mjs';
import { CAMS } from '../src/livecams/list.mjs';
import { fromYouTube } from '../src/livecams/youtube.mjs';

const { title } = fromYouTube();
let bad = 0;
await Promise.all(CAMS.map(async (c) => {
  const t = await title(c.id).catch((e) => `(${e.message})`);
  if (t && looksLive(t, {})) return;
  bad++; console.log(`${c.id}  ${c.name} (${c.place || c.country}): ${t ?? 'gone or not to be shown elsewhere'}`);
}));
console.log(`${CAMS.length - bad} of ${CAMS.length} look fine.`);
