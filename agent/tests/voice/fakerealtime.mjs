// A stand-in for OpenAI's Realtime socket. sent: what we sent it (parsed). say(event): it sends us one.
export function fakeRealtime({ refuse = false, auto = true } = {}) {
  const made = [];
  class WS {
    constructor(url, opts) {
      Object.assign(this, { url, opts, sent: [], readyState: 0, closed: false });
      made.push(this);
      setImmediate(() => {
        if (this.closed) return;
        if (refuse) { this.onerror?.({}); this.onclose?.({ code: 1006, reason: '' }); return; }
        this.readyState = 1; this.onopen?.({}); if (auto) this.say({ type: 'session.created' });
      });
    }
    send(s) { const m = JSON.parse(s); this.sent.push(m); if (m.type === 'session.update' && auto) setImmediate(() => this.say({ type: 'session.updated' })); this.onsent?.(m); }
    say(m) { if (!this.closed) this.onmessage?.({ data: JSON.stringify(m) }); }
    drop(reason = '') { this.closed = true; this.readyState = 3; this.onclose?.({ code: 1006, reason }); }
    close() { this.closed = true; this.readyState = 3; }
  }
  return { WS, made, get ws() { return made.at(-1); } };
}
export const tick = (ms = 5) => new Promise((r) => { setTimeout(r, ms); });
