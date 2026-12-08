import { describe, expect, it, vi } from 'vitest';
import { ApiError, MettrApi } from './api.js';

function answering(status: number, body: unknown = {}) {
    return vi.fn<typeof fetch>(async () => new Response(JSON.stringify(body), { status }));
}

describe('MettrApi', () => {
    it('reads with the token as a bearer, never in the address', async () => {
        const fetcher = answering(200, { sites: [] });
        await new MettrApi('https://mettr.test', 'mt_read_x', fetcher).sites();

        const [url, init] = fetcher.mock.calls[0]!;
        expect(url).toBe('https://mettr.test/api/v1/sites');
        expect(init?.headers).toEqual({ Authorization: 'Bearer mt_read_x', Accept: 'application/json' });
        expect(init?.signal).toBeInstanceOf(AbortSignal);
    });

    it('names a site by its address, each part encoded', async () => {
        const fetcher = answering(200, { panels: [] });
        const api = new MettrApi('https://mettr.test', 't', fetcher);

        await api.panels('acme/docs');
        await api.panel('acme/docs', 'p 12', '1h');
        await api.panel('docs.example', 'views');
        await api.sitesWidget(['acme/docs'], '24h');

        expect(fetcher.mock.calls.map(([url]) => url)).toEqual([
            'https://mettr.test/api/v1/sites/acme/docs/panels',
            'https://mettr.test/api/v1/sites/acme/docs/panels/p%2012?period=1h',
            'https://mettr.test/api/v1/sites/docs.example/panels/views',
            'https://mettr.test/api/v1/widgets/sites?sites=acme%2Fdocs&period=24h',
        ]);
    });

    it('returns the answer', async () => {
        const api = new MettrApi('https://mettr.test', 't', answering(200, { sites: [{ address: 'a/b' }] }));

        expect(await api.sites()).toEqual({ sites: [{ address: 'a/b' }] });
    });

    it.each([
        [401, 'Token refused'],
        [404, 'Not found'],
        [422, 'Not readable'],
        [429, 'Slow down'],
        [500, 'Error 500'],
    ])('says why a %s failed', async (status, message) => {
        const api = new MettrApi('https://mettr.test', 't', answering(status));

        await expect(api.sites()).rejects.toEqual(new ApiError(status, message));
    });

    it('is offline when nothing answers', async () => {
        const api = new MettrApi('https://mettr.test', 't', vi.fn<typeof fetch>(async () => Promise.reject(new TypeError('fetch failed'))));

        await expect(api.sites()).rejects.toMatchObject({ status: 0, message: 'Offline' });
    });

    it('reads with the global fetch by default', async () => {
        const fetcher = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{"sites":[]}'));

        await new MettrApi('https://mettr.test', 't').sites();

        expect(fetcher).toHaveBeenCalledOnce();
        fetcher.mockRestore();
    });
});
