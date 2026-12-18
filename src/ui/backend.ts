import { RackGraph, type TelemetrySubscription } from '../engine/graph';
import type { RackState } from '../shared/effects';
import {
    TELEMETRY_PORT_PREFIX,
    type BackgroundMessage,
    isCaptureStatus,
    type OffscreenMessage,
    type WatchMessage,
} from '../shared/messages';
import { SESSIONS_KEY, type RackScope } from '../shared/storage';
import { DEMO_TRACK_LABEL, demoTrack } from './demo-signal';
import { pagePath, pageParams } from './page';
import type { TelemetryStore } from './telemetry';

export interface BackendStatus {
    active: boolean;
    label: string;
    error?: string;
}

export interface Backend {
    readonly kind: 'extension' | 'local';
    /** The browser tab being processed; racks can only be scoped to a tab when it is known. */
    readonly tabId?: number;
    status(): Promise<BackendStatus>;
    start(): Promise<BackendStatus>;
    stop(): Promise<BackendStatus>;
    /**
     * Reports status changes made elsewhere, such as processing started in another window, or
     * the tab moving on to another page with a title of its own.
     */
    watchStatus(listener: (status: BackendStatus) => void): () => void;
    pushRack(rack: RackState, scope: RackScope): void;
    /**
     * Streams telemetry into the store while the engine runs. Stopping leaves the store at its
     * last frame; clear it when the engine itself stops.
     */
    connect(store: TelemetryStore): () => void;
    /** Moves the whole rack into a larger window. */
    popOut?(): Promise<void>;
    /** Docks the rack of this tab in the browser's side panel. */
    dockToSidePanel?(): void;
    /** Opens one effect or parallel group in a window of its own, or focuses the open one. */
    popOutItem?(itemId: string): Promise<void>;
    loadFile?(file: File): Promise<BackendStatus>;
}

function errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

class ExtensionBackend implements Backend {
    readonly kind = 'extension';

    private constructor(
        readonly tabId: number,
        /** The tab's title, which the label shows; follows the tab in `watchStatus`. */
        private tabTitle: string,
    ) {}

    static async create(): Promise<ExtensionBackend> {
        const { tabId } = pageParams();
        if (tabId !== undefined) {
            // A tab closed meanwhile, or one the extension cannot read, goes by its number.
            const tab = await chrome.tabs.get(tabId).catch(() => undefined);
            return new ExtensionBackend(tabId, tab?.title ?? `Tab ${tabId}`);
        }
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        return new ExtensionBackend(tab?.id ?? -1, tab?.title ?? 'Current tab');
    }

    private async send(
        type: 'get-status' | 'start-capture' | 'stop-capture',
    ): Promise<BackendStatus> {
        const message: BackgroundMessage = { target: 'background', type, tabId: this.tabId };
        try {
            const result: unknown = await chrome.runtime.sendMessage(message);
            if (!isCaptureStatus(result)) {
                throw new Error('The background sent an unexpected reply.');
            }
            return {
                active: result.sessions.includes(this.tabId),
                label: this.tabTitle,
                error: result.error,
            };
        } catch (error) {
            return { active: false, label: this.tabTitle, error: errorMessage(error) };
        }
    }

    status() {
        return this.send('get-status');
    }

    start() {
        return this.send('start-capture');
    }

    stop() {
        return this.send('stop-capture');
    }

    watchStatus(listener: (status: BackendStatus) => void) {
        const onSessions = (
            changes: Record<string, chrome.storage.StorageChange>,
            area: string,
        ) => {
            if (area === 'session' && SESSIONS_KEY in changes) {
                void this.status().then(listener);
            }
        };
        // A tab keeps being processed while it moves on to another page, whether it loads one
        // or the site swaps its content in place, as video and music sites do. Its new title
        // is reported only while the extension may read the tab (granted by opening AudioRack
        // on it, for as long as the browser keeps that grant); otherwise the label keeps the
        // last title it had.
        const onTab = (tabId: number, change: chrome.tabs.OnUpdatedInfo) => {
            if (tabId === this.tabId && change.title !== undefined) {
                this.tabTitle = change.title;
                void this.status().then(listener);
            }
        };
        chrome.storage.onChanged.addListener(onSessions);
        chrome.tabs.onUpdated.addListener(onTab);
        return () => {
            chrome.storage.onChanged.removeListener(onSessions);
            chrome.tabs.onUpdated.removeListener(onTab);
        };
    }

    pushRack(rack: RackState, scope: RackScope) {
        const message: OffscreenMessage = {
            target: 'offscreen',
            type: 'rack',
            tabId: this.tabId,
            rack,
            scope,
        };
        // The offscreen document only exists while a tab is being processed.
        chrome.runtime.sendMessage(message).catch(() => undefined);
    }

    connect(store: TelemetryStore) {
        const port = chrome.runtime.connect({ name: `${TELEMETRY_PORT_PREFIX}${this.tabId}` });
        port.onMessage.addListener((message) => store.publish(message));
        const watch = (ids: string[]) => {
            const message: WatchMessage = { type: 'watch', ids };
            port.postMessage(message);
        };
        watch(store.watched);
        const stopWatching = store.onWatchesChanged(watch);
        return () => {
            stopWatching();
            port.disconnect();
        };
    }

