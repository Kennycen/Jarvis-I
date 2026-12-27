import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import type { ReactNode } from 'react';
import { latestRelease } from '../lib/release.ts';
import { Settle } from '../components/Settle.tsx';
import './globals.css';

const saira = localFont({ src: './fonts/saira.woff2', variable: '--font-saira', weight: '100 900', declarations: [{ prop: 'font-stretch', value: '50% 125%' }] });
const mono = localFont({ src: './fonts/martian-mono.woff2', variable: '--font-mono', weight: '100 800', declarations: [{ prop: 'font-stretch', value: '75% 112.5%' }] });

const title = 'Jarvis: talk to your computer and it does the work';
const description = 'A free, open-source voice assistant for Mac and Windows. It hears you, sees your screen, and clicks and types in your own apps.';

export async function generateMetadata(): Promise<Metadata> {
  const { state } = await latestRelease();
  return {
    title, description,
    openGraph: { title, description, type: 'website' },
    // Search engines stay away until there is something to download.
    robots: { index: state !== 'none', follow: state !== 'none' },
  };
}

export const viewport: Viewport = { themeColor: '#03101f', colorScheme: 'dark' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${saira.variable} ${mono.variable}`}>
      <body><Settle>{children}</Settle></body>
    </html>
  );
}
