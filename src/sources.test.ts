import { describe, expect, it, vi } from 'vitest';
import { MettrApi, type NumberAnswer, type SiteRow } from './api.js';
import { panelSource, siteSource } from './sources.js';

const row: SiteRow = {
    address: 'acme/docs',
    name: 'Docs',
    domains: ['docs.example'],
    online: 3,
    views: { value: 10, baseline: 8, change: 25 },
    visitors: 4,
    series: [1, 2],
    url: 'https://mettr.test/dash/acme/sites/docs',
};

const tile: NumberAnswer = {
    label: 'Views',
    site: { address: 'acme/docs', name: 'Docs', url: row.url },
    refresh: 900,
    view: 'number',
    value: 10,
    baseline: 8,
    change: 25,
    unit: null,
    series: [],
};

function api(): MettrApi {
    return new MettrApi('https://mettr.test', 't');
}

describe('siteSource', () => {
    it('needs a site', () => {
        expect(siteSource.missing(siteSource.settings({}))).toBe('Pick a site');
        expect(siteSource.missing(siteSource.settings({ site: 'acme/docs' }))).toBeNull();
    });

    it('reads the site\'s row over its range, every minute, and opens its dashboard', async () => {
        const client = api();
        const widget = vi.spyOn(client, 'sitesWidget').mockResolvedValue({ view: 'sites', refresh: 300, rows: [row] });

        const answer = await siteSource.load(client, siteSource.settings({ site: 'acme/docs', period: '7d' }));

        expect(widget).toHaveBeenCalledWith(['acme/docs'], '7d');
        expect(siteSource.refresh(answer)).toBe(60);
        expect(siteSource.url(answer)).toBe(row.url);
        expect(siteSource.draw(answer, false)).toContain('10 views');
    });

    it('is not found when the token does not read the site', async () => {
        const client = api();
        vi.spyOn(client, 'sitesWidget').mockResolvedValue({ view: 'sites', refresh: 300, rows: [] });

        await expect(siteSource.load(client, siteSource.settings({ site: 'acme/docs' }))).rejects.toMatchObject({ status: 404 });
    });
});

describe('panelSource', () => {
    it('needs a site, then a panel', () => {
        expect(panelSource.missing(panelSource.settings({}))).toBe('Pick a site');
        expect(panelSource.missing(panelSource.settings({ site: 'acme/docs' }))).toBe('Pick a panel');
        expect(panelSource.missing(panelSource.settings({ site: 'acme/docs', panel: 'views' }))).toBeNull();
    });

    it('reads the panel over its range, as often as it says, and opens its site\'s dashboard', async () => {
        const client = api();
        const panel = vi.spyOn(client, 'panel').mockResolvedValue(tile);

        const answer = await panelSource.load(client, panelSource.settings({ site: 'acme/docs', panel: 'views', period: '1h' }));

        expect(panel).toHaveBeenCalledWith('acme/docs', 'views', '1h');
        expect(panelSource.refresh(answer)).toBe(900);
        expect(panelSource.url(answer)).toBe(row.url);
        expect(panelSource.draw(answer, false)).toContain('>10</text>');
    });
});
