'use client';
// The first screen: what Jarvis is, the install buttons, and the orb to hold.
import { useEffect, useState } from 'react';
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

export function Hero({ release }: { release: Release }) {
  const [mode, setMode] = useState<OrbMode>('rest'), [count, setCount] = useState(0);
  const held = mode === 'listen';
  const press = () => setMode('listen');
  const letGo = () => { if (held) setMode('think'); };
  // It thinks for a moment, answers, and goes back to rest.
  useEffect(() => {
    if (mode !== 'think' && mode !== 'talk') return;
    const timer = setTimeout(() => { if (mode === 'think') { setCount((n) => n + 1); setMode('talk'); } else setMode('rest'); }, mode === 'think' ? 800 : 2800);
    return () => clearTimeout(timer);
  }, [mode]);
  const isTalkKey = (key: string) => key === ' ' || key === 'Enter';
  const says = held ? 'Listening…' : mode === 'think' ? 'Thinking…' : count ? REPLIES[(count - 1) % REPLIES.length] : '';
  return (
    <section className="hero">
      <div className="wrap hero-in">
        <div className="hero-words">
          <h1><span>An AI butler</span> <span>that works your</span> <span>computer</span></h1>
          <p className="lead">Jarvis is a voice assistant modelled on the one in Iron Man. Say what you want: it looks at your screen, answers out loud, and clicks and types in your own apps. Free and open source.</p>
          <InstallButtons release={release} />
        </div>
        <div className="stage-orb" data-mode={mode}>
          <div className="reactor"><Rings /><Orb className="hero-orb" cells={56} rad={17} mode={mode} floor={false} enter follow /></div>
          <div className="hold">
            <button type="button" className={held ? 'capsule on' : 'capsule'} onPointerDown={press} onPointerUp={letGo} onPointerLeave={letGo} onPointerCancel={letGo}
              onKeyDown={(e) => { if (isTalkKey(e.key)) { e.preventDefault(); if (!e.repeat) press(); } }} onKeyUp={(e) => { if (isTalkKey(e.key)) letGo(); }}
              onBlur={letGo} onContextMenu={(e) => e.preventDefault()}>
              <span className="wave" aria-hidden="true"><i /><i /><i /><i /><i /></span>Hold to talk
            </button>
            <p role="status">{says}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
