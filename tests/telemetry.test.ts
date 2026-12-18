import { describe, expect, it } from 'vitest';
import { METER_PERIOD_MS, type Telemetry } from '../src/shared/messages';
import { NO_READING, skipHistory } from '../src/ui/display/history';
import {
    HOLD_BACKLOG,
    HoldableTelemetry,
    TelemetryStore,
    framesBetween,
    groupOutputPeak,
    settle,
} from '../src/ui/telemetry';

/** A frame told apart by its sample rate, gathered `period` meter periods in. */
function frame(sampleRate: number, period = sampleRate): Telemetry {
    return {
        sampleRate,
        time: 1_000_000 + period * METER_PERIOD_MS,
        meters: {
            inputPeak: [0, 0],
            inputRms: [0, 0],
            outputPeak: [0, 0],
            outputRms: [0, 0],
            effects: {},
            signals: {},
        },
    };
}

describe('freezable telemetry', () => {
    it('passes frames on until held, then keeps the frame it was held on', () => {
        const source = new TelemetryStore();
        const store = new HoldableTelemetry(source);
        const seen: number[] = [];
        store.subscribe((telemetry) => seen.push(telemetry.sampleRate));
        const stop = store.follow();
        source.publish(frame(1));
        store.hold(true);
        source.publish(frame(2));
        source.publish(frame(3));
        expect(seen).toEqual([1]);
        expect(store.latest?.sampleRate).toBe(1);
        // Released, it passes the latest frame on at once and follows again.
        store.hold(false);
        expect(store.latest?.sampleRate).toBe(3);
        expect(seen).toEqual([1, 3]);
        source.publish(frame(4));
        expect(seen).toEqual([1, 3, 4]);
        stop();
        source.publish(frame(5));
        expect(seen).toEqual([1, 3, 4]);
    });

    it('follows the source while live, including when it is cleared', () => {
        const source = new TelemetryStore();
        const store = new HoldableTelemetry(source);
        source.publish(frame(1));
        expect(store.latest?.sampleRate).toBe(1);
        source.clear();
        expect(store.latest).toBeUndefined();
    });

    it('tells its displays when the readings are dropped, unless held', () => {
        const source = new TelemetryStore();
        const store = new HoldableTelemetry(source);
        const stop = store.follow();
        let cleared = 0;
        store.onClear(() => (cleared += 1));
        source.publish(frame(1));
        source.clear();
        expect(cleared).toBe(1);
        // Held, it keeps its frame and stays quiet.
        source.publish(frame(2));
        store.hold(true);
        source.clear();
        expect(cleared).toBe(1);
        expect(store.latest?.sampleRate).toBe(2);
        stop();
    });

    it('keeps an effect watched until the last display showing it closes', () => {
        const store = new TelemetryStore();
        const reports: string[][] = [];
        store.onWatchesChanged((ids) => reports.push(ids));
        // The same effect pinned in the side panel and open in a window of its own.
        const closePanel = store.watch('eq');
        const closeWindow = store.watch('eq');
        const closeSpectrum = store.watch('spectrum');
        closePanel();
        expect(store.watched.sort()).toEqual(['eq', 'spectrum']);
        closeWindow();
        closeSpectrum();
        expect(store.watched).toEqual([]);
        expect(reports.at(-1)).toEqual([]);
        expect(reports).toHaveLength(6);
    });

    it('tells each listener how many meter periods a frame stands for', () => {
        const source = new TelemetryStore();
        const store = new HoldableTelemetry(source);
        const direct: number[] = [];
        const held: number[] = [];
        source.subscribe((_, frames) => direct.push(frames));
        store.subscribe((_, frames) => held.push(frames));
        store.follow();
        source.publish(frame(1));
        source.publish(frame(2));
        // The page was hidden for three frames.
        source.publish(frame(6));
        // Frozen for two frames: only the frozen store misses them.
        store.hold(true);
        source.publish(frame(7));
        source.publish(frame(8));
        // Released, it passes the latest frame on at once, standing for the two it missed.
        store.hold(false);
        source.publish(frame(9));
        expect(direct).toEqual([1, 1, 4, 1, 1, 1]);
        expect(held).toEqual([1, 1, 4, 2, 1]);
    });

    it('lets histories catch up on what was measured while frozen', () => {
        const source = new TelemetryStore();
        const store = new HoldableTelemetry(source, 'sgram');
        const history: [number, number][] = [];
        const live: [number, number][] = [];
        store.subscribe((telemetry, frames) => history.push([telemetry.sampleRate, frames]), {
            history: true,
        });
        store.subscribe((telemetry, frames) => live.push([telemetry.sampleRate, frames]));
        store.follow();
        source.publish(frame(1));
        store.hold(true);
        source.publish(frame(2));
        // The page was hidden for a frame while frozen: that one is missed even so.
        source.publish(frame(4));
        expect(history).toEqual([[1, 1]]);
        store.hold(false);
        expect(history).toEqual([
            [1, 1],
            [2, 1],
            [4, 2],
        ]);
        expect(live).toEqual([
            [1, 1],
            [4, 3],
        ]);
        source.publish(frame(5));
        expect(history.at(-1)).toEqual([5, 1]);
        expect(live.at(-1)).toEqual([5, 1]);
    });

    it('keeps only the effect it shows, and at most a minute of frames', () => {
        const source = new TelemetryStore();
        const store = new HoldableTelemetry(source, 'sgram');
        const seen: Telemetry[] = [];
        const frames: number[] = [];
        store.subscribe(
            (telemetry, count) => {
                seen.push(telemetry);
                frames.push(count);
            },
            { history: true },
        );
        store.follow();
        source.publish(frame(1));
        store.hold(true);
        for (let period = 2; period <= HOLD_BACKLOG + 11; period++) {
            const telemetry = frame(period);
            telemetry.meters.effects = { sgram: [period], other: [0] };
            source.publish(telemetry);
        }
        seen.length = 0;
        frames.length = 0;
        store.hold(false);
        expect(seen).toHaveLength(HOLD_BACKLOG);
        expect(seen[0].meters.effects).toEqual({ sgram: [12] });
        // The ten frames that did not fit count as missed.
        expect(frames[0]).toBe(11);
        expect(frames.slice(1).every((count) => count === 1)).toBe(true);
    });

    it('keeps nothing while held when no history listens', () => {
        const source = new TelemetryStore();
        const store = new HoldableTelemetry(source);
        const seen: number[] = [];
        store.subscribe((telemetry) => seen.push(telemetry.sampleRate));
        store.follow();
        source.publish(frame(1));
        store.hold(true);
        source.publish(frame(2));
        source.publish(frame(3));
        store.hold(false);
        expect(seen).toEqual([1, 3]);
    });
});

