/**
 * The two kinds of key: a site (who is on it now, its views against the
 * usual) and a panel of a dashboard (a tile, a top list or a chart).
 */
import { ApiError, type PanelAnswer, type SiteRow } from './api.js';
import type { Source } from './live.js';
import { panelKey, siteKey } from './render.js';
import { type Period, readPanel, readSite } from './settings.js';

type SiteKeySettings = { site: string | undefined; period: Period };

type SiteAnswer = { row: SiteRow; refresh: number };

export const siteSource: Source<SiteKeySettings, SiteAnswer> = {
    title: 'mettr',
    settings: readSite,
    missing: (settings) => (settings.site === undefined ? 'Pick a site' : null),
    async load(api, settings) {
        const answer = await api.sitesWidget([settings.site!], settings.period);
        const row = answer.rows[0];
        if (!row) {
            throw ApiError.of(404);
        }
        return { row, refresh: answer.refresh };
    },
    draw: (answer, stale) => siteKey(answer.row, stale),
    url: (answer) => answer.row.url,
    // Who is online changes by the minute, whatever the range.
    refresh: () => 60,
};

type PanelKeySettings = { site: string | undefined; panel: string | undefined; period: Period | undefined };

export const panelSource: Source<PanelKeySettings, PanelAnswer> = {
    title: 'mettr',
    settings: readPanel,
    missing: (settings) =>
        settings.site === undefined ? 'Pick a site' : settings.panel === undefined ? 'Pick a panel' : null,
    load: (api, settings) => api.panel(settings.site!, settings.panel!, settings.period),
    draw: (answer, stale) => panelKey(answer, stale),
    url: (answer) => answer.site.url,
    refresh: (answer) => answer.refresh,
};
