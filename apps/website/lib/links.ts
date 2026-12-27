import { REPO_URL } from './release.ts';

/** The guides on GitHub that the page leads to. A test checks that each file is there. */
export const GUIDES = { start: 'docs/getting-started.md', phone: 'docs/phone.md', privacy: 'docs/privacy.md', architecture: 'docs/architecture.md' } as const;
export const DOCS_URL = `${REPO_URL}/tree/main/docs#readme`;
export const onGitHub = (path: string) => `${REPO_URL}/blob/main/${path}`;
