import type { System } from './release.ts';

/** Which computer this is, from what the browser says. Null for phones, Linux and anything else. */
export function systemFrom(userAgent: string, touchPoints = 0): System | null {
  if (/iPhone|iPad|iPod|Android/i.test(userAgent)) return null;
  if (/Macintosh/i.test(userAgent)) return touchPoints > 1 ? null : 'mac'; // an iPad calls itself a Mac
  if (/Windows NT/i.test(userAgent)) return 'windows';
  return null;
}
