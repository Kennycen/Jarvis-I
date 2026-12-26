import Image from 'next/image';
import { Downloads } from '../components/Downloads.tsx';
import { Orb } from '../components/Orb.tsx';
import { REPO_URL, latestRelease } from '../lib/release.ts';
import panel from '../public/panel.png';

export const revalidate = 600;

const ASKS = [
  ['Scroll down', 'Happens at once, even without internet.'],
  ['What does this error mean?', 'Jarvis reads the window in front of you and explains it.'],
  ['Where do I change the margins?', 'It points at the right button on your screen.'],
  ['Reply to Sam that Friday works', 'It writes the reply in your own mail app and asks before sending.'],
  ['Show me how a heat pump works', 'It draws a moving picture you can step through.'],
];

const MODES = [
  ['Guide', 'Explains and points. Never clicks.'],
  ['Dry run', 'Marks where it would click, and does nothing.'],
  ['Background', 'Works inside your apps while your pointer stays where it is. This is how Jarvis starts.'],
  ['Drive', 'Uses your real pointer. Move the mouse and it pauses.'],
];

const QUESTIONS = [
  ['Do I need Python, or anything else?', 'No. Everything Jarvis runs on is inside the download. On Windows it fetches its speech model once, during setup.'],
  ['What does it cost?', 'Jarvis is free. It thinks with an AI you choose. Google’s Gemini has a free key with a daily limit, and the setup guide shows you where to get it.'],
  ['Is the Windows version the same?', 'Not yet. It’s an early version: it can’t black out password fields or limit itself to one app, so close anything private before you ask about your screen.'],
  ['Is there a Linux version?', 'Not yet.'],
  ['How do I stop it?', 'Press Esc twice in any app. Everything stops: clicks, voice and tasks in the background.'],
];

export default async function Home() {
  const release = await latestRelease();
  return (
    <>
      <a className="skip" href="#main">Skip to the page</a>
      <header className="wrap top">
        <a className="mark" href="#main">Jarvis</a>
        <nav aria-label="Page">
          <a href="#install">Install</a>
          <a href="#privacy">Privacy</a>
          <a href={REPO_URL}>Source code</a>
        </nav>
      </header>

      <main id="main">
        <section className="wrap hero">
          <div>
            <h1>Talk to your computer and it does the work</h1>
            <p className="lead">Jarvis is a voice assistant that sees your screen, answers out loud, and clicks and types in your own apps. It’s free and open source.</p>
            <Downloads release={release} />
            {release.state === 'out' && <p className="quiet">Version {release.version}</p>}
            {release.state === 'none' && <p className="quiet">The first version isn’t out yet. <a href={REPO_URL}>Follow it on GitHub</a>.</p>}
          </div>
          <Orb />
        </section>

        <section className="wrap" aria-label="The Jarvis window">
          <Image className="shot" src={panel} alt="The Jarvis window: a field to ask in, a choice between typing and a live call, and which AI does what." sizes="(max-width: 1180px) 100vw, 1132px" preload />
        </section>

        <section className="wrap split">
          <h2>Things to say to it</h2>
          <dl className="asks">
            {ASKS.map(([ask, what]) => <div key={ask}><dt>{ask}</dt><dd>{what}</dd></div>)}
          </dl>
        </section>

        <section className="wrap split">
          <div>
            <h2>You set how much it may do</h2>
            <p>In every mode, Jarvis asks before it sends, pays or types a password. If you don’t answer, it doesn’t do it.</p>
          </div>
          <dl className="modes">
            {MODES.map(([name, what]) => <div key={name}><dt>{name}</dt><dd>{what}</dd></div>)}
          </dl>
        </section>

        <section className="wrap split" id="privacy">
          <h2>What leaves your computer</h2>
          <div className="prose">
            <p>Your questions, and the screen pictures they need, go to the AI you chose. If you connect a voice or another service, it gets what it needs to work. The Jarvis window always shows who gets what.</p>
            <p>Your notes, memory and keys stay on your computer. Jarvis sends nothing to the people who make it.</p>
            <p>On a Mac, password fields are blacked out before a picture is used, and you can limit Jarvis to a single app.</p>
          </div>
        </section>

        <section className="wrap" id="install">
          <h2>Install it</h2>
          <div className="steps">
            <div>
              <h3>On a Mac</h3>
              <ol>
                <li>Open the download and drag Jarvis into Applications.</li>
                <li>Open Jarvis. The first time, macOS says it can’t check the app.</li>
                <li>Go to System Settings, Privacy &amp; Security, and click <b>Open Anyway</b>. You do this once.</li>
                <li>The setup guide does the rest, starting with a free Gemini key.</li>
              </ol>
            </div>
            <div>
              <h3>On Windows</h3>
              <ol>
                <li>Open the download.</li>
                <li>If Windows shows a blue warning, click <b>More info</b>, then <b>Run anyway</b>.</li>
                <li>Follow the installer, then open Jarvis from the Start menu.</li>
                <li>The setup guide does the rest, starting with a free Gemini key.</li>
              </ol>
            </div>
          </div>
          <p className="quiet">The warnings appear because Jarvis isn’t registered with Apple or Microsoft, which costs money every year. Only download it from this page or from <a href={`${REPO_URL}/releases`}>our GitHub page</a>.</p>
        </section>

        <section className="wrap split">
          <h2>Questions</h2>
          <div className="faq">
            {QUESTIONS.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}
          </div>
        </section>
      </main>

      <footer className="wrap foot">
        <h2>Built on other people’s work</h2>
        <p>
          Jarvis is a changed version of <a href="https://github.com/EricTechPro/jarvis">Jarvis by Eric Tech</a>, which is based
          on <a href="https://github.com/KenKaiii/Roamies">Roamies by Ken Kai</a>. Parts of it come
          from <a href="https://github.com/walidboulanouar/freefall">Freefall</a> and its contributors.
        </p>
        <p>
          Weather data by <a href="https://open-meteo.com/">Open-Meteo.com</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>), place names
          from <a href="https://www.geonames.org/">GeoNames</a>. <a href={`${REPO_URL}/blob/main/LICENSES/THIRD_PARTY_NOTICES.md`}>All credits and licences</a>.
        </p>
        <p className="quiet">Open source under the <a href={`${REPO_URL}/blob/main/LICENSE`}>AGPL-3.0</a>. Not connected with Marvel or Disney.</p>
      </footer>
    </>
  );
}
