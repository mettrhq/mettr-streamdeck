/**
 * mettr for Stream Deck: two actions, Site and Panel, reading mettr's
 * widget API with a read token kept in the plugin's global settings.
 */
import streamDeck from '@elgato/streamdeck';
import { LiveAction } from './actions/live-action.js';
import type { Deps } from './live.js';
import { panelSource, siteSource } from './sources.js';

// Never "trace": it would log every message, the token among them.
streamDeck.logger.setLevel('info');

const deps: Deps = {
    global: () => streamDeck.settings.getGlobalSettings(),
    openUrl: (url) => streamDeck.system.openUrl(url),
};

const actions = [
    new LiveAction('app.mettr.streamdeck.site', siteSource, deps),
    new LiveAction('app.mettr.streamdeck.panel', panelSource, deps),
];
actions.forEach((action) => streamDeck.actions.registerAction(action));

// A new address or token from a property inspector: every key reads again.
streamDeck.settings.onDidReceiveGlobalSettings(() => {
    actions.forEach((action) => void action.refreshAll());
});

void streamDeck.connect();
