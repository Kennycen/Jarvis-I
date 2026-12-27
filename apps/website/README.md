# The Jarvis website

One page, built with Next.js and React. It holds no installers: it asks GitHub for the newest published release and links to
the files there. Until there is one, the buttons lead to the steps for building Jarvis, and search engines are asked to stay
away.

```sh
npm ci            # once
npm run dev       # see it at http://localhost:3000
npm run check     # types and tests
npm run build     # what Vercel runs
```

| To change | Look in |
|---|---|
| The words | `app/page.tsx`, and the part of the page they are in under `components/` |
| The list of all features | `lib/features.ts` (follows the app's own list; a test compares them) |
| The video | `lib/video.ts`, `public/video.jpg` |
| Colours and layout | `app/globals.css` (the colours are the app's own) |
| The install buttons and steps | `components/InstallButtons.tsx`, `components/Install.tsx`, `lib/release.ts` |
| The scene that stays in place while you scroll | `components/Ride.tsx`. When each thing happens: `lib/ride.ts`. Its layouts: "the scene" in `app/globals.css` |
| The six scenes and the four modes | `components/Demo.tsx`, `components/Modes.tsx` |
| The links to the guides on GitHub | `lib/links.ts` (a test checks that the files are there) |
| The logos | `components/Icons.tsx`, `public/logos/`: the companies' own, never redrawn or recoloured |
| The orb | `lib/orb.js`, a copy of how the app draws it, also used by `docs/art/src` for the README's pictures |
| The other README pictures | Pictures of this page: the second and third scene. `jarvis-how-it-works.png` is from an earlier version of it (`git show eef1c49:apps/website/app/page.tsx`) |
| The picture of the panel | `public/panel.png`: `apps/desktop/ui/panel/index.html` with sample data, 1132 x 760, at twice the size |

How to put it online: [docs/publishing.md](../../docs/publishing.md).
