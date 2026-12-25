// @ts-check
// When the mic opened by itself after a reply, what it heard may be them talking to somebody else, or the TV. The model
// is asked to say so with a mark; the mark is taken out here, so nothing is shown or said.

export const NOT_FOR_ME = '[not for me]';

/** @param {string} who */
export const strayNote = (who) => `(The mic opened by itself after your last reply, so these may be words ${who} said to somebody else, or somebody else's. If they clearly aren't meant for you, reply with only ${NOT_FOR_ME} and call no tools. If they could be meant for you, answer as usual.)`;

/** The reply's text as it streams in. silent: the whole reply is the mark, and none of it came out. */
export class StrayFilter {
  constructor() { this.buf = ''; this.silent = false; this.open = true; }
  /** @param {string} text */
  push(text) {
    if (this.silent) return '';
    if (!this.open) return text;
    this.buf += text;
    const s = this.buf.trimStart().toLowerCase();
    if (s.startsWith(NOT_FOR_ME)) { this.silent = true; this.buf = ''; return ''; }
    return NOT_FOR_ME.startsWith(s) ? '' : this.flush();
  }
  /** What was held back as a possible mark. */
  flush() { const b = this.buf; this.buf = ''; if (b) this.open = false; return b; }
}
