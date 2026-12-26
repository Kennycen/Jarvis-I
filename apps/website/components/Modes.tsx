'use client';
// The four modes, shown on one button in one small window.
import { useState } from 'react';
import { Orb } from './Orb.tsx';

const MODES = [
  { id: 'guide', name: 'Guide', text: 'Explains, points and draws. You do the clicking.' },
  { id: 'dry', name: 'Dry run', text: 'Marks where it would click, and does nothing.' },
  { id: 'background', name: 'Background', text: 'Works inside the app while your pointer stays where it is. Jarvis starts in this mode.' },
  { id: 'drive', name: 'Drive', text: 'Uses your real pointer. Move the mouse and it pauses.' },
] as const;

export function Modes() {
  const [mode, setMode] = useState<(typeof MODES)[number]['id']>('background');
  return (
    <>
      <div className="mode-scene" data-mode={mode} aria-hidden="true">
        <div className="win"><p className="win-bar"><i /><i /><i />Holiday film</p><div className="film"><span /><span /><span /></div><span className="export">{mode === 'background' || mode === 'drive' ? 'Exporting…' : 'Export'}</span></div>
        <svg className="arrow" viewBox="0 0 120 90"><path d="M8 14C44 6 84 18 98 66M98 66 80 54M98 66l12-20" /></svg>
        <span className="target" />
        <svg className="pointer" viewBox="0 0 20 24"><path d="M2 1.5v18l4.8-4.4 3.2 7.2 3.4-1.5-3.2-7H17z" /></svg>
        <div className="buddy"><Orb cells={36} rad={14} mode={mode === 'guide' ? 'talk' : 'rest'} /></div>
      </div>
      <fieldset className="mode-pick">
        <legend className="sr">Mode</legend>
        {MODES.map((m) => <label key={m.id}><input type="radio" name="mode" value={m.id} checked={mode === m.id} onChange={() => setMode(m.id)} /><span>{m.name}</span></label>)}
      </fieldset>
      <p className="mode-text" aria-live="polite">{MODES.find((m) => m.id === mode)!.text}</p>
    </>
  );
}
