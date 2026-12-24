import { MAX_FREQUENCY, MIN_FREQUENCY, SPECTRUM_FREQUENCIES } from '../shared/spectrum';
import { clamp } from '../dsp/util';

const LOG_RANGE = Math.log(MAX_FREQUENCY / MIN_FREQUENCY);

export function frequencyToX(frequency: number, width: number): number {
    return (Math.log(frequency / MIN_FREQUENCY) / LOG_RANGE) * width;
}

export function xToFrequency(x: number, width: number): number {
    return MIN_FREQUENCY * Math.exp((x / width) * LOG_RANGE);
}

export function dbToY(db: number, height: number, range: number): number {
    return height / 2 - (db / range) * (height / 2);
}

export function yToDb(y: number, height: number, range: number): number {
    return ((height / 2 - y) / (height / 2)) * range;
}

export function pixelFrequencies(width: number, step = 2): Float32Array {
    const count = Math.max(2, Math.ceil(width / step) + 1);
    return Float32Array.from({ length: count }, (_, index) =>
        xToFrequency((index / (count - 1)) * width, width),
    );
}

const GRID_FREQUENCIES = [30, 50, 100, 200, 500, 1000, 2000, 5000, 10000];

function frequencyLabel(frequency: number) {
    return frequency >= 1000 ? `${frequency / 1000}k` : `${frequency}`;
}

export function css(name: string): string {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#888';
}

export function drawGrid(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    options: { dbRange?: number; dbStep?: number; labels?: boolean } = {},
) {
    const { dbRange, dbStep = 6, labels = true } = options;
    ctx.save();
    ctx.lineWidth = 1;
    ctx.strokeStyle = css('--grid');
    ctx.fillStyle = css('--grid-label');
    ctx.font = uiFont(10);
    GRID_FREQUENCIES.forEach((frequency) => {
        const x = Math.round(frequencyToX(frequency, width)) + 0.5;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
        if (labels) {
            ctx.fillText(frequencyLabel(frequency), x + 3, height - 4);
        }
    });
    if (dbRange) {
        for (let db = -dbRange + dbStep; db < dbRange; db += dbStep) {
            const y = Math.round(dbToY(db, height, dbRange)) + 0.5;
            ctx.strokeStyle = db === 0 ? css('--grid-strong') : css('--grid');
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(width, y);
            ctx.stroke();
            if (labels) {
                ctx.fillText(`${db > 0 ? '+' : ''}${db}`, width - 22, y - 3);
            }
        }
    }
    ctx.restore();
}

/**
 * The spectrum levels at the bottom and the top of a display, in dBFS, where a full-scale sine
 * reads 0 dB as on the Spectrum analyzer.
 */
const SPECTRUM_FLOOR = -82;
const SPECTRUM_CEILING = 8;

/** How high a spectrum's level `value` in bin `index` is drawn, as a share of the display. */
export function spectrumShare(value: number, index: number): number {
    // Tilt by +4.5 dB/octave so music reads roughly flat, as analyzers commonly do.
    const tilted = value + 4.5 * Math.log2(SPECTRUM_FREQUENCIES[index] / 1000);
    return clamp((tilted - SPECTRUM_FLOOR) / (SPECTRUM_CEILING - SPECTRUM_FLOOR), 0, 1);
}

/** Where a spectrum's level `value` in bin `index` is drawn on a display `height` high. */
function spectrumY(value: number, index: number, height: number): number {
    return height - spectrumShare(value, index) * height;
}

/** Draws a log-spaced spectrum (from telemetry) as a filled area. */
export function drawSpectrum(
    ctx: CanvasRenderingContext2D,
    spectrum: number[] | undefined,
    width: number,
    height: number,
    fill: string,
    stroke?: string,
) {
    if (!spectrum || spectrum.length === 0) {
        return;
    }
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, height);
    spectrum.forEach((value, index) => {
        ctx.lineTo(
            frequencyToX(SPECTRUM_FREQUENCIES[index], width),
            spectrumY(value, index, height),
        );
    });
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 1;
        ctx.stroke();
    }
    ctx.restore();
}

