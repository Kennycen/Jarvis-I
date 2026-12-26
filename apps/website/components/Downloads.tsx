'use client';
// The download buttons. The one for the visitor's own computer comes first; both are always there.
import { useSyncExternalStore } from 'react';
import { REPO_URL, type Release, type System } from '../lib/release.ts';
import { systemFrom } from '../lib/system.ts';

const NAMES: Record<System, string> = { mac: 'Mac', windows: 'Windows' };
const NEEDS: Record<System, string> = { mac: 'macOS 13.5 or newer, M1 chip or newer', windows: 'Windows 10 or 11, 64-bit. Early version' };
const never = () => () => {};

export function Downloads({ release }: { release: Release }) {
  const mine = useSyncExternalStore(never, () => systemFrom(navigator.userAgent, navigator.maxTouchPoints), () => null);
  if (release.state === 'unknown') {
    return (
      <div className="downloads">
        <a className="button main" href={`${REPO_URL}/releases`}>See the downloads on GitHub</a>
      </div>
    );
  }
  const order: System[] = mine === 'windows' ? ['windows', 'mac'] : ['mac', 'windows'];
  return (
    <ul className="downloads">
      {order.map((system, i) => {
        const file = release.state === 'out' ? release.files[system] : undefined;
        return (
          <li key={system}>
            {file
              ? <a className={i ? 'button' : 'button main'} href={file.url}>Download for {NAMES[system]}</a>
              : <span className="button off">{NAMES[system]}: coming soon</span>}
            <small>{NEEDS[system]}{file ? `. ${file.megabytes} MB` : ''}</small>
          </li>
        );
      })}
    </ul>
  );
}
