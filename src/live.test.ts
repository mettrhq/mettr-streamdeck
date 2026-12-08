import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, type MettrApi } from './api.js';
import { type KeyHandle, LiveKeys, LONG_PRESS_MS, MIN_REFRESH_S, type Source } from './live.js';

type Settings = { site: string | undefined };
type Answer = { value: number; url: string; refresh: number };

function key(id = 'k1') {
    return {
        id,
        setImage: vi.fn<KeyHandle['setImage']>(async () => {}),
        showOk: vi.fn<KeyHandle['showOk']>(async () => {}),
        showAlert: vi.fn<KeyHandle['showAlert']>(async () => {}),
    };
}

/** The SVG behind the last image a key was given. */
function drawn(handle: ReturnType<typeof key>): string {
    const image = handle.setImage.mock.calls.at(-1)![0];
    return decodeURIComponent(image.replace('data:image/svg+xml;charset=utf8,', ''));
}

function setup(global: unknown = { url: 'https://mettr.test', token: 'mt_read_x' }) {
    const load = vi.fn<(api: MettrApi, settings: Settings) => Promise<Answer>>(async () => ({
        value: 42,
        url: 'https://mettr.test/dash/acme/sites/docs',
        refresh: 300,
    }));
    const source: Source<Settings, Answer> = {
        title: 'mettr',
        settings: (raw) => ({ site: (raw as Settings | undefined)?.site }),
        missing: (settings) => (settings.site === undefined ? 'Pick a site' : null),
        load,
        draw: (answer, stale) => `<svg>${stale ? 'stale ' : ''}${answer.value}</svg>`,
        url: (answer) => answer.url,
        refresh: (answer) => answer.refresh,
    };
    let now = 1000;
    const deps = {
        global: vi.fn(async () => global),
        openUrl: vi.fn(async () => {}),
        now: () => now,
    };
    const keys = new LiveKeys(source, deps);

    return { keys, load, deps, advance: (ms: number) => (now += ms) };
}

beforeEach(() => {
    vi.useFakeTimers();
});

afterEach(() => {
    vi.useRealTimers();
});

