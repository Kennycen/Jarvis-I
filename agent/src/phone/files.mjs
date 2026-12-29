// @ts-check
// The phone page's own files and how they are sent, for both that serve them: Jarvis (server.mjs) and, while it is
// closed, the starter (starter.mjs). Nothing here needs a linked phone, so nothing here is private.
import fs from 'node:fs';
import path from 'node:path';

/** @type {Record<string, string>} */
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.webmanifest': 'application/manifest+json',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json',
};
const SHARED = new Set(['/shared/markdown.js', '/shared/jarvis.js']); // the overlay's own files the page also uses
export const HEADERS = {
  'Content-Security-Policy': "default-src 'self'; connect-src 'self' wss: https:; img-src 'self' data: blob:; media-src 'self' blob:; style-src 'self'; font-src 'self'; script-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-cache',
};

/** The device token a request carries, or ''. @param {import('node:http').IncomingMessage} req */
export const bearer = (req) => /^Bearer\s+(\S+)$/i.exec(req.headers.authorization ?? '')?.[1] ?? '';

/** @param {import('node:http').ServerResponse} res @param {number} code @param {object} body */
export const json = (res, code, body) => { res.writeHead(code, { ...HEADERS, 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };

/**
 * Sends the page's files. fontsDir and sharedDir: where those are when they aren't in the page's folder.
 * @param {{ staticDir: string, fontsDir?: string | null, sharedDir?: string | null }} dirs
 * @returns {(req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse, url: URL) => void}
 */
export function pageFiles({ staticDir, fontsDir = null, sharedDir = null }) {
  return (req, res, url) => {
    let rel = decodeURIComponent(url.pathname);
    if (rel === '/') rel = '/index.html';
    const [root, sub] = rel.startsWith('/fonts/') && fontsDir ? [fontsDir, rel.slice(7)]
      : sharedDir && SHARED.has(rel) ? [sharedDir, rel.slice(8)] : [staticDir, rel.slice(1)];
    const file = path.resolve(root, sub);
    if (!file.startsWith(path.resolve(root) + path.sep) || !TYPES[path.extname(file)]) return json(res, 404, { error: 'not found' });
    fs.readFile(file, (err, data) => {
      if (err) return json(res, 404, { error: 'not found' });
      res.writeHead(200, { ...HEADERS, 'Content-Type': TYPES[path.extname(file)] });
      res.end(req.method === 'HEAD' ? undefined : data);
    });
  };
}
