import type { Telemetry } from '../../shared/messages';
import { css } from '../graph';

/**
 * Drawing helpers shared by the displays of the special effects: scales, axis labels and the
 * effect's own readings.
 */

/** One of an effect's own readings from the latest meter frame, if it has any. */
export function readingOf(
    telemetry: Telemetry | undefined,
    effectId: string,
    index: number,
): number | undefined {
    const value = telemetry?.meters.effects[effectId]?.[index];
    return value === undefined || !Number.isFinite(value) ? undefined : value;
}

/** A linear level as a share from 0 at `floorDb` to 1 at full scale. */
export function levelShare(gain: number, floorDb: number): number {
    const db = 20 * Math.log10(Math.max(gain, 1e-9));
    return Math.min(1, Math.max(0, 1 - db / floorDb));
}

/** A logarithmic scale between `min` and `max` over `size` pixels, inset by `pad` at each end. */
export function logScale(min: number, max: number, size: number, pad = 0, flip = false) {
    const span = Math.log(max / min);
    const length = size - pad * 2;
    return {
        toPixel: (value: number) => {
            const share = Math.log(Math.max(min, Math.min(max, value)) / min) / span;
            return pad + (flip ? 1 - share : share) * length;
        },
        fromPixel: (pixel: number) => {
            const share = Math.min(1, Math.max(0, (pixel - pad) / length));
            return min * Math.exp((flip ? 1 - share : share) * span);
        },
    };
}

/** A linear scale between `min` and `max` over `size` pixels, inset by `pad` at each end. */
export function linearScale(min: number, max: number, size: number, pad = 0, flip = false) {
    const length = size - pad * 2;
    return {
        toPixel: (value: number) => {
            const share = (Math.max(min, Math.min(max, value)) - min) / (max - min);
            return pad + (flip ? 1 - share : share) * length;
        },
        fromPixel: (pixel: number) => {
            const share = Math.min(1, Math.max(0, (pixel - pad) / length));
            return min + (flip ? 1 - share : share) * (max - min);
        },
    };
}

/** Small grid text, like the frequency labels. */
export function drawAxisLabel(
    ctx: CanvasRenderingContext2D,
    text: string,
    x: number,
    y: number,
    align: CanvasTextAlign = 'start',
) {
    ctx.save();
    ctx.font = '10px ui-sans-serif, system-ui, sans-serif';
    ctx.fillStyle = css('--grid-label');
    ctx.textAlign = align;
    ctx.fillText(text, x, y);
    ctx.restore();
}

/** A caption in the corner of a display, such as the settings its handle sets. */
export function drawCaption(
    ctx: CanvasRenderingContext2D,
    text: string,
    x: number,
    y: number,
    color: string,
    align: CanvasTextAlign = 'start',
) {
    ctx.save();
    ctx.font = '600 11px ui-sans-serif, system-ui, sans-serif';
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(text, x, y);
    ctx.restore();
}

/** A vertical or horizontal grid line at a pixel position. */
export function drawGridLine(
    ctx: CanvasRenderingContext2D,
    position: number,
    length: number,
    vertical: boolean,
    strong = false,
) {
    ctx.save();
    ctx.strokeStyle = css(strong ? '--grid-strong' : '--grid');
    ctx.lineWidth = 1;
    ctx.beginPath();
    const p = Math.round(position) + 0.5;
    if (vertical) {
        ctx.moveTo(p, 0);
        ctx.lineTo(p, length);
    } else {
        ctx.moveTo(0, p);
        ctx.lineTo(length, p);
    }
    ctx.stroke();
    ctx.restore();
}

/** A time in seconds as a short label: "250 ms", "1.5 s". */
export function formatSeconds(seconds: number): string {
    if (seconds < 1) {
        return `${Math.round(seconds * 1000)} ms`;
    }
    return `${seconds.toFixed(seconds < 10 ? 1 : 0)} s`;
}

/** Signed value with a fixed number of decimals: "+3.0", "-12". */
export function signed(value: number, decimals = 0): string {
    return `${value > 0 ? '+' : ''}${value.toFixed(decimals)}`;
}
