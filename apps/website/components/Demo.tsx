'use client';
// A small desktop with Jarvis at work. Pick a request and it plays once; the buttons and the slider in it work.
import { type CSSProperties, useEffect, useMemo, useRef, useState } from 'react';
import { bubbleSort } from '../lib/sort.ts';
import { WEEK } from '../lib/week.ts';
import { Orb } from './Orb.tsx';

const SCENES = [
  { id: 'error', say: 'Why doesn’t this add up?', does: 'Looks and explains', beats: [900, 1500, 1100] },
  { id: 'reply', say: 'Reply to Sam that Friday works', does: 'Works in your apps', beats: [900, 1700, 2100] },
  { id: 'sort', say: 'Show me how bubble sort works', does: 'Draws the answer', beats: [900, 1800, 900] },
  { id: 'show', say: 'Where do I change my wallpaper?', does: 'Points, and you click', beats: [900, 1700, 1300] },
  { id: 'weather', say: 'What’s the weather this weekend?', does: 'Answers with a card', beats: [900, 1500, 900] },
  { id: 'agent', say: 'Compare three standing desks', does: 'Works in the background', beats: [900, 1600, 4200] },
] as const;
type Scene = (typeof SCENES)[number]['id'];
const LAST = 3; // beats: 0 at rest, 1 listening, 2 on its way, 3 done
const REPLY = 'Hi Sam, Friday at 10 works for me. See you there.';
const SORT = bubbleSort([5, 3, 8, 1, 6, 2]);

function Sheet({ beat }: { beat: number }) {
  return (
    <div className="win sheet">
      <p className="win-bar"><i /><i /><i />Trip budget</p>
      <table>
        <thead><tr><th scope="col">Item</th><th scope="col">Planned</th><th scope="col">Spent</th></tr></thead>
        <tbody>
          <tr><td>Trains</td><td>180</td><td>164</td></tr>
          <tr><td>Hotel</td><td>420</td><td>435</td></tr>
          <tr><td>Food</td><td>150</td><td className="culprit">94 eur{beat >= 2 && <svg className="ring" viewBox="0 0 120 50" preserveAspectRatio="none" aria-hidden="true"><path d="M20 9C48 0 104 2 112 21c7 18-32 27-62 25C22 44 3 36 7 22 10 11 34 5 62 6" /></svg>}</td></tr>
          <tr className="sum"><td>Total</td><td>750</td><td className="bad">#VALUE!</td></tr>
        </tbody>
      </table>
    </div>
  );
}

function Mail({ beat, answer, onAnswer }: { beat: number; answer: 'yes' | 'no' | null; onAnswer: (a: 'yes' | 'no') => void }) {
  const typed = beat >= 3 ? REPLY.length : 0;
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (beat < 2) { setShown(0); return; }
    if (typed) { setShown(REPLY.length); return; }
    const timer = setInterval(() => setShown((n) => Math.min(REPLY.length, n + 1)), 34);
    return () => clearInterval(timer);
  }, [beat, typed]);
  return (
    <>
      <div className="win mail">
        <p className="win-bar"><i /><i /><i />Mail</p>
        <div className="letter">
          <p className="from"><b>Sam</b> Site visit</p>
          <p>Hello! Could we move the site visit to Friday at 10? Thursday got away from me.</p>
          <div className={beat >= 2 && !answer ? 'answer live' : 'answer'}><span className="to">To Sam</span><p>{REPLY.slice(0, shown)}{beat === 2 && <span className="caret" />}</p></div>
        </div>
      </div>
      {beat >= 3 && (
        <div className="card ask" role="group" aria-label="Jarvis asks">
          {answer
            ? <p role="status">{answer === 'yes' ? 'Sent, sir.' : 'Not sent. The draft is still there.'}</p>
            : <><p>Send this reply to Sam?</p><div><button type="button" className="yes" onClick={() => onAnswer('yes')}>Send</button><button type="button" onClick={() => onAnswer('no')}>Don’t send</button></div></>}
        </div>
      )}
    </>
  );
}

function Sorting({ beat, calm }: { beat: number; calm: boolean }) {
  const [at, setAt] = useState(0), [mine, setMine] = useState(false);
  useEffect(() => {
    if (beat < 3 || mine || calm || at >= SORT.length - 1) return;
    const timer = setTimeout(() => setAt((n) => n + 1), 520);
    return () => clearTimeout(timer);
  }, [beat, mine, calm, at]);
  if (beat < 2) return null;
  const step = SORT[at];
  return (
    <div className="card sorting">
      <h3>Bubble sort</h3>
      <div className="bars" aria-hidden="true">
        {step.bars.map((v, i) => (
          <span key={v} className={step.look?.includes(i) ? 'look' : i >= step.bars.length - step.done ? 'set' : ''} style={{ height: `${v * 12}%`, left: `${(i / step.bars.length) * 100}%` }}><b>{v}</b></span>
        ))}
      </div>
      <p>{step.say}</p>
      <input type="range" min={0} max={SORT.length - 1} value={at} aria-label="Step" aria-valuetext={`Step ${at + 1} of ${SORT.length}. ${step.say}`}
        style={{ '--at': `${(at / (SORT.length - 1)) * 100}%` } as CSSProperties} onChange={(e) => { setMine(true); setAt(Number(e.target.value)); }} />
    </div>
  );
}

