import { createContext, useContext } from 'react';
import { css, uiFont } from '../graph';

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
