'use client';
// The first screen: what Jarvis is, the install buttons, and the orb to hold. On a wide screen the scene that follows
// (Ride.tsx) picks the orb up from here, so it hands in how the words leave and how the orb travels.
import { motion, type MotionValue } from 'motion/react';
import { type FocusEvent, type Ref, useEffect, useState } from 'react';
import type { OrbMode } from '../lib/orb.js';
import type { Release } from '../lib/release.ts';
import { InstallButtons } from './InstallButtons.tsx';
import { Orb } from './Orb.tsx';

const REPLIES = [
  'I can’t hear you from a website, sir. Install me and I will.',
  'Still a website, sir. But I admire the effort.',
  'On your own computer, this is where I’d get to work.',
];

/** The rings round the orb. The gold one fills while the button is held. */
function Rings() {
  return (
    <svg className="rings" viewBox="-330 -330 660 660" aria-hidden="true">
      <circle className="coils" r="243" pathLength="120" /><circle className="thin" r="262" /><circle className="ticks" r="279" pathLength="360" />
      <circle className="charge-track" r="298" /><circle className="charge" r="298" pathLength="100" />
      <circle className="arcs" r="318" pathLength="360" />
    </svg>
  );
}

type Move = MotionValue<number>;
type Props = {
  release: Release;
  /** What the scene makes the orb do. Null while the visitor is on the first screen. */
  acts: OrbMode | null;
  home: Ref<HTMLDivElement>;
  words: { opacity: Move; x: Move };
  hold: { opacity: Move };
  orb: { x: Move; y: Move; scale: Move };
  rings: { opacity: Move };
  onFocusWords: (e: FocusEvent) => void;
};

export function Hero({ release, acts, home, words, hold, orb, rings, onFocusWords }: Props) {
  const [own, setOwn] = useState<OrbMode>('rest'), [count, setCount] = useState(0);
  const held = own === 'listen', mode = acts ?? own;
  const press = () => setOwn('listen');
  const letGo = () => { if (held) setOwn('think'); };
  // It thinks for a moment, answers, and goes back to rest.
  useEffect(() => {
    if (own !== 'think' && own !== 'talk') return;
    const timer = setTimeout(() => { if (own === 'think') { setCount((n) => n + 1); setOwn('talk'); } else setOwn('rest'); }, own === 'think' ? 800 : 2800);
    return () => clearTimeout(timer);
  }, [own]);
  const isTalkKey = (key: string) => key === ' ' || key === 'Enter';
  const says = held ? 'Listening…' : own === 'think' ? 'Thinking…' : count ? REPLIES[(count - 1) % REPLIES.length] : '';
  return (
    <section className="hero" data-left={acts ? '' : undefined}>
      <div className="wrap hero-in">
        <motion.div className="hero-words" style={words} onFocus={onFocusWords}>
          <h1><span>An AI butler</span> <span>that works your</span> <span>computer</span></h1>
          <p className="lead">Jarvis is a voice assistant modelled on the one in Iron Man. Say what you want: it looks at your screen, answers out loud, and clicks and types in your own apps. Free and open source.</p>
          <InstallButtons release={release} />
        </motion.div>
        <div className="stage-orb" data-mode={mode}>
          <div className="reactor" ref={home}>
            <motion.div className="flyer" style={orb}>
              <motion.div className="rings-in" style={rings}><Rings /></motion.div>
              <Orb className="hero-orb" cells={56} rad={17} mode={mode} floor={false} enter follow />
            </motion.div>
          </div>
          <motion.div className="hold" style={hold}>
            <button type="button" className={held ? 'capsule on' : 'capsule'} onPointerDown={press} onPointerUp={letGo} onPointerLeave={letGo} onPointerCancel={letGo}
              onKeyDown={(e) => { if (isTalkKey(e.key)) { e.preventDefault(); if (!e.repeat) press(); } }} onKeyUp={(e) => { if (isTalkKey(e.key)) letGo(); }}
              onFocus={onFocusWords} onBlur={letGo} onContextMenu={(e) => e.preventDefault()}>
              <span className="wave" aria-hidden="true"><i /><i /><i /><i /><i /></span>Hold to talk
            </button>
            <p role="status">{says}</p>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
