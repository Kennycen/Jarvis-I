import Image from 'next/image';
import { Demo } from '../components/Demo.tsx';
import { Hero } from '../components/Hero.tsx';
import { Install } from '../components/Install.tsx';
import { Modes } from '../components/Modes.tsx';
import { Orb } from '../components/Orb.tsx';
import { REPO_URL, latestRelease } from '../lib/release.ts';
import panel from '../public/panel.png';

export const revalidate = 600;

const WEEK: [string, number, number][] = [['Sat', 11, 17], ['Sun', 12, 18], ['Mon', 10, 15], ['Tue', 9, 14], ['Wed', 11, 16]];

const QUESTIONS = [
  ['Do I need Python, or anything else?', 'No. The installer holds everything Jarvis runs on. On Windows it fetches its speech model once, during setup.'],
  ['What does it cost?', 'Jarvis is free. It thinks with an AI you choose. Google’s Gemini has a free key with a daily limit, and the setup guide shows you where to get it.'],
  ['Will it send or buy things by itself?', 'It asks before it sends, pays or types a password, and no answer means no. You can allow sending for good in an app you trust.'],
  ['How do I stop it?', 'Press Esc twice in any app. That stops the clicks, the voice and any tasks in the background.'],
  ['Is the Windows version the same?', 'Not yet. It can’t black out password fields or keep to one app, so close anything private before you ask about your screen. There is no Linux version yet.'],
];

