'use client';
// The orb on a canvas. It rests when it's out of sight, and stands still for people who ask for less motion.
import { useEffect, useRef } from 'react';
import { drawOrb } from '../lib/orb.js';

type Props = { className?: string; cells?: number; points?: number; talking?: boolean; enter?: boolean };

export function Orb({ className = '', cells = 60, points = 480, talking = false, enter = false }: Props) {
  const ref = useRef<HTMLCanvasElement>(null), talk = useRef(talking);
  useEffect(() => { talk.current = talking; }, [talking]);
  useEffect(() => {
    const canvas = ref.current, ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    let size = 0, frame = 0, voice = 0, seen = false, last = 0, t = 1.2, form = enter && !calm.matches ? 0 : 1;
    const paint = () => { if (size) drawOrb(ctx, { size, cells, points, t, voice, form }); };
    const fit = () => {
      // A whole number of pixels for each cell keeps the squares sharp.
      size = Math.max(1, Math.round((canvas.clientWidth * Math.min(devicePixelRatio, 2)) / cells)) * cells;
      canvas.width = canvas.height = size;
      paint();
    };
    const step = (now: number) => {
      frame = requestAnimationFrame(step);
      if (now - last < 30) return; // about 30 pictures a second is plenty for LEDs
      const dt = Math.min(0.06, (now - last) / 1000);
      last = now; t += dt; form = Math.min(1, form + dt / 1.3);
      voice += ((talk.current ? 0.55 + 0.45 * Math.abs(Math.sin(t * 4.1)) : 0) - voice) * Math.min(1, dt * 8);
      paint();
    };
    const run = () => {
      cancelAnimationFrame(frame);
      if (seen && !calm.matches) { last = performance.now(); frame = requestAnimationFrame(step); } else if (calm.matches) { form = 1; voice = 0; paint(); }
    };
    const resize = new ResizeObserver(fit), inView = new IntersectionObserver(([e]) => { seen = e.isIntersecting; run(); });
    fit(); resize.observe(canvas); inView.observe(canvas);
    calm.addEventListener('change', run);
    return () => { cancelAnimationFrame(frame); resize.disconnect(); inView.disconnect(); calm.removeEventListener('change', run); };
  }, [cells, points, enter]);
  return <canvas ref={ref} className={`orb ${className}`} aria-hidden="true" />;
}
