'use client';
// The first screen: what Jarvis is, the install buttons, and the orb to hold.
import { useState } from 'react';
import type { Release } from '../lib/release.ts';
import { InstallButtons } from './InstallButtons.tsx';
import { Orb } from './Orb.tsx';

const REPLIES = [
  'I can’t hear you from a website, sir. Install me and I will.',
  'Still a website, sir. But I admire the effort.',
  'On your own computer, this is where I’d get to work.',
];

export function Hero({ release }: { release: Release }) {
  const [held, setHeld] = useState(false);
  const [count, setCount] = useState(0);
  const press = () => setHeld(true);
  const release_ = () => { if (held) { setHeld(false); setCount((n) => n + 1); } };
  const isTalkKey = (key: string) => key === ' ' || key === 'Enter';
  return (
    <section className="hero">
      <Orb className="hero-orb" cells={124} points={1900} talking={held} enter />
      <div className="wrap hero-in">
        <h1><span>A voice assistant</span> <span>that works your</span> <span>computer</span></h1>
        <p className="lead">Say what you want. Jarvis looks at your screen, answers out loud, and clicks and types in your own apps. Free and open source.</p>
        <InstallButtons release={release} />
      </div>
      <div className="hold">
        <p role="status">{held ? 'Listening…' : count ? REPLIES[(count - 1) % REPLIES.length] : ''}</p>
        <button type="button" className={held ? 'capsule on' : 'capsule'} onPointerDown={press} onPointerUp={release_} onPointerLeave={release_} onPointerCancel={release_}
          onKeyDown={(e) => { if (isTalkKey(e.key)) { e.preventDefault(); if (!e.repeat) press(); } }} onKeyUp={(e) => { if (isTalkKey(e.key)) release_(); }}
          onBlur={release_} onContextMenu={(e) => e.preventDefault()}>
          <span className="wave" aria-hidden="true"><i /><i /><i /><i /><i /></span>Hold to talk
        </button>
      </div>
    </section>
  );
}
