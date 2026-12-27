// The main features, each as a small working piece of Jarvis.
import { WEEK } from '../lib/week.ts';
import { Orb } from './Orb.tsx';
import { Bar, Play, Step } from './Play.tsx';

// A coffee mug in LED cells: r red, d dark red, h highlight, k coffee, s steam.
const MUG = ['...s...s......', '....s...s.....', '...s...s......', '..............', '.kkkkkkkkk....', '.rhrrrrrrrrrr.', '.rhrrrrrrr..r.', '.rhrrrrrrr..r.', '.rrrrrrrrr..r.', '.rrrrrrrrdrr..', '.rrrrrrrdd....', '..rrrrddd.....'];
const INK: Record<string, string> = { r: '#c3202a', d: '#8a0f1a', h: '#ff8a7d', k: '#3a1206', s: '#fff3d0' };

export function Tiles() {
  return (
    <div className="grid">
      <article className="tile wide call-tile"><h3>Holds a live call</h3><p>Turn on Live call and just talk, with no keys to hold. It can watch your screen while you do.</p>
        <Play className="call" every={0.75}>
          <p className="call-bar on"><span className="wave"><i /><i /><i /><i /><i /></span>Live call<b>04:12</b></p>
          <Step as="p" className="me">Is anything wrong with this budget?</Step><Step as="p">One cell, sir. “94 eur” is text, so the total can’t add it.</Step><Step as="p" className="me">Fix it, please.</Step><Step as="p">Done. The total is 693.</Step>
        </Play>
      </article>
      <article className="tile camera-tile warm"><h3>Looks at what you hold up</h3><p>It names the thing, reads its barcode and finds shops that sell it. The camera opens only when you ask. Mac only.</p>
        <div className="finder" aria-hidden="true">
          <svg viewBox="0 0 14 12" shapeRendering="crispEdges">{MUG.flatMap((row, y) => [...row].map((c, x) => INK[c] ? <rect key={`${x}-${y}`} x={x} y={y} width=".8" height=".8" fill={INK[c]} /> : null))}</svg>
          <span className="corner" /><span className="corner" /><span className="corner" /><span className="corner" />
          <p>A coffee mug, sir. It appears to be empty.</p>
        </div>
      </article>

      <article className="tile phone-tile arc"><h3>Works from your phone</h3><p>Scan a code on your own Wi-Fi, hold the orb and talk. Your computer does it.</p>
        <div className="phone" aria-hidden="true"><Orb cells={36} rad={14} mode="listen" /><p>Pause the music</p><div><span>Play</span><span>Mute</span><span>Lock</span></div></div>
      </article>
      <article className="tile wide day-tile pale"><div><h3>Does the everyday jobs</h3><p>Weather, web search, videos, flights, reminders and files work without extra accounts.</p><p>On a Mac, Jarvis also handles your calendar, messages and settings.</p></div>
        <Play className="card weather" every={0.09}><p className="place">Lisbon <b>17°</b></p>
          <ul>{WEEK.map(([d, low, high]) => <li key={d}><span>{d}</span><Bar style={{ marginLeft: `${(low - 8) * 8}%`, width: `${(high - low) * 8}%` }} /><b>{high}°</b></li>)}</ul></Play>
      </article>

      <article className="tile wide"><h3>Takes on longer jobs while you work</h3><p>Hand one over and carry on. Jarvis tells you when it’s done.</p>
        <ul className="jobs" aria-hidden="true"><li><b>Compare three standing desks</b><span>Reading reviews</span></li><li><b>Turn the report into a Word file</b><span>Converting</span></li><li className="done"><b>Find flights to Lisbon in May</b><span>Done</span></li></ul>
      </article>
      <article className="tile"><h3>Remembers what you tell it</h3><p>You can see everything it keeps, and remove it.</p>
        <ul className="kept" aria-hidden="true"><li>Likes short answers<b>Remove</b></li><li>Sam is the project lead<b>Remove</b></li><li>Call Mum at six<b>Remove</b></li></ul>
      </article>

      <article className="tile"><h3>Keeps passwords out of the picture</h3><p>On a Mac, password fields are blacked out before the AI gets to see anything. You can also let Jarvis see one app only.</p>
        <div className="login" aria-hidden="true"><span>User name</span><p>sam</p><span>Password</span><p className="black" /><b>Sign in</b></div>
      </article>
      <article className="tile wide"><h3>Repeats a task you did once</h3><p>Do it together, save it under a name, and ask for it again any time. Risky steps still wait for your yes.</p>
        <Play className="macro" every={0.55}><p className="run on"><span className="wave"><i /><i /><i /><i /><i /></span>Run Monday report</p>
          <ol><Step as="li">Open the sales sheet</Step><Step as="li">Save it as a PDF</Step><Step as="li">Put it in a mail to Sam</Step><Step as="li" className="wait">Send<b>Asks you</b></Step></ol></Play>
      </article>
    </div>
  );
}
