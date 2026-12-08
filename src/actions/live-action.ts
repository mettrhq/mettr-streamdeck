/**
 * A Stream Deck action whose keys LiveKeys keeps up to date: it only passes
 * the SDK's events on, and answers the property inspector's questions.
 */
import streamDeck, {
    type DidReceiveSettingsEvent,
    type KeyDownEvent,
    type KeyUpEvent,
    SingletonAction,
    type WillAppearEvent,
    type WillDisappearEvent,
} from '@elgato/streamdeck';
import { answerInspector } from '../inspector.js';
import { type Deps, type KeyHandle, LiveKeys, type Source } from '../live.js';

type SendToPluginEvent = Parameters<NonNullable<SingletonAction['onSendToPlugin']>>[0];

function handle(action: KeyDownEvent['action']): KeyHandle {
    return {
        id: action.id,
        setImage: (image) => action.setImage(image),
        showOk: () => action.showOk(),
        showAlert: () => action.showAlert(),
    };
}

export class LiveAction<S, A> extends SingletonAction {
    override readonly manifestId: string;
    private readonly keys: LiveKeys<S, A>;

    constructor(
        manifestId: string,
        source: Source<S, A>,
        private readonly deps: Deps,
    ) {
        super();
        this.manifestId = manifestId;
        this.keys = new LiveKeys(source, deps);
    }

    override async onWillAppear(ev: WillAppearEvent): Promise<void> {
        if (ev.action.isKey()) {
            await this.keys.appear(handle(ev.action), ev.payload.settings);
        }
    }

    override onWillDisappear(ev: WillDisappearEvent): void {
        this.keys.disappear(ev.action.id);
    }

    override async onDidReceiveSettings(ev: DidReceiveSettingsEvent): Promise<void> {
        if (ev.action.isKey()) {
            await this.keys.changed(handle(ev.action), ev.payload.settings);
        }
    }

    override onKeyDown(ev: KeyDownEvent): void {
        this.keys.down(ev.action.id);
    }

    override async onKeyUp(ev: KeyUpEvent): Promise<void> {
        await this.keys.up(ev.action.id);
    }

    override async onSendToPlugin(ev: SendToPluginEvent): Promise<void> {
        const reply = await answerInspector(ev.payload, await this.deps.global(), this.deps.fetcher);
        if (reply !== null) {
            await streamDeck.ui.sendToPropertyInspector(reply);
        }
    }

    refreshAll(): Promise<void> {
        return this.keys.refreshAll();
    }
}
