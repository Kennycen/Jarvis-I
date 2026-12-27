'use client';
// A small example that plays once when it comes into view: its lines arrive one after another, as they do in the app.
// It is decoration for screen readers: the words next to it say the same.
import { motion } from 'motion/react';
import type { CSSProperties, ReactNode } from 'react';

const line = { off: { opacity: 0, y: 12 }, on: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 300, damping: 28 } } } as const;
const grow = { off: { scaleX: 0 }, on: { scaleX: 1, transition: { duration: 0.7, ease: [0.2, 0.8, 0.2, 1] } } } as const;

/** `every`: seconds between one line and the next. */
export function Play({ className, every, children }: { className: string; every: number; children: ReactNode }) {
  return <motion.div className={className} aria-hidden="true" initial="off" whileInView="on" viewport={{ once: true, amount: 0.55 }} transition={{ staggerChildren: every, delayChildren: 0.15 }}>{children}</motion.div>;
}
export function Step({ as, className, children }: { as: 'p' | 'li'; className?: string; children: ReactNode }) {
  const Tag = as === 'p' ? motion.p : motion.li;
  return <Tag className={className} variants={line}>{children}</Tag>;
}
export const Bar = ({ style }: { style: CSSProperties }) => <motion.i variants={grow} style={{ ...style, transformOrigin: '0 50%' }} />;
