// @ts-check
// "See it work first": a command of theirs, read as Jarvis would read it, before any AI, key or permission is set up.
// Nothing is moved, looked at or sent: this only says what it would do.
// The idea is Freefall's first look (https://github.com/walidboulanouar/freefall, AppState.swift), MIT License, Copyright
// (c) 2026 Freefall contributors. The full licence text is at the top of instant.mjs, which does the reading.
import { matchInstant } from './instant.mjs';

export const FIRST_LOOKS = ['scroll down', 'next tab', 'open Notes', 'open Notepad']; // the page shows the one this computer has

/** What Jarvis would do with one of these, and how long reading it took; null for anything else.
 *  @param {unknown} text @param {{ mac?: boolean, now?: () => number }} [o] @returns {{ text: string, would: string, ms: number } | null} */
export function firstLook(text, { mac = process.platform === 'darwin', now = () => performance.now() } = {}) {
  if (typeof text !== 'string' || !FIRST_LOOKS.includes(text)) return null;
  const from = now(), what = matchInstant(text, { mac, app: 'Safari' }), ms = Math.round(now() - from);
  if (!what) return null;
  const would = what.kind === 'scroll' ? `scroll the page ${(what.pages ?? what.amount ?? 1) < 0 ? 'up' : 'down'}` : what.kind === 'open' ? `open ${what.target}` : what.kind === 'key' ? `press the keys for the ${text}` : text;
  return { text, would, ms };
}
