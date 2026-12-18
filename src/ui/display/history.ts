import { createContext, useContext, useRef } from 'react';
import type { Telemetry } from '../../shared/messages';
import { css, uiFont } from '../graph';
import { useTelemetry } from '../telemetry';

/**
 * Drawing of rolling histories of readings, such as loudness over the last minute: one reading
 * per meter period in a ring buffer, the oldest at the left. Periods without a frame, such as
 * while the page was hidden, hold {@link NO_READING} and draw nothing.
 */

/**
 * Whether the history displays below leave a gap for the time they did not see; an effect set
 * to run on continuously provides false, and its histories then go on as if no time had passed.
 */
export const HistoryGapsContext = createContext(true);

/**
 * How many slots a history of the effect being shown leaves empty before a frame that stands
 * for `frames` meter periods: the missed ones, or none while it runs on continuously. A history
 * listens with `useTelemetry(..., { history: true })`, so the time its display was frozen holds
 * what was measured then rather than counting as missed.
 */
export function useMissedFrames(): (frames: number) => number {
    const gaps = useContext(HistoryGapsContext);
    return (frames) => (gaps ? frames - 1 : 0);
}

/** What a history holds for a meter period it received no frame for. */
export const NO_READING = Number.NaN;

/**
 * Fills the `missed` slots from `position` of each ring buffer with {@link NO_READING}, as for
 * the frames before one that stands for `missed + 1` periods; returns the position after them.
 */
export function skipHistory(rings: Float32Array[], position: number, missed: number): number {
    const length = rings[0]?.length ?? 0;
    if (length === 0 || missed <= 0) {
        return position;
    }
    const count = Math.min(missed, length);
    rings.forEach((ring) => {
        for (let index = 0; index < count; index++) {
            ring[(position + index) % length] = NO_READING;
        }
    });
    return (position + count) % length;
}

/**
 * Ring buffers of readings over time, one per named series, all written at the same position:
 * {@link at} gives the slot `index` periods after the oldest one.
 */
export class HistoryRings<Series extends string> {
    readonly rings: Record<Series, Float32Array>;
    position = 0;

    /** `fills` gives each series and what its slots hold before any reading arrives. */
    constructor(
        readonly length: number,
        fills: Record<Series, number>,
    ) {
        const entries = Object.entries<number>(fills).map(([series, fill]) => [
            series,
            new Float32Array(length).fill(fill),
        ]);
        // `Object.fromEntries` and `Object.keys` only know string keys; these are the series.
        this.rings = Object.fromEntries(entries) as Record<Series, Float32Array>;
    }

    /** The slot `index` periods after the oldest one. */
    at(index: number): number {
        return (this.position + index) % this.length;
    }

    /** Sets every slot of every series to `value`, as when the measurement starts over. */
    fill(value: number) {
        Object.values<Float32Array>(this.rings).forEach((ring) => ring.fill(value));
    }

    /** Leaves `missed` slots empty; see {@link skipHistory}. */
    skip(missed: number) {
        this.position = skipHistory(Object.values(this.rings), this.position, missed);
    }

    /** Writes one reading of each series and moves on to the next slot. */
    push(readings: Record<Series, number>) {
        // As in the constructor, `Object.keys` only knows string keys.
        (Object.keys(readings) as Series[]).forEach((series) => {
            this.rings[series][this.position] = readings[series];
        });
        this.position = (this.position + 1) % this.length;
    }
}

/**
 * A rolling history of the series in `fills`, `length` periods long, which `read` fills with
 * one reading of each per meter frame. It listens as a history (see {@link useMissedFrames}), so
 * it leaves a gap for the frames it missed, unless the effect runs on continuously, and catches
 * up on what was measured while its display was frozen. `read` runs after the gap is left, and
 * may start the history over with {@link HistoryRings.fill}.
 */
export function useHistory<Series extends string>(
    length: number,
    fills: Record<Series, number>,
    read: (telemetry: Telemetry, history: HistoryRings<Series>) => Record<Series, number>,
): HistoryRings<Series> {
    const history = useRef<HistoryRings<Series>>(undefined);
    history.current ??= new HistoryRings(length, fills);
    const rings = history.current;
    const missedFrames = useMissedFrames();
    useTelemetry(
        (telemetry, frames) => {
            rings.skip(missedFrames(frames));
            rings.push(read(telemetry, rings));
        },
        { history: true },
    );
    return rings;
}

/**
 * Strokes a ring buffer whose oldest reading is at `position` across `width`. Readings at or
 * below `floor` leave a gap, so silence draws nothing, and so do missing readings.
 */
export function strokeHistory(
    ctx: CanvasRenderingContext2D,
    values: Float32Array,
    position: number,
    width: number,
    toY: (value: number) => number,
    floor: number,
) {
    const step = width / (values.length - 1);
    ctx.beginPath();
    let drawing = false;
    for (let index = 0; index < values.length; index++) {
        const value = values[(position + index) % values.length];
        if (!(value > floor)) {
            drawing = false;
            continue;
        }
        if (drawing) {
            ctx.lineTo(index * step, toY(value));
        } else {
            ctx.moveTo(index * step, toY(value));
            drawing = true;
        }
    }
    ctx.stroke();
}

/** Horizontal grid lines every `step` from below `max` down to above `min`, labeled at the left. */
export function drawLevelGrid(
    ctx: CanvasRenderingContext2D,
    width: number,
    toY: (value: number) => number,
    { min, max, step }: { min: number; max: number; step: number },
) {
    ctx.save();
    ctx.font = uiFont(10);
    ctx.lineWidth = 1;
    for (let value = max - step; value > min; value -= step) {
        const y = Math.round(toY(value)) + 0.5;
        ctx.strokeStyle = css('--grid');
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
        ctx.fillStyle = css('--grid-label');
        ctx.fillText(`${value}`, 4, y - 2);
    }
    ctx.restore();
}
