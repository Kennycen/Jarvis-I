'use client';
// The Jarvis orb: a globe of light points with a lit heart, drawn as LED cells. A small version of the app's own
// (apps/desktop/ui/overlay/jarvis.js). Press and hold it and it ripples, as when Jarvis hears you.
import { useEffect, useRef } from 'react';

const CELLS = 76;
const RADIUS = 27;
const COLOURS = ['', '#0f3a5a', '#1f78a8', '#4fc4f0', '#a8e8ff', '#ffffff'];
const POINTS = Array.from({ length: 620 }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / 620, r = Math.sqrt(1 - y * y), a = i * 2.39996;
  return [Math.cos(a) * r, y, Math.sin(a) * r] as const;
});

function draw(ctx: CanvasRenderingContext2D, size: number, t: number, voice: number) {
  const cell = size / CELLS, middle = CELLS / 2, levels = new Uint8Array(CELLS * CELLS);
  const put = (x: number, y: number, level: number) => {
    const cx = Math.round(x), cy = Math.round(y);
    if (cx < 0 || cy < 0 || cx >= CELLS || cy >= CELLS) return;
    const at = cy * CELLS + cx;
    if (level > levels[at]) levels[at] = level;
  };
  const yaw = t * 0.32, cosY = Math.cos(yaw), sinY = Math.sin(yaw), cosP = Math.cos(-0.42), sinP = Math.sin(-0.42);
  for (const [px, py, pz] of POINTS) {
    const band = Math.sin(py * 7 - t * (3 + voice * 6)) * 0.5 + Math.sin(Math.atan2(pz, px) * 5 + t * 4) * 0.5;
    const r = RADIUS * (1 + 0.015 * Math.sin(t * 1.4)) * (1 + (0.12 + voice * 0.8) * 0.16 * band);
    const x = px * cosY + pz * sinY, z0 = -px * sinY + pz * cosY;
    const y = py * cosP - z0 * sinP, z = py * sinP + z0 * cosP;
    if (z < -0.15) { put(middle + x * r, middle + y * r, 1); continue; }
    const light = Math.max(0, -x * 0.45 - y * 0.6 + z * 0.66);
    put(middle + x * r, middle + y * r, Math.max(1, Math.min(4, Math.round(1 + light * 1.6 + Math.max(0, band) * voice * 1.4 + (z > 0.7 ? 0.4 : 0)))));
  }
  const heart = Math.round(RADIUS * (0.18 + voice * 0.08));
  for (let y = -heart - 1; y <= heart + 1; y++) for (let x = -heart - 1; x <= heart + 1; x++) {
    const d = Math.hypot(x, y) / (heart + 0.5);
    if (d < 1.3) put(middle + x, middle + y, d < 0.55 ? 5 : d < 1 ? 4 : 2);
  }
  ctx.clearRect(0, 0, size, size);
  for (let i = 0; i < levels.length; i++) if (levels[i]) {
    ctx.fillStyle = COLOURS[levels[i]];
    ctx.fillRect((i % CELLS) * cell, Math.floor(i / CELLS) * cell, cell * 0.8, cell * 0.8);
  }
}

export function Orb() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current, ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    let size = 0, frame = 0, held = false, voice = 0, seen = true, last = 0, t = 1.2;
    const fit = () => {
      size = Math.round(canvas.clientWidth * Math.min(devicePixelRatio, 2));
      canvas.width = canvas.height = size;
      draw(ctx, size, t, voice);
    };
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000 || 0);
      last = now; t += dt;
      voice += ((held ? 0.55 + 0.45 * Math.abs(Math.sin(t * 4.1)) : 0) - voice) * Math.min(1, dt * 8);
      draw(ctx, size, t, voice);
      frame = requestAnimationFrame(step);
    };
    const run = () => {
      cancelAnimationFrame(frame);
      if (seen && !calm.matches) { last = performance.now(); frame = requestAnimationFrame(step); } else draw(ctx, size, t, 0);
    };
    const press = () => { held = true; }, release = () => { held = false; };
    const resize = new ResizeObserver(fit), inView = new IntersectionObserver(([e]) => { seen = e.isIntersecting; run(); });
    fit(); resize.observe(canvas); inView.observe(canvas);
    calm.addEventListener('change', run);
    canvas.addEventListener('pointerdown', press);
    addEventListener('pointerup', release); addEventListener('pointercancel', release);
    return () => {
      cancelAnimationFrame(frame); resize.disconnect(); inView.disconnect();
      calm.removeEventListener('change', run);
      canvas.removeEventListener('pointerdown', press);
      removeEventListener('pointerup', release); removeEventListener('pointercancel', release);
    };
  }, []);
  return <canvas ref={ref} className="orb" aria-hidden="true" />;
}
