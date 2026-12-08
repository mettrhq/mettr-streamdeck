import { describe, expect, it, vi } from 'vitest';
import { answerInspector } from './inspector.js';

const global = { url: 'https://mettr.test', token: 'mt_read_x' };

function answering(body: unknown, status = 200) {
    return vi.fn<typeof fetch>(async () => new Response(JSON.stringify(body), { status }));
}

describe('answerInspector', () => {
    it('ignores what it is not asked', async () => {
        expect(await answerInspector({ event: 'other' }, global)).toBeNull();
        expect(await answerInspector(null, global)).toBeNull();
    });

    it('asks for a token first', async () => {
        expect(await answerInspector({ event: 'sites' }, {})).toEqual({ event: 'sites', error: 'Set a read token first' });
    });

    it('lists the sites the token reads, by address, named with their domain', async () => {
        const fetcher = answering({
            sites: [
                { address: 'acme/docs', name: 'Docs', domains: ['docs.example'], team: 'Acme' },
                { address: 'acme/app', name: 'App', domains: [], team: 'Acme' },
            ],
        });

        expect(await answerInspector({ event: 'sites' }, global, fetcher)).toEqual({
            event: 'sites',
            items: [
                { value: 'acme/docs', label: 'Docs (docs.example)' },
                { value: 'acme/app', label: 'App (acme/app)' },
            ],
        });
    });

    it('lists a site\'s panels, none for no site', async () => {
        const fetcher = answering({ panels: [{ id: 'views', label: 'Views', kind: 'total', view: 'number' }] });

        expect(await answerInspector({ event: 'panels', site: 'acme/docs' }, global, fetcher)).toEqual({
            event: 'panels',
            items: [{ value: 'views', label: 'Views' }],
        });
        expect(fetcher.mock.calls[0]![0]).toBe('https://mettr.test/api/v1/sites/acme/docs/panels');
        expect(await answerInspector({ event: 'panels', site: 5 }, global, fetcher)).toEqual({ event: 'panels', items: [] });
    });

    it('says why a list failed', async () => {
        expect(await answerInspector({ event: 'sites' }, global, answering({}, 401))).toEqual({ event: 'sites', error: 'Token refused' });
        expect(await answerInspector({ event: 'sites' }, global, answering({ sites: 5 }))).toEqual({ event: 'sites', error: 'Failed' });
    });
});
