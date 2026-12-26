'use client';
// The orb on a canvas. It rests when it's out of sight, and stands still for people who ask for less motion.
import { useEffect, useRef } from 'react';
import { drawOrb, orbLevel, orbSpin, type OrbMode } from '../lib/orb.js';

type Props = {
  className?: string;
  /** LED cells across the canvas, and the globe's radius in cells. The app's own orb has a radius of about 15. */
  cells?: number; rad?: number;
  mode?: OrbMode;
  /** Opens with sparks, as it does on the desktop. */
  enter?: boolean;
  /** Turns toward the pointer. */
  follow?: boolean;
  /** The light on the floor under it. */
  floor?: boolean;
};

const OPENING = 1.1; // seconds

export function Orb({ className = '', cells = 38, rad = 14, mode = 'rest', enter = false, follow = false, floor = true }: Props) {
  const ref = useRef<HTMLCanvasElement>(null), now = useRef(mode);
  useEffect(() => { now.current = mode; }, [mode]);
  useEffect(() => {
    const canvas = ref.current, ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    let size = 0, frame = 0, seen = false, last = 0, t = 1.2, spin = 0.4, level = 0.12, form = enter && !calm.matches ? 0 : 1, blink = 3;
    const look = [0, 0], aim = [0, 0];
    const paint = () => {
      if (!size) return;
      drawOrb(ctx, { size, cells, rad, t, spin, mode: now.current, level, form, look, open: blink < 0.13 && now.current === 'rest' ? 0 : 1, floor });
    };
    const fit = () => {
      // A whole number of pixels for each cell keeps the squares sharp.
      const cell = Math.max(2, Math.round((canvas.clientWidth * Math.min(devicePixelRatio, 2)) / cells));
      size = cell * cells;
      canvas.width = canvas.height = size;
      paint();
    };
    const step = (time: number) => {
      frame = requestAnimationFrame(step);
      if (time - last < 30) return; // about 30 pictures a second is plenty for LEDs
      const dt = Math.min(0.06, (time - last) / 1000);
      last = time; t += dt; form = Math.min(1, form + dt / OPENING);
      spin += orbSpin(now.current) * dt;
      level += (orbLevel(now.current, t) - level) * Math.min(1, dt * 14);
      blink -= dt; if (blink < 0) blink = 2.6 + Math.random() * 3.4;
      for (const i of [0, 1]) look[i] += (aim[i] - look[i]) * Math.min(1, dt * 5);
      paint();
    };
    const run = () => {
      cancelAnimationFrame(frame);
      if (seen && !calm.matches) { last = performance.now(); frame = requestAnimationFrame(step); } else if (calm.matches) { form = 1; level = 0.12; paint(); }
    };
    const point = (e: PointerEvent) => {
      const box = canvas.getBoundingClientRect(), far = Math.max(320, box.width);
      aim[0] = Math.max(-1, Math.min(1, (e.clientX - box.left - box.width / 2) / far));
      aim[1] = Math.max(-1, Math.min(1, (e.clientY - box.top - box.height / 2) / far));
    };
    const resize = new ResizeObserver(fit), inView = new IntersectionObserver(([e]) => { seen = e.isIntersecting; run(); });
    fit(); resize.observe(canvas); inView.observe(canvas);
    calm.addEventListener('change', run);
    if (follow) addEventListener('pointermove', point, { passive: true });
    return () => { cancelAnimationFrame(frame); resize.disconnect(); inView.disconnect(); calm.removeEventListener('change', run); removeEventListener('pointermove', point); };
  }, [cells, rad, enter, follow, floor]);
  return <canvas ref={ref} className={`orb ${className}`} aria-hidden="true" />;
}
