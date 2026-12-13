import { useEffect, useMemo, useState } from 'react';
import type { Backend, BackendStatus } from './backend';
import { TelemetryStore } from './telemetry';

export interface Engine {
    status: BackendStatus;
    setStatus: (status: BackendStatus) => void;
    /** Receives the engine's readings while it processes this page's tab. */
    store: TelemetryStore;
}

/** Whether the page is shown, rather than minimized or behind another tab. */
function usePageVisible(): boolean {
    const [visible, setVisible] = useState(() => !document.hidden);
    useEffect(() => {
        const update = () => setVisible(!document.hidden);
        document.addEventListener('visibilitychange', update);
        update();
        return () => document.removeEventListener('visibilitychange', update);
    }, []);
    return visible;
}

/**
 * Follows whether the engine processes this page's tab, and streams its telemetry if so. While
 * the page is hidden nothing can be drawn, so it stops listening and the engine stops measuring
 * for it; the displays keep the last frame until the stream resumes.
 */
export function useEngine(backend: Backend): Engine {
    const store = useMemo(() => new TelemetryStore(), []);
    const [status, setStatus] = useState<BackendStatus>({ active: false, label: '' });
    const visible = usePageVisible();

    useEffect(() => {
        void backend.status().then(setStatus);
        return backend.watchStatus(setStatus);
    }, [backend]);

    useEffect(() => {
        if (status.active && visible) {
            return backend.connect(store);
        }
        return undefined;
    }, [backend, status.active, visible, store]);

    useEffect(() => {
        if (!status.active) {
            store.clear();
        }
    }, [status.active, store]);

    return { status, setStatus, store };
}
