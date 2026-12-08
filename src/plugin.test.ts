import { describe, expect, it, vi } from 'vitest';

const registered: { manifestId: string; refreshAll: () => Promise<void> }[] = [];
let globalListener: (() => void) | undefined;

const streamDeck = {
    logger: { setLevel: vi.fn() },
    settings: {
        getGlobalSettings: vi.fn(async () => ({ token: 't' })),
        onDidReceiveGlobalSettings: vi.fn((listener: () => void) => {
            globalListener = listener;
        }),
    },
    system: { openUrl: vi.fn(async () => {}) },
    actions: { registerAction: vi.fn((action: (typeof registered)[number]) => registered.push(action)) },
    connect: vi.fn(async () => {}),
};

vi.mock('@elgato/streamdeck', () => ({ default: streamDeck, SingletonAction: class {} }));
vi.mock('./actions/live-action.js', () => ({
    LiveAction: class {
        refreshAll = vi.fn(async () => {});
        constructor(
            readonly manifestId: string,
            _source: unknown,
            readonly deps: { global: () => Promise<unknown>; openUrl: (url: string) => Promise<void> },
        ) {}
    },
}));

describe('the plugin', () => {
    it('registers both actions, reads every key again on new global settings, and connects', async () => {
        await import('./plugin.js');

        expect(streamDeck.logger.setLevel).toHaveBeenCalledWith('info');
        expect(registered.map((action) => action.manifestId)).toEqual(['app.mettr.streamdeck.site', 'app.mettr.streamdeck.panel']);
        expect(streamDeck.connect).toHaveBeenCalledOnce();

        globalListener!();
        registered.forEach((action) => expect(action.refreshAll).toHaveBeenCalledOnce());

        const { deps } = registered[0] as unknown as { deps: { global: () => Promise<unknown>; openUrl: (url: string) => Promise<void> } };
        expect(await deps.global()).toEqual({ token: 't' });
        await deps.openUrl('https://mettr.test');
        expect(streamDeck.system.openUrl).toHaveBeenCalledWith('https://mettr.test');
    });
});
