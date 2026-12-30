// @ts-check
// The two things the live cameras ask YouTube, both made for other programs: a video's title, and what a channel has live.
import { guardFetch } from '../core/tools.mjs';

const FRESH = 30 * 60_000;

/** @param {{ fetch?: typeof globalThis.fetch, guard?: (url: string) => Promise<string | null>, now?: () => number }} [o] guard: why an address may not be opened */
export function fromYouTube({ fetch = globalThis.fetch, guard = guardFetch, now = Date.now } = {}) {
  /** @type {Map<string, { at: number, xml: string }>} */ const read = new Map();
  const get = async (/** @type {string} */ url) => {
    const no = await guard(url);
    if (no) throw new Error(no);
    return fetch(url, { signal: AbortSignal.timeout(8000) });
  };
  return {
    /** Null when it is gone, private, or may not be shown outside YouTube. @param {string} id @returns {Promise<string | null>} */
    async title(id) {
      const r = await get(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`);
      return r.ok ? String(/** @type {{ title?: unknown }} */ (await r.json()).title ?? '') || null : null;
    },
    /** Its live streams, newest first, or its newest videos when it has no list of them. As XML; '' when there is none. @param {string} of a channel or a playlist */
    async feed(of) {
      const had = read.get(of);
      if (had && now() - had.at < FRESH) return had.xml;
      // Every channel UCx has a playlist UULVx with only its live streams.
      for (const q of of.startsWith('UC') ? [`playlist_id=UULV${of.slice(2)}`, `channel_id=${of}`] : [`playlist_id=${of}`]) {
        const r = await get(`https://www.youtube.com/feeds/videos.xml?${q}`);
        if (r.ok) { const xml = await r.text(); read.set(of, { at: now(), xml }); return xml; }
      }
      return '';
    },
  };
}
