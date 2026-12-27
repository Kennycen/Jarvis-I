'use client';
// What to do on each system. The visitor's own is open first; a press on an install button opens that one.
import { useEffect, useRef, useState } from 'react';
import { REPO_URL, type Release, type System } from '../lib/release.ts';
import { GUIDES, onGitHub } from '../lib/links.ts';
import { AppleLogo, MicrosoftLogo } from './Icons.tsx';
import { InstallButton, SYSTEMS, useSystem } from './InstallButtons.tsx';

const BUILD = `git clone ${REPO_URL}.git\ncd Jarvis-I\n./scripts/setup.sh`;

function Commands() {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(BUILD); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* the text can still be selected */ }
  };
  return <div className="code"><pre><code>{BUILD}</code></pre><button type="button" onClick={copy}>{copied ? 'Copied' : 'Copy'}</button></div>;
}

export function Install({ release }: { release: Release }) {
  const detected = useSystem();
  const [picked, setPicked] = useState<System | null>(null);
  const open = picked ?? detected ?? 'mac';
  const tabs = useRef<Record<System, HTMLButtonElement | null>>({ mac: null, windows: null });
  useEffect(() => {
    const read = () => { const m = /^#install-(mac|windows)$/.exec(location.hash); if (m) setPicked(m[1] as System); };
    read(); addEventListener('hashchange', read);
    return () => removeEventListener('hashchange', read);
  }, []);
  const move = (key: string) => {
    if (key !== 'ArrowLeft' && key !== 'ArrowRight') return;
    const next = open === 'mac' ? 'windows' : 'mac';
    setPicked(next); tabs.current[next]?.focus();
  };
  const file = release.state === 'out' ? release.files[open] : undefined;
  return (
    <div className="install">
      {/* Where #install-mac and #install-windows land. */}
      <span id="install-mac" /><span id="install-windows" />
      <div className="tabs" role="tablist" aria-label="Your computer">
        {(['mac', 'windows'] as const).map((s) => (
          <button key={s} type="button" role="tab" id={`tab-${s}`} aria-selected={open === s} aria-controls="install-panel" tabIndex={open === s ? 0 : -1}
            ref={(el) => { tabs.current[s] = el; }} onClick={() => setPicked(s)} onKeyDown={(e) => move(e.key)}>{s === 'mac' ? <AppleLogo /> : <MicrosoftLogo size={18} />}{SYSTEMS[s].name}</button>
        ))}
      </div>
      <div id="install-panel" role="tabpanel" aria-labelledby={`tab-${open}`} className="install-panel">
        {file ? (
          <>
            <ol>
              {open === 'mac' ? (
                <>
                  <li>Open the download and drag Jarvis into Applications.</li>
                  <li>Open Jarvis. The first time, macOS says it can’t check the app.</li>
                  <li>Go to System Settings, Privacy &amp; Security, and click <b>Open Anyway</b>. You do this once.</li>
                </>
              ) : (
                <>
                  <li>Open the download. At the blue warning, click <b>More info</b>, then <b>Run anyway</b>.</li>
                  <li>Follow the installer, then open Jarvis from the Start menu.</li>
                </>
              )}
              <li>The setup guide helps you get a free Gemini key and choose your talk keys.</li>
            </ol>
            <div className="install-go">
              <InstallButton system={open} release={release} main />
              <p>{file.megabytes} MB. Nothing else to install. The warning appears because Jarvis isn’t registered with {open === 'mac' ? 'Apple' : 'Microsoft'}, which costs money every year.</p>
            </div>
          </>
        ) : release.state === 'unknown' ? (
          <p>GitHub didn’t answer just now. The installers are on <a href={`${REPO_URL}/releases`}>our releases page</a>.</p>
        ) : open === 'mac' ? (
          <>
            <div>
              <p>The ready-made installer comes with the first release. Until then you can build Jarvis yourself: paste this into the Terminal app.</p>
              <p>It needs an M1 Mac or newer and <a href="https://nodejs.org">Node.js</a> 22 or newer. It installs the rest and puts Jarvis in Applications.</p>
            </div>
            <Commands />
          </>
        ) : (
          <>
            <p>The Windows version is being tested. Its installer will be on this page with the first release, and needs nothing else on your PC.</p>
            <p><a href={`${REPO_URL}/releases`}>Watch the releases page on GitHub</a></p>
          </>
        )}
      </div>
      <p className="more-help">Stuck on a step? <a href={onGitHub(GUIDES.start)}>Read the setup guide on GitHub</a></p>
    </div>
  );
}
