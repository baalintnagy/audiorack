import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { BRANCH_METER_VALUES } from '../dsp/parallel';
import {
    METER_PERIOD_MS,
    type Levels,
    type SignalReading,
    type Telemetry,
} from '../shared/messages';

/**
 * Receives a frame of telemetry and the number of meter periods it stands for: 1 for the frame
 * right after the previous one, more when frames were missed, such as while the page was hidden
 * or the display frozen. Displays that draw history leave a gap for the missed frames, and
 * those that smooth or decay their readings advance as far as that time would have taken them.
 */
type Listener = (telemetry: Telemetry, frames: number) => void;

/**
 * The number of meter periods from the frame gathered at `previous` to the one gathered at
 * `time`: at least 1, also for the first frame and after the clock went back, as when capture
 * restarted.
 */
export function framesBetween(previous: number | undefined, time: number): number {
    if (previous === undefined) {
        return 1;
    }
    return Math.max(1, Math.round((time - previous) / METER_PERIOD_MS));
}

/**
 * How far a reading smoothed by `rate` per frame moves towards a steady target over `frames`
 * frames: `rate` for one, nearly all the way after many.
 */
export function settle(rate: number, frames: number): number {
    return 1 - Math.pow(1 - rate, frames);
}

/**
 * Holds the latest engine readings outside React state, so 30 fps updates redraw only
 * the canvases that subscribe to them.
 */
export class TelemetryStore {
    protected frame: Telemetry | undefined;
    /** When the last frame this store passed on was gathered; kept when it is cleared. */
    private lastTime: number | undefined;
    private listeners = new Set<Listener>();
    private clearListeners = new Set<() => void>();
    /** How many open displays show each effect; see {@link watch}. */
    private readonly watchers = new Map<string, number>();
    private readonly watchListeners = new Set<(ids: string[]) => void>();

    get latest(): Telemetry | undefined {
        return this.frame;
    }

    publish(telemetry: Telemetry) {
        const frames = framesBetween(this.lastTime, telemetry.time);
        this.lastTime = telemetry.time;
        this.frame = telemetry;
        this.listeners.forEach((listener) => listener(telemetry, frames));
    }

    /** Drops the readings, as when processing stops, and tells the displays to empty. */
    clear() {
        this.frame = undefined;
        this.clearListeners.forEach((listener) => listener());
    }

    subscribe(listener: Listener): () => void {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    }

    /** Calls `listener` whenever the readings are dropped; see {@link clear}. */
    onClear(listener: () => void): () => void {
        this.clearListeners.add(listener);
        return () => this.clearListeners.delete(listener);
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

    /** Starts passing frames on, and their clearing; returns the function that stops it. */
    follow(): () => void {
        const frames = this.source.subscribe((telemetry) => {
            if (!this.held) {
                this.publish(telemetry);
            }
        });
        // While held, the display keeps the frame it holds.
        const clears = this.source.onClear(() => {
            if (!this.held) {
                this.clear();
            }
        });
        return () => {
            frames();
            clears();
        };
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

/**
 * A parallel group's output peak, linear, of the louder channel: the sum of its branches, the
 * last of its level slots; zero without a reading, as while it is bypassed.
 */
export function groupOutputPeak(telemetry: Telemetry, groupId: string): number {
    const readings = telemetry.meters.effects[groupId] ?? [];
    const sum = readings.length - BRANCH_METER_VALUES;
    return sum < 0 ? 0 : Math.max(readings[sum], readings[sum + 1]);
}

/** An effect's own output peak, linear, of the louder channel; zero without a reading. */
export function outputPeak(telemetry: Telemetry, effectId: string): number {
    return Math.max(...(signalOf(telemetry, effectId)?.output.peak ?? SILENT_LEVELS.peak));
}

export function useTelemetryStore() {
    return useContext(TelemetryContext);
}

/**
 * Calls `listener` for each telemetry frame while mounted, always using the latest closure,
 * with the number of meter periods the frame stands for; see {@link Listener}.
 */
export function useTelemetry(listener: Listener) {
    const store = useTelemetryStore();
    const ref = useRef(listener);
    ref.current = listener;
    useEffect(
        () => store.subscribe((telemetry, frames) => ref.current(telemetry, frames)),
        [store],
    );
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
