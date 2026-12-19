import type { RackState } from '../shared/effects';
import type { RackScope } from '../shared/storage';
import { RackRouting } from './routing';

/** What a session needs of its engine: `RackGraph` in the offscreen document. */
export interface SessionGraph {
    setRack(rack: RackState): void;
}

/** A tab's running capture and engine. */
export interface OpenSession<G extends SessionGraph> {
    graph: G;
    /** Calls `listener` once if the capture ends on its own, as when the tab stops playing. */
    onEnded(listener: () => void): void;
    /** Stops the capture and releases the engine. */
    close(): void;
}

/**
 * Opens the capture `streamId` names and an engine playing it through `rack`. On failure it
 * releases whatever it had opened before rejecting.
 */
export type OpenCapture<G extends SessionGraph> = (
    streamId: string,
    rack: RackState,
) => Promise<OpenSession<G>>;

/** A start under way; `stop` cancels it, and the session it opens is closed at once. */
interface Attempt {
    cancelled: boolean;
}

/**
 * The tabs being processed, each with its capture and engine. Starting a tab takes a while, and
 * the tab may be stopped meanwhile: the session it opens is then closed instead of kept, so no
 * capture outlives its tab's stop.
 */
export class CaptureSessions<G extends SessionGraph> {
    private readonly sessions = new Map<number, OpenSession<G>>();
    private readonly starting = new Map<number, Attempt>();
    /** Views waiting for a tab's engine, by tab; see {@link whenRunning}. */
    private readonly waiting = new Map<number, Set<(graph: G) => void>>();
    private readonly routing = new RackRouting();

    /** `onEnded` hears of each session whose capture ended on its own. */
    constructor(
        private readonly open: OpenCapture<G>,
        private readonly onEnded: (tabId: number) => void,
    ) {}

    get tabs(): number[] {
        return [...this.sessions.keys()];
    }

    async start(tabId: number, streamId: string, rack: RackState, scope: RackScope) {
        if (this.sessions.has(tabId) || this.starting.has(tabId)) {
            return;
        }
        const attempt: Attempt = { cancelled: false };
        this.starting.set(tabId, attempt);
        this.assign(tabId, rack, scope);
        let session: OpenSession<G>;
        try {
            session = await this.open(streamId, this.routing.rackFor(tabId));
        } catch (error) {
            if (!attempt.cancelled) {
                this.starting.delete(tabId);
                this.routing.forget(tabId);
            }
            throw error;
        }
        if (attempt.cancelled) {
            session.close();
            return;
        }
        this.starting.delete(tabId);
        // The rack may have changed while the engine was being created.
        session.graph.setRack(this.routing.rackFor(tabId));
        this.sessions.set(tabId, session);
        session.onEnded(() => {
            if (this.sessions.get(tabId) === session) {
                this.stop(tabId);
                this.onEnded(tabId);
            }
        });
        this.waiting.get(tabId)?.forEach((listener) => listener(session.graph));
        this.waiting.delete(tabId);
    }

    /** Stops the tab's session, or cancels its start if it is still starting. */
    stop(tabId: number) {
        const attempt = this.starting.get(tabId);
        if (attempt) {
            attempt.cancelled = true;
            this.starting.delete(tabId);
        }
        this.routing.forget(tabId);
        const session = this.sessions.get(tabId);
        if (session) {
            this.sessions.delete(tabId);
            session.close();
        }
    }

    /**
     * Records a rack update for `tabId`. A tab's own rack only matters while it is processed or
     * starting, since `start` carries it again; the shared rack always does.
     */
    updateRack(tabId: number, rack: RackState, scope: RackScope) {
        if (this.sessions.has(tabId) || this.starting.has(tabId) || scope === 'shared') {
            this.assign(tabId, rack, scope);
        }
    }

    /**
     * Calls `listener` with the tab's engine once it runs, at once if it already does. Returns
     * the function that stops waiting, for a view that goes away first.
     */
    whenRunning(tabId: number, listener: (graph: G) => void): () => void {
        const session = this.sessions.get(tabId);
        if (session) {
            listener(session.graph);
            return () => {};
        }
        const listeners = this.waiting.get(tabId) ?? new Set();
        listeners.add(listener);
        this.waiting.set(tabId, listeners);
        return () => {
            listeners.delete(listener);
            if (listeners.size === 0 && this.waiting.get(tabId) === listeners) {
                this.waiting.delete(tabId);
            }
        };
    }

    private assign(tabId: number, rack: RackState, scope: RackScope) {
        const running = [...this.sessions.keys(), ...this.starting.keys()];
        this.routing
            .assign(tabId, rack, scope, running)
            .forEach((tab) => this.sessions.get(tab)?.graph.setRack(this.routing.rackFor(tab)));
    }
}
