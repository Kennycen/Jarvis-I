'use client';
// One day, in the order it happens: what someone says, and what Jarvis answers. The sky behind it goes from morning to
// night, and the sun travels down with you as you scroll.
import { motion, useScroll, useTransform } from 'motion/react';
import { useRef } from 'react';

const DAY = [
  { time: '08:00', you: 'Morning, Jarvis.', jarvis: 'Good morning, sir. Two things are due today. One of them is the report you’ve been avoiding.', what: 'Morning briefing' },
  { time: '10:20', you: 'Reply to Sam that Friday works.', jarvis: 'Written. Shall I send it?', what: 'Your own apps' },
  { time: '12:45', you: 'What am I holding?', jarvis: 'A coffee mug, sir. It appears to be empty.', what: 'Camera' },
  { time: '15:10', you: 'Show me how a heat pump works.', jarvis: 'With pleasure. Drag the slider to follow the heat.', what: 'Visuals' },
  { time: '18:30', you: 'Compare three standing desks while I cook.', jarvis: 'An agent is on it. I’ll tell you when it’s done.', what: 'Background agents' },
  { time: '22:15', you: 'Pause the music.', jarvis: 'Paused. Good night, sir.', what: 'Your phone' },
];

export function Day() {
  const list = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: list, offset: ['start 55%', 'end 55%'] });
  const top = useTransform(scrollYProgress, (v) => `${v * 100}%`);
  const sun = useTransform(scrollYProgress, [0, 0.45, 0.75, 1], ['#fff3cf', '#ffd45e', '#ff7d3b', '#dff2fc']);
  const glow = useTransform(sun, (c) => `0 0 0 10px color-mix(in srgb, ${c} 22%, transparent), 0 0 70px 14px ${c}`);
  return (
    <div className="day-in" ref={list}>
      <div className="day-line" aria-hidden="true"><motion.i style={{ scaleY: scrollYProgress }} /><motion.b style={{ top, backgroundColor: sun, boxShadow: glow }} /></div>
      <ol className="day">
        {DAY.map((d) => (
          <li key={d.time}><time dateTime={d.time}>{d.time}</time><div><p className="you">“{d.you}”</p><p className="reply">{d.jarvis}</p><p className="what">{d.what}</p></div></li>
        ))}
      </ol>
    </div>
  );
}
