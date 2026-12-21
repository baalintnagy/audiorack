/** What the UI needs from where the rack runs, whichever backend that is. */

import type { RackState } from '../../shared/effects';
import type { RackScope } from '../../shared/storage';
import type { TelemetryStore } from '../telemetry';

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

/** The message of a failure, to show in the header's status. */
export function errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}
