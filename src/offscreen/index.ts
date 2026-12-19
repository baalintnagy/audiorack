import type { TelemetrySubscription } from '../engine/graph';
import {
    TELEMETRY_PORT_PREFIX,
    isRuntimeMessage,
    isWatchMessage,
    type BackgroundMessage,
    type OffscreenMessage,
} from '../shared/messages';
import { normalizeRack } from '../shared/normalize';
import { openTabCapture } from './capture';
import { CaptureSessions } from './sessions';

function notifyEnded(tabId: number) {
    const message: BackgroundMessage = { target: 'background', type: 'session-ended', tabId };
    // Without a receiver, as while the extension reloads, there is no session left to end.
    void chrome.runtime.sendMessage(message).catch(() => undefined);
}

const sessions = new CaptureSessions(openTabCapture, notifyEnded);

function handle(message: OffscreenMessage): Promise<unknown> | unknown {
    switch (message.type) {
        case 'start':
            return sessions.start(
                message.tabId,
                message.streamId,
                normalizeRack(message.rack),
                message.scope,
            );
        case 'stop':
            sessions.stop(message.tabId);
            return undefined;
        case 'rack':
            sessions.updateRack(message.tabId, normalizeRack(message.rack), message.scope);
            return undefined;
        case 'list':
            return sessions.tabs;
    }
}

chrome.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
    if (!isRuntimeMessage(message) || message.target !== 'offscreen') {
        return false;
    }
    Promise.resolve(handle(message)).then(
        (result) => sendResponse({ ok: true, result }),
        (error: unknown) =>
            sendResponse({
                ok: false,
                error: error instanceof Error ? error.message : String(error),
            }),
    );
    return true;
});

chrome.runtime.onConnect.addListener((port) => {
    if (!port.name.startsWith(TELEMETRY_PORT_PREFIX)) {
        return;
    }
    const tabId = Number(port.name.slice(TELEMETRY_PORT_PREFIX.length));
    let subscription: TelemetrySubscription | undefined;
    // What the view shows may arrive before the tab's engine is running.
    let watched: string[] = [];
    port.onMessage.addListener((message: unknown) => {
        if (isWatchMessage(message)) {
            watched = message.ids;
            subscription?.watch(watched);
        }
    });
    const stopWaiting = sessions.whenRunning(tabId, (graph) => {
        subscription = graph.subscribe((telemetry) => port.postMessage(telemetry));
        subscription.watch(watched);
    });
    port.onDisconnect.addListener(() => {
        stopWaiting();
        subscription?.close();
    });
});
