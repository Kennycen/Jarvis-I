'use client';
// The first screen and the scene after it: one request, from your voice to a click. The scene stays in place while you
// scroll, and the scrolling plays it, forward and backward. Its timing is in lib/ride.ts.
//
// wide: the first screen is part of it, and its orb flies into the desktop. narrow: the scene comes after the first
// screen, with an orb of its own. still: for less motion, low windows and no script, everything stands finished.
import { motion, type MotionValue, useMotionValue, useMotionValueEvent, useReducedMotion, useScroll, useSpring, useTransform } from 'motion/react';
import { type FocusEvent, type RefObject, useEffect, useRef, useState } from 'react';
import type { Release } from '../lib/release.ts';
import { ASKED, BEAT, CHAPTERS, LEAVES, REPLY, SAID, beatAt, chapterAt, orbModeAt, part, rideFrom, typedAt } from '../lib/ride.ts';
import { Hero } from './Hero.tsx';
import { Orb } from './Orb.tsx';

type Mode = 'wide' | 'narrow' | 'still';
// The same three conditions as in globals.css, under "the scene".
const WIDE = '(min-width: 1000px) and (min-height: 640px) and (prefers-reduced-motion: no-preference) and (scripting: enabled)';
// Phones go by the height of the device: the height of the window changes while the browser's bars come and go, and the
// page would jump by several screens if that changed the layout.
const NARROW = '(max-width: 999.98px) and (hover: hover) and (min-height: 640px) and (prefers-reduced-motion: no-preference) and (scripting: enabled), '
  + '(max-width: 999.98px) and (hover: none) and (orientation: portrait) and (min-device-height: 780px) and (prefers-reduced-motion: no-preference) and (scripting: enabled)';

function useMode(): Mode {
  const [mode, setMode] = useState<Mode>('still');
  useEffect(() => {
    const wide = matchMedia(WIDE), narrow = matchMedia(NARROW);
    const read = () => setMode(wide.matches ? 'wide' : narrow.matches ? 'narrow' : 'still');
    read(); wide.addEventListener('change', read); narrow.addEventListener('change', read);
    return () => { wide.removeEventListener('change', read); narrow.removeEventListener('change', read); };
  }, []);
  return mode;
}

const PLAN = [['Click “Reply”', 'Goes ahead'], ['Type “Hi Sam, Friday at 10…”', 'Goes ahead'], ['Click “Send”', 'Asks you']] as const;
const SPRING = { type: 'spring', stiffness: 320, damping: 30 } as const;
const smooth = (t: number) => t * t * (3 - 2 * t);

/** Where the middle of an element is, before any movement, measured from the element that stays in place. */
function middle(el: HTMLElement, root: HTMLElement) {
  let x = el.offsetWidth / 2, y = el.offsetHeight / 2;
  for (let at: HTMLElement | null = el; at && at !== root; at = at.offsetParent as HTMLElement | null) { x += at.offsetLeft; y += at.offsetTop; }
  return { x, y, width: el.offsetWidth };
}

/** The orb's way: from where it starts, to its place on the desktop, to the button it presses. */
function useFlight(s: MotionValue<number>, on: boolean, home: RefObject<HTMLElement | null>, slot: RefObject<HTMLElement | null>, press: RefObject<HTMLElement | null>, layout: Mode) {
  const way = useMotionValue([{ x: 0, y: 0, scale: 1 }, { x: 0, y: 0, scale: 1 }]);
  useEffect(() => {
    if (!on) { way.set([{ x: 0, y: 0, scale: 1 }, { x: 0, y: 0, scale: 1 }]); return; }
    const measure = () => {
      const h = home.current, a = slot.current, b = press.current;
      const from = h?.closest<HTMLElement>('.hero, .story-in'), to = a?.closest<HTMLElement>('.story-in');
      if (!h || !a || !b || !from || !to || !h.offsetWidth) return;
      const start = middle(h, from);
      way.set([a, b].map((el) => { const m = middle(el, to); return { x: m.x - start.x, y: m.y - start.y, scale: m.width / start.width }; }));
    };
    measure();
    const watch = new ResizeObserver(measure);
    for (const el of [home.current, slot.current?.parentElement]) if (el) watch.observe(el);
    return () => watch.disconnect();
  }, [on, home, slot, press, way, layout]);
  const along = (key: 'x' | 'y' | 'scale', rest: number) => () => {
    const [a, b] = way.get(), v = s.get(), one = smooth(part(v, 0.17, 0.27)), two = smooth(part(v, 0.68, 0.735));
    return rest + (a[key] - rest) * one + (b[key] - a[key]) * two;
  };
  const x = useTransform(along('x', 0)), y = useTransform(along('y', 0)), scale = useTransform(along('scale', 1));
  return { x, y, scale };
}

