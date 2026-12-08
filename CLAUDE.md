# CLAUDE.md

mettr's Stream Deck plugin (mettr is always lower case), started
2026-12-08. Part of the mettr project folder (`~/Projects/mettr`): the app
is `../www` (read its CLAUDE.md, `docs/widget-api.md` and `docs/spec.md`,
section 7b). The plugin reads only the widget API, with a person's read
token (`mt_read_`); a change to that API must be matched here, as in the
Scriptable scripts (`../www/resources/widgets`).

- Elgato's Node SDK `@elgato/streamdeck` 3.x (SDKVersion 3, Stream Deck
  7.1+, Node 24 in the app), pinned exactly, with `@elgato/cli` for
  `validate`, `pack`, `link`. Its docs ship in
  `node_modules/@elgato/streamdeck/docs`.
- UUID `app.mettr.streamdeck`; actions `.site` and `.panel`, keys only
  (no dials). The plugin's folder is `app.mettr.streamdeck.sdPlugin`.
- `src/live.ts` (`LiveKeys`) holds all behaviour apart from the SDK: when a
  key reads (on appear, on its answer's `refresh`, never under a minute, a
  minute after a failure), a press refreshes, a hold of 500 ms opens the
  dashboard, a failure keeps the last answer greyed out. `src/actions`
  only passes the SDK's events on. `src/sources.ts` is what each action
  reads and draws; `src/render.ts` draws keys as SVG (144 px).
- No decorators: an action sets `manifestId` itself (what `@action` does).
- The property inspector (`src/ui/pi.ts`, built into `ui/pi.js` as a
  classic script, since the inspector is opened from a file) speaks
  Stream Deck's WebSocket itself, no sdpi-components. It asks the plugin
  for the lists (`sendToPlugin` `{event: 'sites' | 'panels', site}`,
  answered by `src/inspector.ts`); it never calls mettr.
- The address and the token are global settings (never action settings,
  which go into exported profiles); only https addresses are used, so a
  token never goes over plain http. Never log at "trace": it would log
  the token.
- Built by esbuild (`scripts/build.mjs`); the plugin's bundle is ESM with a
  `createRequire` banner for `ws`.
- Not yet published. The manifest's `URL` is `https://mettr.app/docs/stream-deck`,
  a page to write in `../www` when the plugin is released (validate warns
  until then). Distribution: a `.streamDeckPlugin` from `npm run pack`,
  later the Elgato Marketplace (submitted by the user).
- Public, MIT. Repo `mettrhq/mettr-streamdeck` (created 2026-12-08), CI in
  `.github/workflows/ci.yml`.
- Gates: `npm run typecheck`, `npm test` (100% coverage), `npm run build`,
  `npm run validate`, `npm audit`.

## Working with the user

Same rules as the app: reply in Russian; code, docs and commits in English;
never `git push` or publish; commit on `main` after each logical block,
Conventional Commits, no Claude attribution; Edit tool for edits.