describe('LiveKeys', () => {
    it('draws a key when it appears, and again when its answer says', async () => {
        const { keys, load } = setup();
        const handle = key();

        await keys.appear(handle, { site: 'acme/docs' });

        expect(drawn(handle)).toBe('<svg>42</svg>');
        expect(load.mock.calls[0]![1]).toEqual({ site: 'acme/docs' });

        await vi.advanceTimersByTimeAsync(299_000);
        expect(load).toHaveBeenCalledTimes(1);
        await vi.advanceTimersByTimeAsync(1000);
        expect(load).toHaveBeenCalledTimes(2);
    });

    it('never asks more often than a minute', async () => {
        const { keys, load } = setup();
        load.mockResolvedValue({ value: 1, url: 'u', refresh: 5 });

        await keys.appear(key(), { site: 'acme/docs' });
        await vi.advanceTimersByTimeAsync(MIN_REFRESH_S * 1000 - 1);

        expect(load).toHaveBeenCalledTimes(1);
    });

    it('says what is missing before reading anything', async () => {
        const noToken = setup({ url: 'https://mettr.test' });
        const first = key();
        await noToken.keys.appear(first, { site: 'acme/docs' });
        expect(drawn(first)).toContain('Set a read');
        expect(noToken.load).not.toHaveBeenCalled();

        const noSite = setup();
        const second = key();
        await noSite.keys.appear(second, {});
        expect(drawn(second)).toContain('Pick a site');
    });

    it('keeps the last numbers grey when mettr cannot be reached, and tries again in a minute', async () => {
        const { keys, load } = setup();
        const handle = key();
        await keys.appear(handle, { site: 'acme/docs' });

        load.mockRejectedValueOnce(new ApiError(0, 'Offline'));
        expect(await keys.refresh('k1')).toBe(false);
        expect(drawn(handle)).toBe('<svg>stale 42</svg>');

        await vi.advanceTimersByTimeAsync(MIN_REFRESH_S * 1000);
        expect(load).toHaveBeenCalledTimes(3);
        expect(drawn(handle)).toBe('<svg>42</svg>');
    });

    it('says why when it never had numbers', async () => {
        const { keys, load } = setup();
        const refused = key('a');
        load.mockRejectedValueOnce(ApiError.of(401));
        await keys.appear(refused, { site: 'acme/docs' });
        expect(drawn(refused)).toContain('Token');

        const broken = key('b');
        load.mockRejectedValueOnce(new SyntaxError('Unexpected token'));
        await keys.appear(broken, { site: 'acme/docs' });
        expect(drawn(broken)).toContain('Failed');
    });

    it('drops an answer that comes back after the key went or read again', async () => {
        const { keys, load } = setup();
        const handle = key();
        let release!: (answer: Answer) => void;
        load.mockImplementationOnce(() => new Promise((resolve) => (release = resolve)));

        const first = keys.appear(handle, { site: 'acme/docs' });
        await vi.advanceTimersByTimeAsync(0);
        keys.disappear('k1');
        release({ value: 1, url: 'u', refresh: 60 });

        expect(await first).toBeUndefined();
        expect(handle.setImage).not.toHaveBeenCalled();
    });

    it('drops a failure that comes back after the key read again', async () => {
        const { keys, load } = setup();
        const handle = key();
        let fail!: (error: Error) => void;
        load.mockImplementationOnce(() => new Promise((_, reject) => (fail = reject)));

        const first = keys.appear(handle, { site: 'acme/docs' });
        await vi.advanceTimersByTimeAsync(0);
        await keys.refresh('k1');
        fail(new ApiError(0, 'Offline'));
        await first;

        expect(drawn(handle)).toBe('<svg>42</svg>');
    });

    it('reads a key again with new settings, forgetting the old answer', async () => {
        const { keys, load } = setup();
        const handle = key();
        await keys.appear(handle, { site: 'acme/docs' });

        load.mockRejectedValueOnce(new ApiError(404, 'Not found'));
        await keys.changed(handle, { site: 'acme/shop' });

        expect(load.mock.calls[1]![1]).toEqual({ site: 'acme/shop' });
        expect(drawn(handle)).toContain('Not found');
    });

    it('takes new settings for a key it does not know as it appearing', async () => {
        const { keys } = setup();
        const handle = key();

        await keys.changed(handle, { site: 'acme/docs' });

        expect(drawn(handle)).toBe('<svg>42</svg>');
    });

    it('refreshes on a press, telling how it went', async () => {
        const { keys, load } = setup();
        const handle = key();
        await keys.appear(handle, { site: 'acme/docs' });

        keys.down('k1');
        await keys.up('k1');
        expect(load).toHaveBeenCalledTimes(2);
        expect(handle.showOk).toHaveBeenCalledOnce();

        load.mockRejectedValueOnce(new ApiError(0, 'Offline'));
        await keys.up('k1');
        expect(handle.showAlert).toHaveBeenCalledOnce();
    });

    it('opens the dashboard on a long press', async () => {
        const { keys, load, deps, advance } = setup();
        await keys.appear(key(), { site: 'acme/docs' });

        keys.down('k1');
        advance(LONG_PRESS_MS);
        await keys.up('k1');

        expect(deps.openUrl).toHaveBeenCalledWith('https://mettr.test/dash/acme/sites/docs');
        expect(load).toHaveBeenCalledTimes(1);
    });

    it('refreshes on a long press while it has nothing to open', async () => {
        const { keys, deps, advance } = setup({ url: 'https://mettr.test' });
        const handle = key();
        await keys.appear(handle, { site: 'acme/docs' });

        keys.down('k1');
        advance(LONG_PRESS_MS);
        await keys.up('k1');

        expect(deps.openUrl).not.toHaveBeenCalled();
        expect(handle.showAlert).toHaveBeenCalledOnce();
    });

    it('reads every key again at once', async () => {
        const { keys, load } = setup();
        await keys.appear(key('a'), { site: 'acme/docs' });
        await keys.appear(key('b'), { site: 'acme/shop' });

        await keys.refreshAll();

        expect(load).toHaveBeenCalledTimes(4);
    });

    it('ignores keys it does not know', async () => {
        const { keys, load } = setup();

        keys.down('nope');
        await keys.up('nope');
        keys.disappear('nope');

        expect(await keys.refresh('nope')).toBe(false);
        expect(load).not.toHaveBeenCalled();
    });

    it('stops reading a key that went', async () => {
        const { keys, load } = setup();
        await keys.appear(key(), { site: 'acme/docs' });

        keys.disappear('k1');
        await vi.advanceTimersByTimeAsync(3_600_000);

        expect(load).toHaveBeenCalledTimes(1);
    });

    it('tells time by the clock by default', async () => {
        const { load } = setup();
        const handle = key();
        const keys = new LiveKeys(
            {
                title: 'mettr',
                settings: () => ({ site: 'a/b' }),
                missing: () => null,
                load,
                draw: () => '<svg/>',
                url: () => 'u',
                refresh: () => 60,
            },
            { global: async () => ({ token: 't' }), openUrl: async () => {} },
        );
        await keys.appear(handle, {});

        keys.down('k1');
        await keys.up('k1');

        expect(handle.showOk).toHaveBeenCalledOnce();
    });
});