function Settings({ beat }: { beat: number }) {
  return (
    <div className="win prefs">
      <p className="win-bar"><i /><i /><i />Settings</p>
      <div className="prefs-in">
        <ul><li>Wi-Fi</li><li>Sound</li><li>Displays</li><li className="culprit">Wallpaper{beat >= 2 && <svg className="ring" viewBox="0 0 120 50" preserveAspectRatio="none" aria-hidden="true"><path d="M20 9C48 0 104 2 112 21c7 18-32 27-62 25C22 44 3 36 7 22 10 11 34 5 62 6" /></svg>}</li><li>Battery</li><li>Keyboard</li></ul>
        <div><b>Displays</b><span /><span /><span /></div>
      </div>
    </div>
  );
}

function Forecast() {
  return (
    <div className="card weather forecast">
      <p className="place">Lisbon <b>17°</b></p>
      <ul>{WEEK.map(([d, low, high]) => <li key={d}><span>{d}</span><i style={{ marginLeft: `${(low - 8) * 8}%`, width: `${(high - low) * 8}%` }} /><b>{high}°</b></li>)}</ul>
    </div>
  );
}

const STEPS = ['Finding three desks', 'Reading the reviews', 'Writing the comparison'];
function Agent({ beat }: { beat: number }) {
  const [at, setAt] = useState(0);
  useEffect(() => {
    if (beat < 2) return;
    if (beat >= LAST) { setAt(STEPS.length); return; }
    const timer = setInterval(() => setAt((n) => Math.min(STEPS.length, n + 1)), 1300);
    return () => clearInterval(timer);
  }, [beat]);
  return (
    <>
      <div className="win mail notes">
        <p className="win-bar"><i /><i /><i />Notes</p>
        <div className="letter"><p><b>Dinner on Saturday</b></p><p>Tomatoes, basil, a good bread</p><p>Ask Sam about the wine<span className="caret" /></p></div>
      </div>
      {beat >= 2 && (
        <div className="card steps"><p><b>Standing desks</b></p>
          <ol>{STEPS.map((s, i) => <li key={s} className={i < at ? 'done' : i === at ? 'now' : ''}>{s}</li>)}</ol>
        </div>
      )}
    </>
  );
}

export function Demo() {
  const [scene, setScene] = useState<Scene>('error');
  const [beat, setBeat] = useState(0), [run, setRun] = useState(0);
  const [answer, setAnswer] = useState<'yes' | 'no' | null>(null);
  const [seen, setSeen] = useState(false), [calm, setCalm] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const now = useMemo(() => SCENES.find((s) => s.id === scene)!, [scene]);

  useEffect(() => {
    setCalm(matchMedia('(prefers-reduced-motion: reduce)').matches);
    const o = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); o.disconnect(); } }, { threshold: 0.45 });
    if (box.current) o.observe(box.current);
    return () => o.disconnect();
  }, []);
  useEffect(() => {
    if (calm) { setBeat(LAST); return; }
    if (!seen || beat >= LAST) return;
    const timer = setTimeout(() => setBeat((b) => b + 1), now.beats[beat]);
    return () => clearTimeout(timer);
  }, [seen, calm, beat, now, run]);

  const play = (id: Scene) => { setScene(id); setAnswer(null); setBeat(calm ? LAST : 0); setSeen(true); setRun((n) => n + 1); };
  const words = calm || beat >= 2 ? now.say : beat === 1 ? now.say : '';
  return (
    <div className="demo">
      <div className="asks" role="group" aria-label="Pick a request">
        {SCENES.map((s) => (
          <button key={s.id} type="button" aria-pressed={scene === s.id} onClick={() => play(s.id)}><span>“{s.say}”</span><small>{s.does}</small></button>
        ))}
      </div>
      <div className="desk" ref={box} data-scene={scene} data-beat={beat}>
        <div key={`${scene}-${run}`} className="stage">
          {scene === 'error' && <Sheet beat={beat} />}
          {scene === 'reply' && <Mail beat={beat} answer={answer} onAnswer={setAnswer} />}
          {scene === 'sort' && <Sorting beat={beat} calm={calm} />}
          {scene === 'show' && <Settings beat={beat} />}
          {scene === 'weather' && beat >= 2 && <Forecast />}
          {scene === 'agent' && <Agent beat={beat} />}
          {scene === 'show' && beat >= 3 && <p className="card says" role="status">Wallpaper is the fourth one down, sir. Click it and pick a picture.</p>}
          {scene === 'weather' && beat >= 3 && <p className="card says" role="status">Dry both days, and Sunday is the warmer one. No umbrella, sir.</p>}
          {scene === 'agent' && beat >= 3 && <p className="card says" role="status">The comparison is ready, sir. You didn’t have to stop writing.</p>}
          {scene === 'error' && beat >= 3 && <p className="card says" role="status">The total can’t add “94 eur”, because that’s text. Type 94 and it works.</p>}
        </div>
        <div className="buddy"><Orb cells={36} rad={14} mode={beat === 1 ? 'listen' : beat === 2 ? 'think' : beat === 3 && now.id !== 'sort' ? 'talk' : 'rest'} /></div>
        <p className={beat === 1 ? 'heard on' : 'heard'}><span className="wave" aria-hidden="true"><i /><i /><i /><i /><i /></span>{words || 'Hold the talk keys and speak'}</p>
      </div>
    </div>
  );
}
