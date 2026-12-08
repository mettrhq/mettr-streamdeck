/**
 * The property inspector of both actions, over Stream Deck's WebSocket
 * (no UI library: only what this needs). The address and the read token
 * are global settings; the site, the panel and the range are the key's.
 * The lists of sites and panels come from the plugin, which holds the
 * token and reads mettr (the inspector never calls mettr itself).
 *
 * The page has, by id: url, token, site, and for a panel key panel;
 * period; status; and a link "make-token".
 */

type Settings = Record<string, string>;

type Item = { value: string; label: string };

type Inbound =
    | { event: 'didReceiveSettings'; payload: { settings: Settings } }
    | { event: 'didReceiveGlobalSettings'; payload: { settings: Settings } }
    | { event: 'sendToPropertyInspector'; payload: { event: string; items?: Item[]; error?: string } };

type ActionInfo = { action: string; context: string; payload: { settings: Settings } };

const DEFAULT_URL = 'https://mettr.app';

export class Inspector {
    private settings: Settings;
    private global: Settings = {};

    constructor(
        private readonly socket: Pick<WebSocket, 'send'>,
        private readonly uuid: string,
        private readonly info: ActionInfo,
        private readonly doc: Document,
    ) {
        this.settings = { ...info.payload.settings };
    }

    start(register: string): void {
        this.send({ event: register, uuid: this.uuid });
        this.send({ event: 'getGlobalSettings', context: this.uuid });
        this.fill('site', [], this.settings.site, 'Loading…');
        this.fill('panel', [], this.settings.panel, this.settings.site ? 'Loading…' : 'Pick a site first');
        this.select('period').value = this.settings.period ?? '';

        this.input('url').addEventListener('change', () => this.saveGlobal());
        this.input('token').addEventListener('change', () => this.saveGlobal());
        this.select('site').addEventListener('change', () => {
            this.save({ site: this.select('site').value, panel: '' });
            this.fill('panel', [], undefined, 'Loading…');
            this.ask('panels');
        });
        this.optional('panel')?.addEventListener('change', () => this.save({ panel: this.select('panel').value }));
        this.select('period').addEventListener('change', () => this.save({ period: this.select('period').value }));
        this.doc.getElementById('make-token')?.addEventListener('click', (event) => {
            event.preventDefault();
            this.send({ event: 'openUrl', payload: { url: `${this.url()}/settings/connected-apps` } });
        });
    }

    receive(message: Inbound): void {
        if (message.event === 'didReceiveGlobalSettings') {
            this.global = { ...message.payload.settings };
            this.input('url').value = this.global.url ?? '';
            this.input('token').value = this.global.token ?? '';
            this.ask('sites');
            this.ask('panels');
        } else if (message.event === 'didReceiveSettings') {
            this.settings = { ...message.payload.settings };
        } else if (message.event === 'sendToPropertyInspector') {
            const { event, items, error } = message.payload;
            const id = event === 'sites' ? 'site' : 'panel';
            this.status(error ?? '');
            this.fill(id, items ?? [], this.settings[id], error ? 'Not loaded' : 'None');
        }
    }

    /** Asks the plugin for the sites, or the picked site's panels. */
    private ask(event: 'sites' | 'panels'): void {
        if (event === 'panels' && (!this.optional('panel') || !this.settings.site)) {
            return;
        }
        this.send({
            event: 'sendToPlugin',
            action: this.info.action,
            context: this.uuid,
            payload: { event, site: this.settings.site ?? '' },
        });
    }

    private save(changes: Settings): void {
        this.settings = { ...this.settings, ...changes };
        this.send({ event: 'setSettings', context: this.uuid, payload: this.settings });
    }

    private saveGlobal(): void {
        this.global = { url: this.input('url').value.trim(), token: this.input('token').value.trim() };
        this.send({ event: 'setGlobalSettings', context: this.uuid, payload: this.global });
        this.ask('sites');
        this.ask('panels');
    }

    private url(): string {
        const url = (this.global.url ?? '').replace(/\/+$/, '');
        return /^https:\/\//.test(url) ? url : DEFAULT_URL;
    }

    /** A select's options, keeping the picked one only when the list has it. */
    private fill(id: string, items: Item[], picked: string | undefined, empty: string): void {
        const select = this.optional(id);
        if (!select) {
            return;
        }
        select.replaceChildren();
        const placeholder = this.doc.createElement('option');
        placeholder.value = '';
        placeholder.textContent = items.length > 0 ? 'Pick one' : empty;
        select.append(placeholder);
        for (const item of items) {
            const option = this.doc.createElement('option');
            option.value = item.value;
            option.textContent = item.label;
            select.append(option);
        }
        select.value = items.some((item) => item.value === picked) ? (picked as string) : '';
    }

    private status(text: string): void {
        const status = this.doc.getElementById('status');
        if (status) {
            status.textContent = text;
        }
    }

    private send(message: object): void {
        this.socket.send(JSON.stringify(message));
    }

    private input(id: string): HTMLInputElement {
        return this.doc.getElementById(id) as HTMLInputElement;
    }

    private select(id: string): HTMLSelectElement {
        return this.doc.getElementById(id) as HTMLSelectElement;
    }

    private optional(id: string): HTMLSelectElement | null {
        return this.doc.getElementById(id) as HTMLSelectElement | null;
    }
}

/** Stream Deck calls this once the page has loaded. */
export function connect(port: string, uuid: string, register: string, _info: string, actionInfo: string): Inspector {
    const socket = new WebSocket(`ws://127.0.0.1:${port}`);
    const inspector = new Inspector(socket, uuid, JSON.parse(actionInfo) as ActionInfo, document);
    socket.addEventListener('open', () => inspector.start(register));
    socket.addEventListener('message', (event) => inspector.receive(JSON.parse(String(event.data)) as Inbound));
    return inspector;
}

(globalThis as Record<string, unknown>).connectElgatoStreamDeckSocket = connect;
