// The timing of the scene that stays in place while you scroll (components/Ride.tsx). Everything follows one number, how
// far the scene has been scrolled, from 0 to 1. So it plays forward when you scroll down and backward when you scroll up.
import type { OrbMode } from './orb.js';

export const SAID = ['Reply', 'to', 'Sam', 'that', 'Friday', 'works'];
export const REPLY = 'Hi Sam, Friday at 10 works for me. See you there.';

/** The four chapters. `at` is where each one begins to show, and where its link leads. */
export const CHAPTERS = [
  { at: 0.03, name: 'Talk', title: 'You talk', text: 'Hold two keys and speak, or type. “Scroll down” and other simple commands happen at once, without the AI.' },
  { at: 0.24, name: 'Plan', title: 'Your AI plans', text: 'The AI you pick gets your words and a picture of the screen. It suggests the steps.' },
  { at: 0.46, name: 'Check', title: 'Safety checks', text: 'Fixed rules on your own computer decide, not the AI. Harmless steps go ahead. Sending waits for your yes.' },
  { at: 0.69, name: 'Click', title: 'Jarvis clicks', text: 'It presses the real buttons in your apps. After each step it looks again before the next one.' },
] as const;

/** What happens at once, and when: three planned steps, three verdicts, Reply is pressed, the question, the yes. */
export const BEATS = [0.33, 0.37, 0.41, 0.51, 0.56, 0.61, 0.735, 0.86, 0.925] as const;
export const BEAT = { plan: 1, verdict: 4, reply: 7, ask: 8, sent: 9 } as const;
export const ASKED = BEATS[BEAT.ask - 1];

/** How far `s` is between two points, 0 to 1. */
export const part = (s: number, from: number, to: number) => Math.min(1, Math.max(0, (s - from) / (to - from)));

export const beatAt = (s: number) => BEATS.filter((at) => s >= at).length;
export const chapterAt = (s: number) => Math.max(0, CHAPTERS.filter((c) => s >= c.at).length - 1);
export const typedAt = (s: number) => REPLY.slice(0, Math.round(part(s, 0.75, 0.845) * REPLY.length));
export const orbModeAt = (s: number): OrbMode => (s < 0.18 ? 'listen' : s < 0.66 ? 'think' : s >= ASKED ? 'talk' : 'rest');

/** On a wide screen the first screen is part of the scene: it leaves during this first bit of the scrolling. */
export const LEAVES = 0.09;
export const rideFrom = (scrolled: number) => part(scrolled, 0.06, 1);
