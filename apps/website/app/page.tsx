import Image from 'next/image';
import { Controls } from '../components/Controls.tsx';
import { Day } from '../components/Day.tsx';
import { Demo } from '../components/Demo.tsx';
import { FeatureList } from '../components/FeatureList.tsx';
import { GitHubLogo } from '../components/Icons.tsx';
import { Install } from '../components/Install.tsx';
import { Orb } from '../components/Orb.tsx';
import { Ride } from '../components/Ride.tsx';
import { Tiles } from '../components/Tiles.tsx';
import { Video } from '../components/Video.tsx';
import { FEATURES } from '../lib/features.ts';
import { DOCS_URL, GUIDES, onGitHub } from '../lib/links.ts';
import { STATES } from '../lib/orb-states.ts';
import { REPO_URL, latestRelease } from '../lib/release.ts';
import panel from '../public/panel.png';

export const revalidate = 600;

const COUNT = FEATURES.reduce((n, g) => n + g.items.length, 0);
// Their logos are in public/logos, unchanged.
const AIS: { name: string; logo: string; note?: string }[] = [
  { name: 'Gemini', logo: 'gemini', note: 'Free to start' }, { name: 'Claude', logo: 'claude' }, { name: 'OpenAI', logo: 'openai' }, { name: 'OpenRouter', logo: 'openrouter' },
  { name: 'Grok', logo: 'grok' }, { name: 'DeepSeek', logo: 'deepseek' }, { name: 'Kimi', logo: 'kimi' }, { name: 'GLM', logo: 'glm' }, { name: 'MiniMax', logo: 'minimax' },
  { name: 'Hugging Face', logo: 'hugging-face' }, { name: 'Ollama', logo: 'ollama', note: 'On your computer' }, { name: 'LM Studio', logo: 'lm-studio', note: 'On your computer' },
];

// The bottom of the page: where else to go.
const FOOTER: { title: string; links: [string, string][] }[] = [
  { title: 'Jarvis', links: [['How it works', '#how'], ['Features', '#features'], ['Control', '#control'], ['A day with Jarvis', '#day'], ['Install', '#install']] },
  { title: 'Docs', links: [['All guides', DOCS_URL], ['Get started', onGitHub(GUIDES.start)], ['Use it from your phone', onGitHub(GUIDES.phone)], ['Privacy in detail', onGitHub(GUIDES.privacy)], ['How it is built', onGitHub(GUIDES.architecture)]] },
  { title: 'Project', links: [['Source code', REPO_URL], ['Releases', `${REPO_URL}/releases`], ['Report a problem', `${REPO_URL}/issues`], ['Contribute', onGitHub('CONTRIBUTING.md')], ['Report a security problem', onGitHub('SECURITY.md')]] },
];

const QUESTIONS = [
  ['Is this the Jarvis from the films?', 'It’s a fan’s version of the idea: a calm, dry butler you talk to, who gets on with the work. It has its own voice and look, and has no connection with Marvel or Disney. It calls you “sir” until you tell it otherwise.'],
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
          <a className="mark" href="#main"><Orb className="mark-orb" cells={20} rad={8} floor={false} />Jarvis</a>
          <nav aria-label="Page">
            <a href="#how">How it works</a><a href="#features">Features</a><a href="#control">Control</a><a href="#privacy">Privacy</a><a className="docs" href={DOCS_URL}>Docs</a>
            <a className="to-github" href={REPO_URL} aria-label="Jarvis on GitHub" title="Jarvis on GitHub"><GitHubLogo /></a>
            <a className="go" href="#install">Install</a>
          </nav>
        </div>
      </header>

      <main id="main">
        <Ride release={release} />

        <div className="light daybreak">
        <section className="wrap part film-part" id="video"><Video /></section>

        <section className="wrap part first" id="demo">
          <div className="head"><h2>Ask for something and watch</h2><p>Jarvis lives on your screen as a small orb. It goes to what you’re talking about.</p></div>
          <Demo />
        </section>
        </div>

        <section className="wrap part" id="orb">
          <div className="head"><h2>The orb shows what it’s doing</h2><p>It floats over your apps, so one look tells you whether it heard you.</p></div>
          <ul className="states">{STATES.map((st) => <li key={st.mode}><Orb cells={40} rad={14} mode={st.mode} /><h3>{st.name}</h3><p>{st.text}</p></li>)}</ul>
        </section>

        <section className="wrap part first" id="features">
          <div className="head"><h2>What Jarvis can do</h2><p>Eight of its main jobs. The full list is further down.</p></div>
          <Tiles />
        </section>

        <Controls />

        <div className="light">
        <section className="wrap part" id="everything">
          <div className="head"><h2>All {COUNT} features</h2><p>The words in quotes work as they are. Say them, or type them.</p></div>
          <FeatureList />
        </section>

        <section className="wrap part first" id="ai">
          <div className="head"><h2>Runs on the AI you choose</h2><p>Start with a free Gemini key, and change to another AI whenever you like. Models on your own computer work too, through Ollama or LM Studio.</p></div>
          <ul className="ais" aria-label="AI services it works with">
            {AIS.map((a) => <li key={a.name}><img src={`/logos/${a.logo}.svg`} alt="" width="34" height="34" />{a.name}{a.note && <small>{a.note}</small>}</li>)}
          </ul>
          <Image className="shot" src={panel} alt="The Jarvis window, with a field to ask in, two ways to talk, and which AI does what." sizes="(max-width: 1180px) 100vw, 1132px" />
        </section>
        </div>

        <section className="sky-day" id="day">
          <div className="wrap part">
            <div className="head"><h2>A day with Jarvis</h2><p>It answers like a butler who has seen worse. You can change what it calls you.</p></div>
            <Day />
          </div>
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
          <Orb className="end-orb" cells={48} rad={18} floor={false} follow />
          <div className="wrap"><h2>Install Jarvis</h2><Install release={release} /></div>
        </section>
      </main>

      <footer className="foot">
        <div className="wrap">
          <div className="foot-top">
            <div className="foot-mark"><p className="mark"><Orb className="mark-orb" cells={20} rad={8} floor={false} />Jarvis</p><p>Free and open source.</p><a className="button" href={REPO_URL}><GitHubLogo size={22} />See it on GitHub</a></div>
            {FOOTER.map((f) => <nav key={f.title} aria-label={f.title}><h2>{f.title}</h2><ul>{f.links.map(([name, to]) => <li key={name}><a href={to}>{name}</a></li>)}</ul></nav>)}
          </div>
          <div className="foot-credits">
          <p>Jarvis is a changed version of <a href="https://github.com/EricTechPro/jarvis">Jarvis by Eric Tech</a>, which is based on <a href="https://github.com/KenKaiii/Roamies">Roamies by Ken Kai</a>. Parts of it come from <a href="https://github.com/walidboulanouar/freefall">Freefall</a> and its contributors.</p>
          <p>Weather data by <a href="https://open-meteo.com/">Open-Meteo.com</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>), place names from <a href="https://www.geonames.org/">GeoNames</a>. <a href={`${REPO_URL}/blob/main/LICENSES/THIRD_PARTY_NOTICES.md`}>All credits</a></p>
          <p>Open source under the <a href={`${REPO_URL}/blob/main/LICENSE`}>AGPL-3.0</a>. Not connected with Marvel or Disney. Product names and logos belong to their owners.</p>
          </div>
        </div>
      </footer>
    </>
  );
}