function Word({ s, at, children }: { s: MotionValue<number>; at: number; children: string }) {
  const opacity = useTransform(() => 0.22 + 0.78 * part(s.get(), at, at + 0.018));
  return <motion.span style={{ opacity }}>{children} </motion.span>;
}

export function Ride({ release }: { release: Release }) {
  const mode = useMode(), calm = useReducedMotion();
  const ride = useRef<HTMLDivElement>(null), story = useRef<HTMLDivElement>(null);
  const home = useRef<HTMLDivElement>(null), ownHome = useRef<HTMLDivElement>(null), slot = useRef<HTMLSpanElement>(null), press = useRef<HTMLSpanElement>(null);
  const live = mode !== 'still', wide = mode === 'wide';

  const whole = useScroll({ target: ride, offset: ['start start', 'end end'] }).scrollYProgress;
  const own = useScroll({ target: story, offset: ['start start', 'end end'] }).scrollYProgress;
  // 0 wide, 1 narrow, 2 still: as a motion value, so what follows is worked out again when the window changes.
  const which = useMotionValue(2);
  // On a phone the cards share one place: the plan makes way for the question.
  const phone = useMotionValue(0);
  useEffect(() => {
    const small = matchMedia('(max-width: 600px)'), look = () => phone.set(small.matches ? 1 : 0);
    look(); small.addEventListener('change', look);
    return () => small.removeEventListener('change', look);
  }, [phone]);
  useEffect(() => { which.set(wide ? 0 : live ? 1 : 2); }, [which, wide, live]);
  const raw = useTransform(() => (which.get() === 0 ? whole.get() : which.get() === 1 ? own.get() : 0));
  const eased = useSpring(raw, { stiffness: 220, damping: 40, mass: 0.6, restDelta: 0.0004 });
  const s = useTransform(() => (which.get() === 0 ? rideFrom(eased.get()) : which.get() === 1 ? eased.get() : ASKED));
  const leaves = useTransform(() => (which.get() === 0 ? part(eased.get(), 0, LEAVES) : 0));

  const [now, setNow] = useState({ beat: beatAt(ASKED), chapter: 3, orb: orbModeAt(ASKED), started: false });
  const read = () => {
    const v = s.get(), next = { beat: beatAt(v), chapter: chapterAt(v), orb: orbModeAt(v), started: which.get() === 0 && leaves.get() > 0.35 };
    setNow((was) => (was.beat === next.beat && was.chapter === next.chapter && was.orb === next.orb && was.started === next.started ? was : next));
  };
  useMotionValueEvent(s, 'change', read);
  useMotionValueEvent(leaves, 'change', read);

  // The first screen makes way, and its orb becomes the one on the desktop.
  const wordsOpacity = useTransform(() => 1 - leaves.get()), wordsX = useTransform(() => leaves.get() * -70);
  const holdOpacity = useTransform(() => 1 - part(leaves.get(), 0.2, 0.8));
  const ringsOpacity = useTransform(() => (which.get() === 0 ? 1 - part(s.get(), 0.2, 0.26) : 1));
  const flight = useFlight(s, wide, home, slot, press, mode), ownFlight = useFlight(s, mode === 'narrow', ownHome, slot, press, mode);

  // The light behind it: night with a sunrise below, blue sky, the red of the check, and day.
  const sky = useTransform(() => part(s.get(), 0.17, 0.27));
  // Red and day rise from below, like the sun does. Fading blue into red would give violet on the way.
  const ember = useTransform(() => `${112 * (1 - smooth(part(s.get(), 0.42, 0.52)))}%`), day = useTransform(() => `${112 * (1 - smooth(part(s.get(), 0.635, 0.725)))}%`);
  const sunrise = useTransform(() => 1 + part(s.get(), 0, 0.24) * 1.1);

  const deskOpacity = useTransform(() => part(s.get(), 0.17, 0.215)), deskY = useTransform(() => 90 * (1 - smooth(part(s.get(), 0.165, 0.26))));
  const deskTilt = useTransform(() => 16 * (1 - smooth(part(s.get(), 0.165, 0.26))));
  const spoken = useTransform(() => Math.min(which.get() === 0 ? part(leaves.get(), 0.75, 1) : 1, 1 - part(s.get(), 0.155, 0.19)));
  const beam = useTransform(() => `${part(s.get(), 0.255, 0.33) * 100}%`), beamOpacity = useTransform(() => Math.min(part(s.get(), 0.25, 0.262), 1 - part(s.get(), 0.325, 0.34)));
  const typed = useTransform(() => typedAt(s.get()));
  const checked = useTransform(() => smooth(Math.min(part(s.get(), 0.44, 0.49), 1 - part(s.get(), 0.655, 0.695))));
  const planOpacity = useTransform(() => Math.min(part(s.get(), 0.305, 0.33), phone.get() && which.get() === 1 ? 1 - part(s.get(), 0.66, 0.7) : 1));
  const shift = () => (which.get() === 0 ? { x: -204, y: 58, grow: 0.42 } : phone.get() ? { x: 0, y: -56, grow: 0.08 } : { x: -150, y: 84, grow: 0.4 });
  const planX = useTransform(() => checked.get() * shift().x), planY = useTransform(() => checked.get() * shift().y), planScale = useTransform(() => 1 + checked.get() * shift().grow);
  const mailDim = useTransform(() => 1 - checked.get() * 0.72);
  // The words step aside while the daylight passes behind them: they are white before it and dark after it.
  const telling = useTransform(() => {
    if (which.get() === 2) return 1;
    const v = s.get(), aside = v < 0.68 ? 1 - part(v, 0.638, 0.655) : part(v, 0.698, 0.715);
    return which.get() === 0 ? Math.min(aside, part(leaves.get(), 0.7, 1)) : aside;
  });

  // Nobody should land on buttons they can't see with the Tab key.
  const railShows = useTransform(() => (which.get() === 0 && leaves.get() < 0.7 ? 'hidden' : 'visible'));

  const goTo = (at: number) => {
    const el = wide ? ride.current : story.current;
    if (!el) return;
    const p = wide ? 0.06 + at * 0.94 : at;
    scrollTo({ top: el.getBoundingClientRect().top + scrollY + (p + 0.045) * (el.offsetHeight - innerHeight), behavior: calm ? 'auto' : 'smooth' });
  };
  // The first screen can still be reached with the keyboard while the scene covers it: then the page goes back up to it.
  // Focus that comes from nowhere is a visitor coming back to this tab: the page stays where it was.
  const backUp = (e: FocusEvent) => { if (e.relatedTarget && wide && leaves.get() > 0.5) scrollTo({ top: 0 }); };
  const { beat } = now;

  return (
    <div className="ride" ref={ride}>
      <Hero release={release} home={home} acts={now.started ? now.orb : null} words={{ opacity: wordsOpacity, x: wordsX }} hold={{ opacity: holdOpacity }}
        orb={flight} rings={{ opacity: ringsOpacity }} onFocusWords={backUp} />
      <span id="how" className="how-spot" />
      <section className="story" ref={story} aria-labelledby="how-title" data-chapter={live ? now.chapter : undefined}>
        <div className="story-in">
          <div className="washes" aria-hidden="true">
            <i className="glow" /><motion.i className="limb" style={{ scaleY: sunrise }} />
            <motion.i className="wash sky" style={{ opacity: sky }} /><motion.i className="wash ember" style={{ y: ember }} /><motion.i className="wash day-light" style={{ y: day }} />
          </div>
          <div className="wrap story-wrap">
            <motion.div className="telling" style={{ opacity: telling }}>
              <h2 id="how-title">From your voice to a click</h2>
              <ol className="chapters">
                {CHAPTERS.map((c, i) => <li key={c.name} className={now.chapter === i ? 'on' : now.chapter > i ? 'past' : ''}><h3>{c.title}</h3><p>{c.text}</p></li>)}
              </ol>
              <motion.div className="rail" style={{ visibility: railShows }}>
                <motion.i style={{ scaleX: s }} />
                {CHAPTERS.map((c, i) => <button key={c.name} type="button" aria-current={now.chapter === i ? 'step' : undefined} onClick={() => goTo(c.at)}>{c.name}</button>)}
              </motion.div>
            </motion.div>

            <div className="showing" aria-hidden="true">
              <motion.p className="spoken" style={{ opacity: live ? spoken : 0 }}>{SAID.map((w, i) => <Word key={w} s={s} at={0.035 + i * 0.017}>{w}</Word>)}</motion.p>
              <motion.div className="screen" style={live ? { opacity: deskOpacity, y: deskY, rotateX: deskTilt } : undefined}>
                <motion.div className="win post" style={{ opacity: mailDim }}>
                  <p className="win-bar"><i /><i /><i />Mail</p>
                  <div className="letter">
                    <p className="from"><b>Sam</b> Site visit</p>
                    <p className={beat >= BEAT.plan ? 'seen on' : 'seen'}>Hello! Could we move the site visit to Friday at 10? Thursday got away from me.</p>
                    <p className={beat >= BEAT.reply ? 'press on' : 'press'}>Reply</p>
                    <motion.div className="answer" initial={false} animate={{ opacity: beat >= BEAT.reply ? 1 : 0, y: beat >= BEAT.reply ? 0 : 14 }} transition={SPRING}>
                      <span className="to">To Sam</span><p><motion.span>{typed}</motion.span>{beat === BEAT.reply && <span className="caret" />}<span className="room">{REPLY}</span></p>
                    </motion.div>
                  </div>
                  <span className="press-slot" ref={press} />
                  <motion.i className="beam" style={{ top: beam, opacity: beamOpacity }} />
                </motion.div>

                <motion.div className="card plan-card" style={{ opacity: planOpacity, x: planX, y: planY, scale: planScale }}>
                  <p>{beat >= BEAT.verdict ? 'Safety check' : 'The plan'}</p>
                  <ol>
                    {PLAN.map(([what, verdict], i) => {
                      const shown = beat >= BEAT.plan + i, judged = beat >= BEAT.verdict + i, asks = i === 2;
                      return (
                        <motion.li key={what} className={judged ? (asks ? 'waits' : 'goes') : ''} initial={false} animate={{ opacity: shown ? 1 : 0, x: shown ? 0 : 26 }} transition={SPRING}>
                          <span>{what}</span>
                          <motion.b initial={false} animate={{ opacity: judged ? 1 : 0, scale: judged ? 1 : 1.5 }} transition={{ type: 'spring', stiffness: 520, damping: 26 }}>{verdict}</motion.b>
                        </motion.li>
                      );
                    })}
                  </ol>
                </motion.div>

                <motion.div className={beat >= BEAT.sent ? 'card question sent' : 'card question'} initial={false} animate={{ opacity: beat >= BEAT.ask ? 1 : 0, y: beat >= BEAT.ask ? 0 : 24, scale: beat >= BEAT.ask ? 1 : 0.94 }} transition={SPRING}>
                  <p>{beat >= BEAT.sent ? 'Sent, sir.' : 'Shall I send it, sir?'}</p>
                  <div><span className="yes">Send</span><span>Don’t send</span></div>
                </motion.div>

                <p className="heard"><span className="wave"><i /><i /><i /><i /><i /></span>{SAID.join(' ')}</p>
                <span className="slot" ref={slot} />
              </motion.div>
              <div className="own-home" ref={ownHome}><motion.div className="flyer" style={ownFlight}><Orb cells={44} rad={16} mode={now.orb} floor={false} /></motion.div></div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
