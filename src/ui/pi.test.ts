// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { connect, Inspector } from './pi.js';

const PAGE = `
    <select id="site"></select>
    <select id="panel"></select>
    <select id="period"><option value="">Own</option><option value="1h">1h</option></select>
    <div id="status"></div>
    <input id="url" /><input id="token" />
    <a id="make-token" href="#">Make</a>`;

function setup(settings: Record<string, string> = {}, page = PAGE) {
    document.body.innerHTML = page;
    const send = vi.fn<(data: string) => void>();
    const inspector = new Inspector({ send }, 'ctx', { action: 'app.mettr.streamdeck.panel', context: 'ctx', payload: { settings } }, document);
    inspector.start('registerPropertyInspector');
    const sent = () => send.mock.calls.map(([data]) => JSON.parse(data) as Record<string, unknown>);
    return { inspector, send, sent };
}

function el<T extends HTMLElement>(id: string): T {
    return document.getElementById(id) as T;
}

function options(id: string): string[] {
    return [...el<HTMLSelectElement>(id).options].map((option) => option.textContent ?? '');
}

function change(id: string, value: string): void {
    const field = el<HTMLInputElement | HTMLSelectElement>(id);
    field.value = value;
    field.dispatchEvent(new Event('change'));
}

beforeEach(() => {
    document.body.innerHTML = '';
});

