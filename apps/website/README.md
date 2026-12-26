# The Jarvis website

One page, built with Next.js and React. It holds no installers: it asks GitHub for the newest published release and links to
the files there. Until there is one, the buttons say "coming soon" and search engines are asked to stay away.

```sh
npm ci            # once
npm run dev       # see it at http://localhost:3000
npm run check     # types and tests
npm run build     # what Vercel runs
```

| To change | Look in |
|---|---|
| The words | `app/page.tsx` |
| Colours and layout | `app/globals.css` (the colours are the app's own) |
| The download buttons | `components/Downloads.tsx`, `lib/release.ts` |
| The picture of the panel | `public/panel.png`: `apps/desktop/ui/panel/index.html` with sample data, 1132 x 760, at twice the size |

How to put it online: [docs/PUBLISHING.md](../../docs/PUBLISHING.md).
