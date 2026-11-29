import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import type { Levels, SignalReading, Telemetry } from '../shared/messages';

type Listener = (telemetry: Telemetry) => void;

/**
 * Holds the latest engine readings outside React state, so 30 fps updates redraw only
 * the canvases that subscribe to them.
 */
export class TelemetryStore {
    protected frame: Telemetry | undefined;
    private listeners = new Set<Listener>();
    /** How many open displays show each effect; see {@link watch}. */
    private readonly watchers = new Map<string, number>();
    private readonly watchListeners = new Set<(ids: string[]) => void>();

    get latest(): Telemetry | undefined {
        return this.frame;
    }

    publish(telemetry: Telemetry) {
        this.frame = telemetry;
        this.listeners.forEach((listener) => listener(telemetry));
    }

    clear() {
        this.frame = undefined;
    }

    subscribe(listener: Listener): () => void {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    }

    get sampleRate() {
        return this.latest?.sampleRate ?? 48000;
    }

    /**
     * Marks an effect as shown in an open display, so the engine measures it in detail: its own
     * readings and spectra, beyond the levels every effect reports. Several displays can show
     * the same effect, such as a pinned panel and a window of its own; it stays watched until
     * the last one calls the returned function.
     */
    watch(effectId: string): () => void {
        this.watchers.set(effectId, (this.watchers.get(effectId) ?? 0) + 1);
        this.watchesChanged();
        return () => {
            const count = (this.watchers.get(effectId) ?? 1) - 1;
            if (count > 0) {
                this.watchers.set(effectId, count);
            } else {
                this.watchers.delete(effectId);
            }
            this.watchesChanged();
        };
    }

    /** The effects shown in open displays. */
    get watched(): string[] {
        return [...this.watchers.keys()];
    }

    /** Reports the watched effects whenever they change; for the backend to tell the engine. */
    onWatchesChanged(listener: (ids: string[]) => void): () => void {
        this.watchListeners.add(listener);
        return () => this.watchListeners.delete(listener);
    }

    private watchesChanged() {
        const ids = this.watched;
        this.watchListeners.forEach((listener) => listener(ids));
    }
}

/**
 * Passes on the frames of another store, except while held: then its subscribers get none and
 * `latest` stays at the frame it was held on, so whatever draws from it holds still.
 */
export class HoldableTelemetry extends TelemetryStore {
    private held = false;

    constructor(private readonly source: TelemetryStore) {
        super();
    }

    override get latest(): Telemetry | undefined {
        return this.held ? this.frame : this.source.latest;
    }

    /** Starts passing frames on; returns the function that stops it. */
    follow(): () => void {
        return this.source.subscribe((telemetry) => {
            if (!this.held) {
                this.publish(telemetry);
            }
        });
    }

    hold(held: boolean) {
        if (held && !this.held) {
            this.frame = this.source.latest;
        }
        this.held = held;
    }
}

export const TelemetryContext = createContext(new TelemetryStore());

/**
 * What an effect measured on its own signal in a frame of telemetry, which its displays show
 * rather than the rack's input and output; nothing while the effect is bypassed.
 */
export function signalOf(
    telemetry: Telemetry | undefined,
    effectId: string,
): SignalReading | undefined {
    return telemetry?.meters.signals[effectId];
}

/** Levels of silence, for an effect without a reading. */
export const SILENT_LEVELS: Levels = { peak: [0, 0], rms: [0, 0] };

/** An effect's own output peak, linear, of the louder channel; zero without a reading. */
export function outputPeak(telemetry: Telemetry, effectId: string): number {
    return Math.max(...(signalOf(telemetry, effectId)?.output.peak ?? SILENT_LEVELS.peak));
}

export function useTelemetryStore() {
    return useContext(TelemetryContext);
}

/** Calls `listener` for each telemetry frame while mounted, always using the latest closure. */
export function useTelemetry(listener: Listener) {
    const store = useTelemetryStore();
    const ref = useRef(listener);
    ref.current = listener;
    useEffect(() => store.subscribe((telemetry) => ref.current(telemetry)), [store]);
}

/**
 * A telemetry store for a part of the page that can be frozen, such as an analyzer: provide it
 * to that part, and while `frozen` everything there holds still on the last readings it had,
 * while the engine itself carries on.
 */
export function useFreezableTelemetry(frozen: boolean): TelemetryStore {
    const source = useTelemetryStore();
    const store = useMemo(() => new HoldableTelemetry(source), [source]);
    useLayoutEffect(() => store.hold(frozen), [store, frozen]);
    useEffect(() => store.follow(), [store]);
    return store;
}