/**
 * Draws an effect's own spectra: what goes in, when given, under what comes out, so what the
 * effect changes shows as the gap between them.
 */
export function drawSignalSpectra(
    ctx: CanvasRenderingContext2D,
    signal: { pre?: number[]; post?: number[] } | undefined,
    width: number,
    height: number,
    showPre = true,
) {
    if (showPre) {
        drawSpectrum(
            ctx,
            signal?.pre,
            width,
            height,
            css('--spectrum-pre'),
            css('--spectrum-pre-line'),
        );
    }
    drawSpectrum(
        ctx,
        signal?.post,
        width,
        height,
        css('--spectrum-post'),
        css('--spectrum-post-line'),
    );
}

/**
 * The runs of spectrum bins where `post` lies more than `threshold` dB above `pre` raised by
 * `offset` dB, each as its first and last bin.
 */
export function raisedRuns(
    pre: readonly number[],
    post: readonly number[],
    { offset = 0, threshold = 0 }: { offset?: number; threshold?: number } = {},
): [number, number][] {
    const count = Math.min(pre.length, post.length);
    const runs: [number, number][] = [];
    let start = -1;
    for (let index = 0; index <= count; index++) {
        const raised = index < count && post[index] - offset - pre[index] > threshold;
        if (raised && start < 0) {
            start = index;
        } else if (!raised && start >= 0) {
            runs.push([start, index - 1]);
            start = -1;
        }
    }
    return runs;
}

/**
 * Fills the gap where an effect's output spectrum rises above its input, as drawn by
 * {@link drawSignalSpectra}: what the effect adds. `offset` is a gain in dB the effect applies
 * to everything, such as its output gain: the gap then starts from the input raised by it, so
 * only what the effect adds beyond it shows.
 */
export function fillRaisedSpectrum(
    ctx: CanvasRenderingContext2D,
    signal: { pre?: number[]; post?: number[] } | undefined,
    width: number,
    height: number,
    fill: string | CanvasGradient,
    offset = 0,
) {
    const { pre, post } = signal ?? {};
    if (!pre || !post) {
        return;
    }
    const x = (index: number) => frequencyToX(SPECTRUM_FREQUENCIES[index], width);
    ctx.save();
    ctx.beginPath();
    raisedRuns(pre, post, { offset, threshold: RAISED_THRESHOLD_DB }).forEach(([first, last]) => {
        const count = last - first + 1;
        tracePath(
            ctx,
            count,
            (step) => x(first + step),
            (step) => spectrumY(post[first + step], first + step, height),
        );
        for (let step = count - 1; step >= 0; step--) {
            ctx.lineTo(
                x(first + step),
                spectrumY(pre[first + step] + offset, first + step, height),
            );
        }
        ctx.closePath();
    });
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.restore();
}

/** Spectrum bins from one color stop of a glow to the next. */
const GLOW_STEP = 4;

/** How a glow is lit: its alpha where nothing sounds, and how much the sound adds at most. */
export interface GlowStrength {
    base?: number;
    reach?: number;
}

/**
 * A gradient across a display, lit in `color` at each of `stops`: how far across it sits and
 * how strongly it is lit, both from 0 to 1.
 */
export function glowGradient(
    ctx: CanvasRenderingContext2D,
    width: number,
    stops: readonly (readonly [at: number, share: number])[],
    color: string,
    { base = 0.12, reach = 0.6 }: GlowStrength = {},
): CanvasGradient {
    const gradient = ctx.createLinearGradient(0, 0, width, 0);
    stops.forEach(([at, share]) =>
        gradient.addColorStop(clamp(at, 0, 1), withAlpha(color, base + reach * share)),
    );
    return gradient;
}

/**
 * A fill for the area of a curve over frequency, lit at each frequency as strongly as `levels`,
 * a spectrum from telemetry, sounds there. Evenly dim without one.
 */