    /**
     * Opens the rack in a window of its own, focused and in its normal state, and closes this
     * page once the window is there.
     */
    async popOut() {
        // The service worker opens it, since this page is gone before it could raise it again.
        const message: BackgroundMessage = {
            target: 'background',
            type: 'open-window',
            tabId: this.tabId,
            url: chrome.runtime.getURL(pagePath({ tabId: this.tabId })),
            width: 1180,
            height: 760,
        };
        try {
            await chrome.runtime.sendMessage(message);
        } finally {
            this.close();
        }
    }

    dockToSidePanel() {
        // The panel is set per tab, so it shows this tab's rack and hides on other tabs. `open`
        // needs the click's user gesture, so neither call may wait for the other.
        const tabId = this.tabId;
        void chrome.sidePanel.setOptions({
            tabId,
            path: pagePath({ tabId, sidePanel: true }),
            enabled: true,
        });
        void chrome.sidePanel.open({ tabId }).then(
            () => window.close(),
            () => undefined,
        );
    }

    /** Closes this page; a side panel closes by being disabled for its tab. */
    private close() {
        if (pageParams().sidePanel) {
            void chrome.sidePanel.setOptions({ tabId: this.tabId, enabled: false });
        } else {
            window.close();
        }
    }

    async popOutItem(itemId: string) {
        const url = chrome.runtime.getURL(pagePath({ tabId: this.tabId, itemId }));
        const [open] = await chrome.runtime.getContexts({
            contextTypes: [chrome.runtime.ContextType.TAB],
            documentUrls: [url],
        });
        if (open) {
            const window = await chrome.windows.get(open.windowId);
            await chrome.windows.update(open.windowId, {
                focused: true,
                ...(window.state === 'minimized' ? { state: 'normal' as const } : {}),
            });
            return;
        }
        await openWindow(url, 760, 520);
    }
}

/**
 * Opens a popup window, focused and in its normal state, even where the browser would restore the
 * last such window minimized.
 */
async function openWindow(url: string, width: number, height: number) {
    const window = await chrome.windows.create({
        url,
        type: 'popup',
        width,
        height,
        focused: true,
        state: 'normal',
    });
    if (window?.id !== undefined && window.state !== 'normal') {
        await chrome.windows.update(window.id, { state: 'normal', focused: true });
    }
}

/** Runs the rack in the page itself, for development and trying effects on local files. */
class LocalBackend implements Backend {
    readonly kind = 'local';

    constructor() {
        // Render the demo track in the background so Play starts immediately. A failure is
        // reported when Play waits for the same track.
        void demoTrack().catch(() => undefined);
    }
    private context?: AudioContext;
    private graph?: RackGraph;
    private source?: AudioNode & { stop?: () => void };
    private media?: HTMLAudioElement;
    private rack?: RackState;
    private label = DEMO_TRACK_LABEL;
    private file?: File;
    private listeners = new Set<() => void>();

    async status(): Promise<BackendStatus> {
        return { active: this.graph !== undefined, label: this.label };
    }

    private async createSource(context: AudioContext): Promise<AudioNode> {
        if (this.file) {
            const media = new Audio(URL.createObjectURL(this.file));
            media.loop = true;
            this.media = media;
            await media.play();
            return context.createMediaElementSource(media);
        }
        const source = context.createBufferSource();
        source.buffer = await demoTrack();
        source.loop = true;
        source.start();
        return source;
    }

    async start(): Promise<BackendStatus> {
        if (this.graph || !this.rack) {
            return this.status();
        }
        try {
            this.context ??= new AudioContext({ latencyHint: 'interactive' });
            await this.context.resume();
            const source = await this.createSource(this.context);
            this.source = source;
            this.graph = await RackGraph.create(this.context, source, this.rack);
            // The rack may have changed while the graph was being created, before `pushRack`
            // could reach it.
            this.graph.setRack(this.rack);
            this.listeners.forEach((attach) => attach());
            return this.status();
        } catch (error) {
            return { active: false, label: this.label, error: errorMessage(error) };
        }
    }

    async stop(): Promise<BackendStatus> {
        this.graph?.dispose();
        this.graph = undefined;
        this.source?.stop?.();
        this.source = undefined;
        if (this.media) {
            this.media.pause();
            URL.revokeObjectURL(this.media.src);
            this.media = undefined;
        }
        return this.status();
    }

    async loadFile(file: File): Promise<BackendStatus> {
        const running = this.graph !== undefined;
        await this.stop();
        this.file = file;
        this.label = file.name;
        return running ? this.start() : this.status();
    }

    watchStatus() {
        // Only this page starts and stops the in-page engine.
        return () => {};
    }

    pushRack(rack: RackState) {
        this.rack = rack;
        this.graph?.setRack(rack);
    }

    connect(store: TelemetryStore) {
        let subscription: TelemetrySubscription | undefined;
        const attach = () => {
            subscription?.close();
            subscription = this.graph?.subscribe((telemetry) => store.publish(telemetry));
            subscription?.watch(store.watched);
        };
        attach();
        this.listeners.add(attach);
        const stopWatching = store.onWatchesChanged((ids) => subscription?.watch(ids));
        return () => {
            stopWatching();
            this.listeners.delete(attach);
            subscription?.close();
        };
    }
}

function isExtensionPage(): boolean {
    return typeof chrome !== 'undefined' && chrome.runtime?.id !== undefined && !!chrome.tabs;
}

export async function createBackend(): Promise<Backend> {
    return isExtensionPage() ? ExtensionBackend.create() : new LocalBackend();
}
