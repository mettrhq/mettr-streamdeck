/**
 * Keeps each visible key up to date, apart from the Stream Deck SDK so it
 * can be tested alone: a key is drawn when it appears and again when its
 * answer says it is worth asking (never more often than a minute), a press
 * asks at once, a long press opens the site's dashboard. When mettr cannot
 * be reached the last numbers stay, greyed out.
 */
import { ApiError, MettrApi } from './api.js';
import { dataUrl, messageKey } from './render.js';
import { readGlobal } from './settings.js';

/** A press held this long opens the dashboard instead of refreshing. */
export const LONG_PRESS_MS = 500;

/** The floor between two reads of a key, and the wait after a failure. */
export const MIN_REFRESH_S = 60;

export type KeyHandle = {
    id: string;
    setImage(image: string): Promise<void>;
    showOk(): Promise<void>;
    showAlert(): Promise<void>;
};

/** What a kind of key reads and how it draws it. */
export type Source<S, A> = {
    /** The key's heading when it has a message instead of numbers. */
    title: string;
    settings(raw: unknown): S;
    /** What is missing before the key can read anything, or null. */
    missing(settings: S): string | null;
    load(api: MettrApi, settings: S): Promise<A>;
    draw(answer: A, stale: boolean): string;
    url(answer: A): string;
    /** Seconds until the answer is worth asking again. */
    refresh(answer: A): number;
};

export type Deps = {
    global(): Promise<unknown>;
    openUrl(url: string): Promise<void>;
    fetcher?: typeof fetch;
    now?: () => number;
};

type Key<S, A> = {
    handle: KeyHandle;
    settings: S;
    answer?: A;
    timer?: ReturnType<typeof setTimeout>;
    downAt?: number;
    /** Bumped by every read, so an answer that comes back late is dropped. */
    generation: number;
};

export class LiveKeys<S, A> {
    private readonly keys = new Map<string, Key<S, A>>();

    constructor(
        private readonly source: Source<S, A>,
        private readonly deps: Deps,
    ) {}

    async appear(handle: KeyHandle, raw: unknown): Promise<void> {
        this.keys.set(handle.id, { handle, settings: this.source.settings(raw), generation: 0 });
        await this.refresh(handle.id);
    }

    disappear(id: string): void {
        const key = this.keys.get(id);
        clearTimeout(key?.timer);
        this.keys.delete(id);
    }

    /** New settings from the property inspector: the old answer is another site's. */
    async changed(handle: KeyHandle, raw: unknown): Promise<void> {
        const key = this.keys.get(handle.id);
        if (!key) {
            return this.appear(handle, raw);
        }
        key.handle = handle;
        key.settings = this.source.settings(raw);
        delete key.answer;
        await this.refresh(handle.id);
    }

    down(id: string): void {
        const key = this.keys.get(id);
        if (key) {
            key.downAt = this.now();
        }
    }

    async up(id: string): Promise<void> {
        const key = this.keys.get(id);
        if (!key) {
            return;
        }
        const held = this.now() - (key.downAt ?? this.now());
        delete key.downAt;

        if (held >= LONG_PRESS_MS && key.answer !== undefined) {
            await this.deps.openUrl(this.source.url(key.answer));
            return;
        }

        const ok = await this.refresh(id);
        await (ok ? key.handle.showOk() : key.handle.showAlert());
    }

    /** Every key again, as when the address or the token changed. */
    async refreshAll(): Promise<void> {
        await Promise.all([...this.keys.keys()].map((id) => this.refresh(id)));
    }

    /** Reads and draws one key; true when the numbers are fresh. */
    async refresh(id: string): Promise<boolean> {
        const key = this.keys.get(id);
        if (!key) {
            return false;
        }
        clearTimeout(key.timer);
        const generation = ++key.generation;
        const current = () => this.keys.get(id) === key && key.generation === generation;

        const { url, token } = readGlobal(await this.deps.global());
        const missing = token === undefined ? 'Set a read token' : this.source.missing(key.settings);
        if (missing !== null) {
            await key.handle.setImage(dataUrl(messageKey(this.source.title, missing)));
            return false;
        }

        let seconds = MIN_REFRESH_S;
        let ok = false;
        try {
            const answer = await this.source.load(new MettrApi(url, token!, this.deps.fetcher), key.settings);
            if (!current()) {
                return false;
            }
            key.answer = answer;
            seconds = Math.max(MIN_REFRESH_S, this.source.refresh(answer));
            await key.handle.setImage(dataUrl(this.source.draw(answer, false)));
            ok = true;
        } catch (error) {
            if (!current()) {
                return false;
            }
            const image =
                key.answer !== undefined
                    ? this.source.draw(key.answer, true)
                    : messageKey(this.source.title, error instanceof ApiError ? error.message : 'Failed');
            await key.handle.setImage(dataUrl(image));
        }

        key.timer = setTimeout(() => void this.refresh(id), seconds * 1000);
        return ok;
    }

    private now(): number {
        return (this.deps.now ?? Date.now)();
    }
}
