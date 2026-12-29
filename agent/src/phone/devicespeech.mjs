// @ts-check
// A recording as words, recognised on this Mac by the voice helper (jarvis-voice --transcribe): no key, and the sound
// never leaves the Mac. Used for a phone's voice notes when there's no Gemini or OpenAI key.
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

/**
 * null when there's no helper to ask (Windows, Linux, tests).
 * @param {{ helper: string, lang?: () => string, timeout?: number }} o
 * @returns {null | ((buf: Buffer, said?: string) => Promise<string>)}  said: the language spoken, when it's known
 */
export function createDeviceTranscriber({ helper, lang = () => 'auto', timeout = 70_000 }) {
  if (!helper) return null;
  return async (buf, said) => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'jarvis-note-')), file = path.join(dir, 'note.wav');
    try {
      await fs.writeFile(file, buf, { mode: 0o600 });
      const out = await new Promise((/** @type {(s: string) => void} */ res) => { execFile(helper, ['--transcribe', file, '--lang', said || lang()], { timeout }, (_e, stdout) => res(String(stdout))); });
      let r = null;
      try { r = JSON.parse(out.trim().split('\n').pop() || 'null'); } catch {}
      if (typeof r?.text === 'string') return r.text.trim();
      throw new Error(r?.error || 'the voice helper gave no answer');
    } finally { await fs.rm(dir, { recursive: true, force: true }); }
  };
}
