import { beforeEach, describe, expect, it, vi } from 'vitest';

const sendToPropertyInspector = vi.fn(async () => {});

vi.mock('@elgato/streamdeck', () => ({
    default: { ui: { sendToPropertyInspector } },
    SingletonAction: class {},
}));

const { LiveAction } = await import('./live-action.js');
const { siteSource } = await import('../sources.js');

function keyAction(id = 'k1', isKey = true) {
    return {
        id,
        isKey: () => isKey,
        setImage: vi.fn(async () => {}),
        showOk: vi.fn(async () => {}),
        showAlert: vi.fn(async () => {}),
    };
}

function setup() {
    const fetcher = vi.fn<typeof fetch>(
        async () =>
            new Response(
                JSON.stringify({
                    view: 'sites',
                    refresh: 300,
                    rows: [
                        {
                            address: 'acme/docs',
                            name: 'Docs',
                            domains: [],
                            online: 1,
                            views: { value: 2, baseline: null, change: null },
                            visitors: 1,
                            series: [],
                            url: 'https://mettr.test/dash/acme/sites/docs',
                        },
                    ],
                }),
            ),
    );
    const deps = {
        global: vi.fn(async () => ({ url: 'https://mettr.test', token: 'mt_read_x' })),
        openUrl: vi.fn(async () => {}),
        fetcher,
    };
    return { action: new LiveAction('app.mettr.streamdeck.site', siteSource, deps), deps, fetcher };
}

/* The events the SDK would pass, as much of them as the action reads. */
const ev = (value: object) => value as never;

beforeEach(() => {
    sendToPropertyInspector.mockClear();
});

describe('LiveAction', () => {
    it('names its action in the manifest', () => {
        expect(setup().action.manifestId).toBe('app.mettr.streamdeck.site');
    });

    it('draws a key as it appears and when its settings change', async () => {
        const { action, fetcher } = setup();
        const key = keyAction();

        await action.onWillAppear(ev({ action: key, payload: { settings: { site: 'acme/docs' } } }));
        await action.onDidReceiveSettings(ev({ action: key, payload: { settings: { site: 'acme/docs', period: '7d' } } }));

        expect(key.setImage).toHaveBeenCalledTimes(2);
        expect(fetcher.mock.calls[1]![0]).toContain('period=7d');
        action.onWillDisappear(ev({ action: { id: 'k1' } }));
    });

    it('leaves a dial or a touch strip alone', async () => {
        const { action, fetcher } = setup();
        const dial = keyAction('d1', false);

        await action.onWillAppear(ev({ action: dial, payload: { settings: {} } }));
        await action.onDidReceiveSettings(ev({ action: dial, payload: { settings: {} } }));

        expect(fetcher).not.toHaveBeenCalled();
    });

    it('refreshes on a press, and opens the dashboard on a long one', async () => {
        vi.useFakeTimers();
        const { action, deps } = setup();
        const key = keyAction();
        await action.onWillAppear(ev({ action: key, payload: { settings: { site: 'acme/docs' } } }));

        action.onKeyDown(ev({ action: key }));
        await action.onKeyUp(ev({ action: key }));
        expect(key.showOk).toHaveBeenCalledOnce();

        deps.fetcher.mockResolvedValueOnce(new Response('{}', { status: 500 }));
        await action.onKeyUp(ev({ action: key }));
        expect(key.showAlert).toHaveBeenCalledOnce();

        action.onKeyDown(ev({ action: key }));
        vi.advanceTimersByTime(600);
        await action.onKeyUp(ev({ action: key }));
        expect(deps.openUrl).toHaveBeenCalledWith('https://mettr.test/dash/acme/sites/docs');

        await action.refreshAll();
        action.onWillDisappear(ev({ action: { id: 'k1' } }));
        vi.useRealTimers();
    });

    it('answers the property inspector, and nothing it does not ask', async () => {
        const { action, fetcher } = setup();
        fetcher.mockResolvedValueOnce(new Response(JSON.stringify({ sites: [{ address: 'acme/docs', name: 'Docs', domains: [], team: 'Acme' }] })));

        await action.onSendToPlugin(ev({ payload: { event: 'sites' } }));
        await action.onSendToPlugin(ev({ payload: { event: 'other' } }));

        expect(sendToPropertyInspector).toHaveBeenCalledExactlyOnceWith({
            event: 'sites',
            items: [{ value: 'acme/docs', label: 'Docs (acme/docs)' }],
        });
    });
});