describe('Inspector', () => {
    it('registers, asks for the global settings and fills in what the key has', () => {
        const { sent } = setup({ site: 'acme/docs', period: '1h' });

        expect(sent().slice(0, 2)).toEqual([
            { event: 'registerPropertyInspector', uuid: 'ctx' },
            { event: 'getGlobalSettings', context: 'ctx' },
        ]);
        expect(options('site')).toEqual(['Loading…']);
        expect(options('panel')).toEqual(['Loading…']);
        expect(el<HTMLSelectElement>('period').value).toBe('1h');
    });

    it('asks for a site before its panels', () => {
        setup();

        expect(options('panel')).toEqual(['Pick a site first']);
    });

    it('shows the address and token, then asks the plugin for the sites and the site\'s panels', () => {
        const { inspector, sent } = setup({ site: 'acme/docs' });

        inspector.receive({ event: 'didReceiveGlobalSettings', payload: { settings: { url: 'https://mettr.test', token: 'mt_read_x' } } });

        expect(el<HTMLInputElement>('url').value).toBe('https://mettr.test');
        expect(el<HTMLInputElement>('token').value).toBe('mt_read_x');
        expect(sent().slice(2)).toEqual([
            { event: 'sendToPlugin', action: 'app.mettr.streamdeck.panel', context: 'ctx', payload: { event: 'sites', site: 'acme/docs' } },
            { event: 'sendToPlugin', action: 'app.mettr.streamdeck.panel', context: 'ctx', payload: { event: 'panels', site: 'acme/docs' } },
        ]);
    });

    it('leaves the fields empty with no global settings yet', () => {
        const { inspector } = setup();

        inspector.receive({ event: 'didReceiveGlobalSettings', payload: { settings: {} } });

        expect(el<HTMLInputElement>('url').value).toBe('');
        expect(el<HTMLInputElement>('token').value).toBe('');
    });

    it('fills the lists the plugin sends, keeping the picked one', () => {
        const { inspector } = setup({ site: 'acme/docs', panel: 'gone' });

        inspector.receive({ event: 'sendToPropertyInspector', payload: { event: 'sites', items: [{ value: 'acme/docs', label: 'Docs' }] } });
        inspector.receive({ event: 'sendToPropertyInspector', payload: { event: 'panels', items: [{ value: 'views', label: 'Views' }] } });

        expect(options('site')).toEqual(['Pick one', 'Docs']);
        expect(el<HTMLSelectElement>('site').value).toBe('acme/docs');
        expect(el<HTMLSelectElement>('panel').value).toBe('');
    });

    it('says why a list failed, and an empty one is none', () => {
        const { inspector } = setup();

        inspector.receive({ event: 'sendToPropertyInspector', payload: { event: 'sites', error: 'Token refused' } });
        expect(el('status').textContent).toBe('Token refused');
        expect(options('site')).toEqual(['Not loaded']);

        inspector.receive({ event: 'sendToPropertyInspector', payload: { event: 'sites', items: [] } });
        expect(el('status').textContent).toBe('');
        expect(options('site')).toEqual(['None']);

        inspector.receive({ event: 'sendToPropertyInspector', payload: { event: 'sites' } });
        expect(options('site')).toEqual(['None']);
    });

    it('saves a site, clearing the panel and asking for the site\'s', () => {
        const { inspector, sent } = setup({ site: 'acme/docs', panel: 'views' });
        inspector.receive({
            event: 'sendToPropertyInspector',
            payload: { event: 'sites', items: [{ value: 'acme/docs', label: 'Docs' }, { value: 'acme/shop', label: 'Shop' }] },
        });

        change('site', 'acme/shop');

        expect(sent().slice(-2)).toEqual([
            { event: 'setSettings', context: 'ctx', payload: { site: 'acme/shop', panel: '' } },
            { event: 'sendToPlugin', action: 'app.mettr.streamdeck.panel', context: 'ctx', payload: { event: 'panels', site: 'acme/shop' } },
        ]);
        expect(options('panel')).toEqual(['Loading…']);
    });

    it('saves a panel and a range', () => {
        const { inspector, sent } = setup({ site: 'acme/docs' });
        inspector.receive({ event: 'sendToPropertyInspector', payload: { event: 'panels', items: [{ value: 'views', label: 'Views' }] } });

        change('panel', 'views');
        change('period', '1h');

        expect(sent().slice(-2)).toEqual([
            { event: 'setSettings', context: 'ctx', payload: { site: 'acme/docs', panel: 'views' } },
            { event: 'setSettings', context: 'ctx', payload: { site: 'acme/docs', panel: 'views', period: '1h' } },
        ]);
    });

    it('ignores events it has no use for', () => {
        const { inspector, sent } = setup();
        const before = sent().length;

        inspector.receive({ event: 'didReceiveResources' } as never);

        expect(sent()).toHaveLength(before);
    });

    it('takes settings the plugin changed', () => {
        const { inspector, sent } = setup();

        inspector.receive({ event: 'didReceiveSettings', payload: { settings: { site: 'acme/shop' } } });
        change('period', '1h');

        expect(sent().at(-1)).toEqual({ event: 'setSettings', context: 'ctx', payload: { site: 'acme/shop', period: '1h' } });
    });

    it('saves the address and the token for every key, then lists again', () => {
        const { sent } = setup({ site: 'acme/docs' });
        el<HTMLInputElement>('url').value = ' https://mettr.test ';

        change('token', ' mt_read_y ');

        expect(sent().slice(-3)).toEqual([
            { event: 'setGlobalSettings', context: 'ctx', payload: { url: 'https://mettr.test', token: 'mt_read_y' } },
            expect.objectContaining({ payload: { event: 'sites', site: 'acme/docs' } }),
            expect.objectContaining({ payload: { event: 'panels', site: 'acme/docs' } }),
        ]);

        change('url', 'https://other.test');
        expect(sent().at(-3)).toEqual({ event: 'setGlobalSettings', context: 'ctx', payload: { url: 'https://other.test', token: 'mt_read_y' } });
    });

    it('opens the page that makes a read token, at the address set or mettr.app', () => {
        const { inspector, sent } = setup();

        el('make-token').click();
        expect(sent().at(-1)).toEqual({ event: 'openUrl', payload: { url: 'https://mettr.app/settings/connected-apps' } });

        inspector.receive({ event: 'didReceiveGlobalSettings', payload: { settings: { url: 'https://mettr.test/' } } });
        el('make-token').click();
        expect(sent().at(-1)).toEqual({ event: 'openUrl', payload: { url: 'https://mettr.test/settings/connected-apps' } });

        inspector.receive({ event: 'didReceiveGlobalSettings', payload: { settings: { url: 'http://plain.test' } } });
        el('make-token').click();
        expect(sent().at(-1)).toEqual({ event: 'openUrl', payload: { url: 'https://mettr.app/settings/connected-apps' } });
    });

    it('works on a site key\'s page, which has no panel, link or status', () => {
        const page = `<select id="site"></select><select id="period"><option value=""></option></select><input id="url" /><input id="token" />`;
        const { inspector, sent } = setup({ site: 'acme/docs' }, page);

        inspector.receive({ event: 'didReceiveGlobalSettings', payload: { settings: {} } });
        inspector.receive({ event: 'sendToPropertyInspector', payload: { event: 'panels', error: 'Not found' } });

        expect(sent().filter((message) => message.event === 'sendToPlugin')).toHaveLength(1);
    });
});

describe('connect', () => {
    it('is what Stream Deck calls, and talks over its socket', () => {
        document.body.innerHTML = PAGE;
        const sockets: FakeSocket[] = [];
        class FakeSocket extends EventTarget {
            send = vi.fn();
            constructor(readonly url: string) {
                super();
                sockets.push(this);
            }
        }
        vi.stubGlobal('WebSocket', FakeSocket);

        expect((globalThis as Record<string, unknown>).connectElgatoStreamDeckSocket).toBe(connect);
        connect('28196', 'ctx', 'registerPropertyInspector', '{}', JSON.stringify({ action: 'a', context: 'ctx', payload: { settings: {} } }));
        const socket = sockets[0]!;
        socket.dispatchEvent(new Event('open'));
        socket.dispatchEvent(Object.assign(new Event('message'), { data: JSON.stringify({ event: 'didReceiveGlobalSettings', payload: { settings: { token: 't' } } }) }));

        expect(socket.url).toBe('ws://127.0.0.1:28196');
        expect(JSON.parse(socket.send.mock.calls[0]![0] as string)).toEqual({ event: 'registerPropertyInspector', uuid: 'ctx' });
        expect(el<HTMLInputElement>('token').value).toBe('t');
        vi.unstubAllGlobals();
    });
});
