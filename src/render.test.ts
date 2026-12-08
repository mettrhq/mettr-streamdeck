import { describe, expect, it } from 'vitest';
import type { ChartAnswer, ListAnswer, NumberAnswer, SiteRow } from './api.js';
import { clip, dataUrl, escape, messageKey, panelKey, siteKey, sparkline } from './render.js';

const site = { address: 'acme/docs', name: 'Docs', url: 'https://mettr.test/dash/acme/sites/docs' };

const row: SiteRow = {
    address: 'acme/docs',
    name: 'Docs & <more>',
    domains: ['docs.example'],
    online: 15,
    views: { value: 6532, baseline: 6800, change: -4 },
    visitors: 199,
    series: [12, 30, 8],
    url: site.url,
};

const number: NumberAnswer = {
    label: 'Sign-ups',
    site,
    refresh: 60,
    view: 'number',
    value: 42,
    baseline: 30,
    change: 40,
    unit: null,
    series: [1, null, 3],
};

describe('helpers', () => {
    it('escapes text for SVG', () => {
        expect(escape(`a&b<c>"d'`)).toBe('a&#38;b&#60;c&#62;&#34;d&#39;');
    });

    it('clips long text with an ellipsis', () => {
        expect(clip('laravelukraine', 13)).toBe('laravelukrai…');
        expect(clip('Docs', 13)).toBe('Docs');
    });

    it('wraps an SVG as a data URL', () => {
        expect(dataUrl('<svg/>')).toBe('data:image/svg+xml;charset=utf8,%3Csvg%2F%3E');
    });

    it('draws no sparkline under two points', () => {
        expect(sparkline([], '#fff', 0, 10)).toBe('');
        expect(sparkline([null, 4, null], '#fff', 0, 10)).toBe('');
    });

    it('draws a sparkline over the points it has, from the first to the last', () => {
        const svg = sparkline([null, 0, 10, null], '#fff', 100, 30);

        expect(svg).toContain('<polyline points="48.0,130.0 96.0,100.0"');
        expect(svg).toContain('<polygon points="48.0,130 48.0,130.0 96.0,100.0 96.0,130"');
    });
});

describe('siteKey', () => {
    it('shows the site, who is online, its views and their change', () => {
        const svg = siteKey(row);

        expect(svg).toMatch(/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" width="144" height="144"/);
        expect(svg).toContain('Docs &#38; &#60;more&#62;');
        expect(svg).toContain('>15</text>');
        expect(svg).toContain('6.5k views');
        expect(svg).toContain('>-4%</text>');
        expect(svg).toContain('#ff453a');
        expect(svg).toContain('<polyline');
    });

    it('goes grey when stale, and leaves out a change it has not', () => {
        const svg = siteKey({ ...row, views: { value: 3, baseline: null, change: null } }, true);

        expect(svg).not.toContain('%</text>');
        expect(svg).not.toContain('#30d158');
        expect(svg).not.toContain('#ff453a');
    });
});

describe('panelKey', () => {
    it('draws a tile: the value, its change up in green, the sparkline', () => {
        const svg = panelKey(number);

        expect(svg).toContain('Sign-ups');
        expect(svg).toContain('>42</text>');
        expect(svg).toContain('>+40%</text>');
        expect(svg).toContain('#30d158');
    });

    it('sizes the number by its length', () => {
        expect(panelKey({ ...number, value: 7 })).toContain('font-size="52"');
        expect(panelKey({ ...number, value: 12345 })).toContain('font-size="42"');
        expect(panelKey({ ...number, value: 1234, unit: 'ms' })).toContain('font-size="42"');
        expect(panelKey({ ...number, value: 123.4, unit: 'ms' })).toContain('font-size="32"');
    });

    it('draws a stale tile grey, without a change it has not', () => {
        const svg = panelKey({ ...number, change: null }, true);

        expect(svg).not.toContain('%</text>');
        expect(svg).toContain('fill="#8e8e93" text-anchor="start">42</text>');
    });

    const list: ListAnswer = {
        label: 'Sources',
        site,
        refresh: 300,
        view: 'list',
        unit: 'ms',
        rows: [
            { label: 'Google', value: 1200 },
            { label: 'news.ycombinator.com', value: 600 },
            { label: 'Direct', value: 0 },
            { label: 'Bing', value: 0 },
        ],
    };

    it('draws a list: three rows, each tinted by its share of the largest', () => {
        const svg = panelKey(list);

        expect(svg).toContain('>Google</text>');
        expect(svg).toContain('>news.yco…</text>');
        expect(svg).toContain('>1.2 s</text>');
        expect(svg).not.toContain('Bing');
        expect(svg).toContain('width="120.0"');
        expect(svg).toContain('width="60.0"');
        expect(svg).toContain('rgba(10,132,255,0.3)');
    });

    it('draws a stale list grey, and an empty one says so', () => {
        expect(panelKey(list, true)).toContain('rgba(142,142,147,0.3)');
        expect(panelKey({ ...list, rows: [] })).toContain('Nothing yet');
    });

    const chart: ChartAnswer = {
        label: 'Views',
        site,
        refresh: 60,
        view: 'chart',
        stacked: false,
        buckets: ['a', 'b', 'c'],
        series: [
            { label: 'Views', values: [2, null, 4] },
            { label: 'Comparison', values: [9, 9, 9] },
        ],
    };

    it('draws a chart as bars of its first series, with no total (a share does not add up)', () => {
        const svg = panelKey(chart);

        expect(svg.match(/<rect x=/g)).toHaveLength(2);
        expect(svg).toContain('#0a84ff');
        expect(svg).not.toContain('font-size="30"');
    });

    it('draws a stacked chart in its parts under the range\'s total', () => {
        const svg = panelKey({
            ...chart,
            stacked: true,
            series: [
                { label: 'desktop', total: 300, values: [1, 2, 3] },
                { label: 'phone', total: 120, values: [1, 0, 1] },
                { label: 'none', values: [0, 0, 0] },
            ],
        });

        expect(svg).toContain('>420</text>');
        expect(svg).toContain('#30d158');
        expect(svg.match(/<rect x=/g)).toHaveLength(5);
    });

    it('draws a stale chart grey, and a chart of many buckets without gaps', () => {
        expect(panelKey(chart, true)).toContain('fill="#8e8e93"/>');
        expect(panelKey({ ...chart, stacked: true, series: [{ label: 'a', total: 5, values: [1, 2, 2] }] }, true)).toContain(
            'fill="#8e8e93" text-anchor="start">5</text>',
        );
        const wide = panelKey({ ...chart, buckets: Array.from({ length: 60 }, String), series: [{ label: 'V', values: Array(60).fill(1) }] });
        expect(wide).toContain('width="2.4"');
        expect(panelKey({ ...chart, buckets: [] })).not.toContain('<rect x=');
    });
});

describe('messageKey', () => {
    it('wraps a message on words, three lines at most', () => {
        const svg = messageKey('mettr', 'Set a read token');

        expect(svg).toContain('>Set a read</text>');
        expect(svg).toContain('>token</text>');
        expect(messageKey('mettr', 'one two three four five six seven eight nine').match(/font-size="18"/g)).toHaveLength(3);
    });
});
