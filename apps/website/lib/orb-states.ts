import type { OrbMode } from './orb.js';

/** What the orb looks like in each state, and what that means. */
export const STATES: { mode: OrbMode; name: string; text: string }[] = [
  { mode: 'rest', name: 'Waiting', text: 'Turns slowly and blinks now and then.' },
  { mode: 'listen', name: 'Listening', text: 'Its surface ripples while you speak.' },
  { mode: 'think', name: 'Thinking', text: 'Spins faster, with a light racing round it.' },
  { mode: 'talk', name: 'Speaking', text: 'The core swells with every word it says.' },
];