describe('meter periods', () => {
    it('counts the periods between frames despite their jitter', () => {
        expect(framesBetween(undefined, 5000)).toBe(1);
        // Frames start on audio blocks, so they come a little early or late.
        expect(framesBetween(0, METER_PERIOD_MS * 0.96)).toBe(1);
        expect(framesBetween(0, METER_PERIOD_MS * 1.04)).toBe(1);
        expect(framesBetween(0, METER_PERIOD_MS * 10.04)).toBe(10);
        // The clock went back, as when capture restarted.
        expect(framesBetween(5000, 0)).toBe(1);
    });

    it('settles smoothing over several frames as stepping through them would', () => {
        let value = 0;
        for (let step = 0; step < 5; step++) {
            value += (1 - value) * 0.3;
        }
        expect(settle(0.3, 5)).toBeCloseTo(value, 12);
        expect(settle(0.3, 1)).toBeCloseTo(0.3, 12);
    });
});

describe('history gaps', () => {
    it('leaves missed periods empty and moves on past them', () => {
        const a = new Float32Array([1, 2, 3, 4]);
        const b = new Float32Array([5, 6, 7, 8]);
        expect(skipHistory([a, b], 3, 2)).toBe(1);
        expect([...a]).toEqual([NO_READING, 2, 3, NO_READING]);
        expect([...b]).toEqual([NO_READING, 6, 7, NO_READING]);
        expect(skipHistory([a], 1, 0)).toBe(1);
    });

    it('empties the whole history for a gap longer than it', () => {
        const a = new Float32Array([1, 2, 3]);
        expect(skipHistory([a], 1, 1000)).toBe(1);
        expect(a.every(Number.isNaN)).toBe(true);
    });
});

describe('group output level', () => {
    it('reads the louder channel of the sum, after the branches', () => {
        const telemetry = frame(48000);
        // Two branches, then the sum: peak left, peak right, rms left, rms right each.
        telemetry.meters.effects.group = [
            0.9, 0.9, 0.5, 0.5, 0.8, 0.8, 0.4, 0.4, 0.3, 0.6, 0.2, 0.4,
        ];
        expect(groupOutputPeak(telemetry, 'group')).toBe(0.6);
    });

    it('is silent without readings, as while bypassed', () => {
        expect(groupOutputPeak(frame(48000), 'group')).toBe(0);
    });
});
