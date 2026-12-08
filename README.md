# mettr for Stream Deck

Who is on your sites right now, and any tile of your [mettr](https://mettr.app) dashboard, live on a Stream Deck key.

Two actions:

- **Site**: the site's name, who is online now (large), the range's views and their change against the usual, and a sparkline. Every minute.
- **Panel**: any panel of a site's dashboard that has a widget form: a tile (its value, change and sparkline), a top list (the first three rows, each tinted by its share) or a chart (its bars; a stacked chart's parts under the total). As often as the panel's range moves, never more than once a minute.

Press a key to refresh it now (a tick when it worked, a warning when it did not). Hold it for half a second to open the site's dashboard. When mettr cannot be reached, a key keeps its last numbers, greyed out.

## Set up

1. In mettr, open **Settings**, **Connected apps**, and make a **read token**, limited to the sites the keys should read.
2. Install the plugin, drag **Site** or **Panel** from the mettr category onto a key.
3. In the key's settings, paste the read token (and another address if your mettr is not `https://mettr.app`). The token is kept in the plugin's global settings on this computer, shared by every mettr key, never in an exported profile.
4. Pick a site, and for a panel key the panel and, if you like, another range than the panel's own.

## How it reads

Each key reads mettr's [widget API](https://mettr.app/docs/widget-api) with the read token as a bearer: `GET /api/v1/widgets/sites?sites=…` for a site key, `GET /api/v1/sites/{site}/panels/{panel}` for a panel key. The server works the numbers out; the plugin only draws them, as SVG. The property inspector never calls mettr itself: it asks the plugin, which holds the token, for the lists of sites and panels.

## Develop

Node 24, the [Stream Deck app](https://www.elgato.com/downloads) 7.1 or later, and Elgato's CLI (a dev dependency).

```bash
npm install
npm run build            # bin/plugin.js and ui/pi.js into the .sdPlugin folder
npx streamdeck link app.mettr.streamdeck.sdPlugin
npx streamdeck restart app.mettr.streamdeck
npm run watch            # rebuild on change
```

Gates, as in CI: `npm run typecheck`, `npm test` (Vitest, 100% coverage), `npm run build`, `npm run validate`, `npm audit`. `npm run pack` makes the `.streamDeckPlugin` file to install or submit.

## License

MIT