export function spectrumGlow(
    ctx: CanvasRenderingContext2D,
    levels: readonly number[] | undefined,
    width: number,
    color: string,
    strength: GlowStrength = {},
): string | CanvasGradient {
    if (!levels || levels.length === 0) {
        return withAlpha(color, strength.base ?? 0.12);
    }
    const last = levels.length - 1;
    const stops: [number, number][] = [];
    for (let bin = 0; bin <= last; bin += GLOW_STEP) {
        stops.push([bin / last, spectrumShare(levels[bin], bin)]);
    }
    return glowGradient(ctx, width, stops, color, strength);
}

/** The louder of an effect's input and output at each frequency: what it takes away or adds. */
export function changedLevels(
    signal: { pre?: number[]; post?: number[] } | undefined,
): number[] | undefined {
    const { pre, post } = signal ?? {};
    return pre && post ? post.map((level, bin) => Math.max(level, pre[bin])) : (post ?? pre);
}

/**
 * A spectrum raised by a curve's gain at each frequency, in dB. The curve's points spread evenly
 * over the log-frequency axis, as those of `pixelFrequencies` and `logFrequencies` do.
 */
export function throughCurve(
    levels: readonly number[] | undefined,
    curve: ArrayLike<number>,
): number[] | undefined {
    const scale = levels ? (curve.length - 1) / (levels.length - 1) : 0;
    return levels?.map((level, bin) => level + curve[Math.round(bin * scale)]);
}

/** How far above the input an output must rise to count as raised, past analyzer jitter. */
const RAISED_THRESHOLD_DB = 0.5;

/** The interface font at `size` pixels, for text drawn on a canvas. */
export function uiFont(size: number, weight?: number | 'bold'): string {
    return `${weight === undefined ? '' : `${weight} `}${size}px ui-sans-serif, system-ui, sans-serif`;
}

/** Adds a line through `count` points to the current path, starting a new subpath at the first. */
export function tracePath(
    ctx: CanvasRenderingContext2D,
    count: number,
    x: (index: number) => number,
    y: (index: number) => number,
) {
    for (let index = 0; index < count; index++) {
        if (index === 0) {
            ctx.moveTo(x(index), y(index));
        } else {
            ctx.lineTo(x(index), y(index));
        }
    }
}

export function strokeCurve(
    ctx: CanvasRenderingContext2D,
    frequencies: Float32Array,
    values: Float32Array,
    width: number,
    toY: (value: number) => number,
    style: {
        stroke: string;
        lineWidth?: number;
        fill?: string | CanvasGradient;
        baseline?: number;
        glow?: boolean;
    },
) {
    ctx.save();
    ctx.beginPath();
    const trace = () =>
        tracePath(
            ctx,
            frequencies.length,
            (index) => frequencyToX(frequencies[index], width),
            (index) => toY(values[index]),
        );
    trace();
    if (style.fill !== undefined && style.baseline !== undefined) {
        ctx.save();
        ctx.lineTo(width, style.baseline);
        ctx.lineTo(0, style.baseline);
        ctx.closePath();
        ctx.fillStyle = style.fill;
        ctx.fill();
        ctx.restore();
        ctx.beginPath();
        trace();
    }
    if (style.glow) {
        ctx.shadowColor = style.stroke;
        ctx.shadowBlur = 8;
    }
    ctx.strokeStyle = style.stroke;
    ctx.lineWidth = style.lineWidth ?? 2;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.restore();
}

export function withAlpha(hex: string, alpha: number): string {
    const value = hex.replace('#', '');
    const r = parseInt(value.slice(0, 2), 16);
    const g = parseInt(value.slice(2, 4), 16);
    const b = parseInt(value.slice(4, 6), 16);
    return `rgb(${r} ${g} ${b} / ${Math.round(alpha * 100)}%)`;
}

/** The color moved `amount` (0–1) of the way toward white, as a hex color. */
export function lighten(hex: string, amount: number): string {
    const value = hex.replace('#', '');
    const channel = (offset: number) => {
        const c = parseInt(value.slice(offset, offset + 2), 16);
        return Math.round(c + (255 - c) * amount)
            .toString(16)
            .padStart(2, '0');
    };
    return `#${channel(0)}${channel(2)}${channel(4)}`;
}
