import type { RackState } from '../../shared/effects';
import {
    TELEMETRY_PORT_PREFIX,
    type BackgroundMessage,
    isCaptureStatus,
    type OffscreenMessage,
    type WatchMessage,
} from '../../shared/messages';
import { SESSIONS_KEY, type RackScope } from '../../shared/storage';
import { pagePath, pageParams } from '../page';
import type { TelemetryStore } from '../telemetry';
import { type Backend, type BackendStatus, errorMessage } from './types';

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

/** Runs the rack in the extension, on the audio of a browser tab. */
export class ExtensionBackend implements Backend {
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
