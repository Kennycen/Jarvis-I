'use client';
// Everything Jarvis can do, one group at a time. The words are in lib/features.ts.
import { motion } from 'motion/react';
import { useRef, useState } from 'react';
import { FEATURES } from '../lib/features.ts';

export function FeatureList() {
  const [open, setOpen] = useState(FEATURES[0].id);
  const tabs = useRef<Record<string, HTMLButtonElement | null>>({});
  const move = (key: string) => {
    const at = FEATURES.findIndex((g) => g.id === open), last = FEATURES.length - 1;
    const next = key === 'ArrowRight' ? (at === last ? 0 : at + 1) : key === 'ArrowLeft' ? (at === 0 ? last : at - 1) : key === 'Home' ? 0 : key === 'End' ? last : -1;
    if (next < 0) return false;
    setOpen(FEATURES[next].id); tabs.current[FEATURES[next].id]?.focus();
    return true;
  };
  return (
    <div className="all">
      <div className="all-tabs" role="tablist" aria-label="Kinds of features">
        {FEATURES.map((g) => (
          <button key={g.id} type="button" role="tab" id={`all-${g.id}`} aria-selected={open === g.id} aria-controls={`list-${g.id}`} tabIndex={open === g.id ? 0 : -1}
            ref={(el) => { tabs.current[g.id] = el; }} onClick={() => setOpen(g.id)} onKeyDown={(e) => { if (move(e.key)) e.preventDefault(); }}>{open === g.id && <motion.i className="tab-mark" layoutId="feature-tab" transition={{ type: 'spring', stiffness: 420, damping: 36 }} />}<span>{g.label}</span></button>
        ))}
      </div>
      {FEATURES.map((g) => (
        <div key={g.id} role="tabpanel" id={`list-${g.id}`} aria-labelledby={`all-${g.id}`} hidden={open !== g.id}>
          <ul>
            {g.items.map((f) => (
              <li key={f.id}>
                <h3>{f.name}{f.mac && <small>Mac only</small>}</h3>
                <p>{f.text}</p>
                {f.say && <p className="try">“{f.say}”</p>}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
