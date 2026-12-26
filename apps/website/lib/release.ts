// The newest published release on GitHub, and the installer in it for each computer. Drafts and test builds never
// show up here: GitHub leaves them out of "latest".

export const REPO = 'Kennycen/Jarvis-I';
export const REPO_URL = `https://github.com/${REPO}`;

export type System = 'mac' | 'windows';
export type Installer = { url: string; megabytes: number };
export type Release =
  | { state: 'out'; version: string; files: Partial<Record<System, Installer>> }
  | { state: 'none' } // nothing published yet
  | { state: 'unknown' }; // GitHub didn't answer: the page links to GitHub instead

/** The names .github/workflows/installers.yml gives the files. Change them in both places. */
export const FILES: Record<System, string> = {
  mac: 'Jarvis-macos-arm64.dmg',
  windows: 'Jarvis-windows-x64-setup.exe',
};

type GitHubAsset = { name?: unknown; size?: unknown; browser_download_url?: unknown };

/** Reads GitHub's answer. Only links to this repo's own release files are used. */
export function readRelease(body: unknown): Release {
  const b = (body ?? {}) as { tag_name?: unknown; assets?: unknown };
  if (typeof b.tag_name !== 'string' || !Array.isArray(b.assets)) return { state: 'unknown' };
  const files: Partial<Record<System, Installer>> = {};
  for (const system of ['mac', 'windows'] as const) {
    const asset = (b.assets as GitHubAsset[]).find((a) => a?.name === FILES[system]);
    if (!asset || typeof asset.browser_download_url !== 'string' || typeof asset.size !== 'number') continue;
    if (!asset.browser_download_url.startsWith(`${REPO_URL}/releases/download/`)) continue;
    files[system] = { url: asset.browser_download_url, megabytes: Math.round(asset.size / 1e6) };
  }
  if (!files.mac && !files.windows) return { state: 'none' };
  return { state: 'out', version: b.tag_name.replace(/^v/, ''), files };
}

/** Asked again at most every 10 minutes, so a new release appears without publishing the website again. */
export async function latestRelease(): Promise<Release> {
  try {
    const answer = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json' },
      next: { revalidate: 600 },
      signal: AbortSignal.timeout(8000),
    });
    if (answer.status === 404) return { state: 'none' };
    if (!answer.ok) return { state: 'unknown' };
    return readRelease(await answer.json());
  } catch {
    return { state: 'unknown' };
  }
}