export default async function Home() {
  const release = await latestRelease();
  return (
    <>
      <a className="skip" href="#main">Skip to the page</a>
      <header className="top">
        <div className="wrap">
          <a className="mark" href="#main">Jarvis</a>
          <nav aria-label="Page">
            <a href="#how">How it works</a><a href="#features">Features</a><a href="#privacy">Privacy</a><a href={REPO_URL}>GitHub</a>
            <a className="go" href="#install">Install</a>
          </nav>
        </div>
      </header>

      <main id="main">
        <Hero release={release} />

        <section className="wrap part" id="demo">
          <div className="head"><h2>Ask for something and watch</h2><p>Jarvis lives on your screen as a small orb. It goes to what you’re talking about.</p></div>
          <Demo />
        </section>

        <section className="ice" id="how">
          <div className="wrap part">
            <div className="head"><h2>From your voice to a click</h2><p>The AI you pick does the planning. A separate safety check, on your computer, looks at every step before it happens.</p></div>
            <div className="flow">
              <div className="node n1"><h3>You talk</h3><p>Hold two keys and speak, or type.</p><p className="quote"><span className="wave" aria-hidden="true"><i /><i /><i /><i /><i /></span>Reply to Sam that Friday works</p></div>
              <div className="node n2"><h3>Your AI plans</h3><p>It gets your words and a picture of the screen.</p><ul className="plan"><li>Click “Reply”</li><li>Type “Hi Sam, Friday at 10…”</li><li>Click “Send”</li></ul></div>
              <div className="node n3"><h3>Safety checks</h3><p>Fixed rules decide, not the AI.</p><ul className="gate"><li><b>Goes ahead</b> Click “Reply”</li><li><b>Goes ahead</b> Type the text</li><li className="wait"><b>Asks you</b> Click “Send”</li></ul></div>
              <div className="node n4"><h3>Your apps</h3><p>Jarvis presses the real buttons.</p><Orb className="node-orb" cells={48} points={340} /></div>
              <svg className="wires" viewBox="0 0 1180 446" aria-hidden="true">
                <path className="skip-wire" d="M130 86V44Q130 28 146 28H727Q743 28 743 44V74" /><path className="wire" d="M262 215H300M568 215H606M875 215H913" />
                <path className="back" d="M1050 344V392Q1050 408 1034 408H453Q437 408 437 392V352" /><path className="pulse" pathLength="1" d="M1050 344V392Q1050 408 1034 408H453Q437 408 437 392V352" />
                <path className="tip" d="M735 74l8 8 8-8M293 207l8 8-8 8M599 207l8 8-8 8M906 207l8 8-8 8" /><path className="tip" d="M429 356l8-8 8 8" />
              </svg>
              <p className="note above">“Scroll down” and other simple commands skip the AI</p>
              <p className="note below">After each step, a fresh picture goes back to the AI</p>
            </div>
          </div>
        </section>

        <section className="wrap part" id="features">
          <div className="head"><h2>What Jarvis can do</h2><p>You decide how much of it happens without you.</p></div>
          <div className="grid">
            <article className="tile wide"><h3>Four modes, from pointing to driving</h3><Modes /></article>

            <article className="tile"><h3>Keeps passwords out of the picture</h3><p>On a Mac, password fields are blacked out before the AI gets to see anything. You can also let Jarvis see one app only.</p>
              <div className="login" aria-hidden="true"><span>User name</span><p>sam</p><span>Password</span><p className="black" /><b>Sign in</b></div>
            </article>

            <article className="tile phone-tile"><h3>Works from your phone</h3><p>Scan a code on your own Wi-Fi, hold the orb and talk. Your computer does it.</p>
              <div className="phone" aria-hidden="true"><Orb cells={52} points={380} /><p>Pause the music</p><div><span>Play</span><span>Mute</span><span>Lock</span></div></div>
            </article>

            <article className="tile wide day"><div><h3>Does the everyday jobs</h3><p>Weather, web search, videos, flights, reminders and files work without extra accounts. On a Mac, Jarvis also handles your calendar, messages and settings.</p>
              <p>Do a task with it once, save it, and say “run” and its name to repeat it.</p></div>
              <div className="card weather" aria-hidden="true"><p className="place">Lisbon <b>17°</b></p>
                <ul>{WEEK.map(([d, low, high]) => <li key={d}><span>{d}</span><i style={{ marginLeft: `${(low - 8) * 8}%`, width: `${(high - low) * 8}%` }} /><b>{high}°</b></li>)}</ul></div>
            </article>
            <article className="tile wide"><h3>Takes on longer jobs while you work</h3><p>Hand one over and carry on. Jarvis tells you when it’s done.</p>
              <ul className="jobs" aria-hidden="true"><li><b>Compare three standing desks</b><span>Reading reviews</span></li><li><b>Turn the report into a Word file</b><span>Converting</span></li><li className="done"><b>Find flights to Lisbon in May</b><span>Done</span></li></ul>
            </article>
            <article className="tile"><h3>Remembers what you tell it</h3><p>You can see everything it keeps, and remove it.</p>
              <ul className="kept" aria-hidden="true"><li>Likes short answers<b>Remove</b></li><li>Sam is the project lead<b>Remove</b></li><li>Call Mum at six<b>Remove</b></li></ul>
            </article>
          </div>
        </section>

        <section className="wrap part ai">
          <div className="head"><h2>Runs on the AI you choose</h2><p>Start with a free Gemini key. Claude, OpenAI, OpenRouter and others work too, and so do models on your own computer through Ollama or LM Studio.</p></div>
          <Image className="shot" src={panel} alt="The Jarvis window, with a field to ask in, two ways to talk, and which AI does what." sizes="(max-width: 1180px) 100vw, 1132px" />
        </section>

        <section className="part private" id="privacy">
          <div className="wrap">
            <h2>What leaves your computer</h2>
            <div className="two">
              <div><h3>Goes to the AI you chose</h3><ul><li>What you ask</li><li>The screen pictures it needs for that</li><li>Your voice, if you use a live call or an online voice service</li></ul></div>
              <div><h3>Stays with you</h3><ul><li>Your notes and Jarvis’s memory of you</li><li>Your keys, in the system’s own key store</li><li>The log of what it did</li></ul></div>
            </div>
          </div>
        </section>

        <section className="wrap part faq-part">
          <h2>Questions</h2>
          <div className="faq">{QUESTIONS.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>
        </section>

        <section className="end" id="install">
          <Orb className="end-orb" cells={150} points={2300} />
          <div className="wrap"><h2>Install Jarvis</h2><Install release={release} /></div>
        </section>
      </main>

      <footer className="foot">
        <div className="wrap">
          <p>Jarvis is a changed version of <a href="https://github.com/EricTechPro/jarvis">Jarvis by Eric Tech</a>, which is based on <a href="https://github.com/KenKaiii/Roamies">Roamies by Ken Kai</a>. Parts of it come from <a href="https://github.com/walidboulanouar/freefall">Freefall</a> and its contributors.</p>
          <p>Weather data by <a href="https://open-meteo.com/">Open-Meteo.com</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>), place names from <a href="https://www.geonames.org/">GeoNames</a>. <a href={`${REPO_URL}/blob/main/LICENSES/THIRD_PARTY_NOTICES.md`}>All credits</a></p>
          <p>Open source under the <a href={`${REPO_URL}/blob/main/LICENSE`}>AGPL-3.0</a>. <a href={`${REPO_URL}/blob/main/SECURITY.md`}>Report a security problem</a>. Not connected with Marvel or Disney.</p>
        </div>
      </footer>
    </>
  );
}
