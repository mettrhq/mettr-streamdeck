import { describe, expect, it } from 'vitest';
import { DEFAULT_URL, readGlobal, readPanel, readSite } from './settings.js';

describe('readGlobal', () => {
    it('falls back to mettr.app with no token', () => {
        expect(readGlobal(undefined)).toEqual({ url: DEFAULT_URL, token: undefined });
        expect(readGlobal({ url: '  ', token: '' })).toEqual({ url: DEFAULT_URL, token: undefined });
    });

    it('trims the address and the token', () => {
        expect(readGlobal({ url: ' https://mettr.test/// ', token: ' mt_read_x ' })).toEqual({
            url: 'https://mettr.test',
            token: 'mt_read_x',
        });
    });

    it('never sends a token over plain http', () => {
        expect(readGlobal({ url: 'http://mettr.test', token: 't' }).url).toBe(DEFAULT_URL);
    });

    it('ignores what is not text', () => {
        expect(readGlobal({ url: 5, token: {} })).toEqual({ url: DEFAULT_URL, token: undefined });
    });
});

describe('readSite', () => {
    it('reads the site and a known range, 24 hours otherwise', () => {
        expect(readSite({ site: 'acme/docs', period: '7d' })).toEqual({ site: 'acme/docs', period: '7d' });
        expect(readSite({ period: '2y' })).toEqual({ site: undefined, period: '24h' });
        expect(readSite(null)).toEqual({ site: undefined, period: '24h' });
    });
});

describe('readPanel', () => {
    it('reads the site, the panel and a range, the panel\'s own otherwise', () => {
        expect(readPanel({ site: 'acme/docs', panel: 'views', period: '1h' })).toEqual({
            site: 'acme/docs',
            panel: 'views',
            period: '1h',
        });
        expect(readPanel({ site: 'acme/docs', panel: '', period: '' })).toEqual({
            site: 'acme/docs',
            panel: undefined,
            period: undefined,
        });
        expect(readPanel(undefined)).toEqual({ site: undefined, panel: undefined, period: undefined });
    });
});
