// @ts-check
// The two things the live cameras ask YouTube, both made for other programs: a video's title, and a channel's newest videos.
import { guardFetch } from '../core/tools.mjs';

/** @param {{ fetch?: typeof globalThis.fetch, guard?: (url: string) => Promise<string | null> }} [o] guard: why an address may not be opened */
export function fromYouTube({ fetch = globalThis.fetch, guard = guardFetch } = {}) {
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
    /** As XML; '' when there is none. @param {string} channel */
    async feed(channel) {
      const r = await get(`https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channel)}`);
      return r.ok ? r.text() : '';
    },
  };
}
