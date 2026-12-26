'use client';
// Install on Mac, install on Windows. With a release out, a press downloads the installer and shows what to do next.
// Before that it leads to the way that works today.
import { useSyncExternalStore } from 'react';
import type { Release, System } from '../lib/release.ts';
import { systemFrom } from '../lib/system.ts';

const never = () => () => {};
export const useSystem = () => useSyncExternalStore(never, () => systemFrom(navigator.userAgent, navigator.maxTouchPoints), () => null);

export const SYSTEMS: Record<System, { name: string; needs: string }> = {
  mac: { name: 'Mac', needs: 'macOS 13.5 or newer, M1 or newer' },
  windows: { name: 'Windows', needs: 'Windows 10 or 11, early version' },
};

function Logo({ system }: { system: System }) {
  return system === 'mac'
    ? <svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M3.5 4h13v9h-13zM1.5 16h17" /></svg>
    : <svg viewBox="0 0 20 20" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M3 3h6.4v6.4H3zM10.6 3H17v6.4h-6.4zM3 10.6h6.4V17H3zM10.6 10.6H17V17h-6.4z" /></svg>;
}

export function InstallButton({ system, release, main }: { system: System; release: Release; main: boolean }) {
  const file = release.state === 'out' ? release.files[system] : undefined;
  return (
    <a className={main ? 'button main' : 'button'} href={file?.url ?? `#install-${system}`}
      onClick={file ? () => setTimeout(() => { location.hash = `install-${system}`; }, 300) : undefined}>
      <Logo system={system} />Install on {SYSTEMS[system].name}
    </a>
  );
}

export function InstallButtons({ release }: { release: Release }) {
  const mine = useSystem();
  const order: System[] = mine === 'windows' ? ['windows', 'mac'] : ['mac', 'windows'];
  return (
    <ul className="installs">
      {order.map((system, i) => <li key={system}><InstallButton system={system} release={release} main={i === 0} /><small>{SYSTEMS[system].needs}</small></li>)}
    </ul>
  );
}
