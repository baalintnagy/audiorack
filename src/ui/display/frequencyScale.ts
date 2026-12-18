import type { SpectrumScale } from '../../shared/effects';
import { MAX_FREQUENCY, MIN_FREQUENCY } from '../../shared/spectrum';
import { css, drawGrid, frequencyToX, uiFont, xToFrequency } from '../graph';
import { clamp } from '../../dsp/util';

/** The height of the keyboard the semitone scale draws along the bottom. */
export const KEYBOARD_HEIGHT = 12;

const SEMITONE = Math.pow(2, 1 / 12);
/** Semitones above C that are black keys. */
const BLACK_KEYS = new Set([1, 3, 6, 8, 10]);
const LINEAR_STEP = 1000;
const LINEAR_LABEL_STEP = 2000;

/** Where `frequency` lies across a display `width` wide. */
export function scaleToX(scale: SpectrumScale, frequency: number, width: number): number {
    if (scale === 'linear') {
        return ((frequency - MIN_FREQUENCY) / (MAX_FREQUENCY - MIN_FREQUENCY)) * width;
    }
    return frequencyToX(frequency, width);
}

/** The frequency at `x` across a display `width` wide. */
export function scaleToFrequency(scale: SpectrumScale, x: number, width: number): number {
    if (scale === 'linear') {
        const position = clamp(x / width, 0, 1);
        return MIN_FREQUENCY + position * (MAX_FREQUENCY - MIN_FREQUENCY);
    }
    return xToFrequency(x, width);
}

/** The MIDI note of `frequency`, fractional between notes; A4 (440 Hz) is 69. */
export function midiNote(frequency: number): number {
    return 69 + 12 * Math.log2(frequency / 440);
}

function noteFrequency(note: number): number {
    return 440 * Math.pow(2, (note - 69) / 12);
}

function frequencyLabel(frequency: number): string {
    return frequency >= 1000 ? `${frequency / 1000}k` : `${frequency}`;
}

function verticalLine(ctx: CanvasRenderingContext2D, x: number, top: number, bottom: number) {
    ctx.beginPath();
    ctx.moveTo(Math.round(x) + 0.5, top);
    ctx.lineTo(Math.round(x) + 0.5, bottom);
    ctx.stroke();
}

/** Lines every kilohertz, labeled every other one. */
function drawLinearGrid(ctx: CanvasRenderingContext2D, width: number, height: number) {
    for (let frequency = LINEAR_STEP; frequency < MAX_FREQUENCY; frequency += LINEAR_STEP) {
        const x = scaleToX('linear', frequency, width);
        ctx.strokeStyle =
            frequency % LINEAR_LABEL_STEP === 0 ? css('--grid-strong') : css('--grid');
        verticalLine(ctx, x, 0, height);
        if (frequency % LINEAR_LABEL_STEP === 0) {
            ctx.fillText(frequencyLabel(frequency), Math.round(x) + 3, height - 4);
        }
    }
}

/**
 * A line on every C, labeled with its octave, faint lines on the other notes where there is
 * room for them, and a keyboard along the bottom.
 */
function drawSemitoneGrid(ctx: CanvasRenderingContext2D, width: number, height: number) {
    const top = height - KEYBOARD_HEIGHT;
    const first = Math.ceil(midiNote(MIN_FREQUENCY));
    const last = Math.floor(midiNote(MAX_FREQUENCY));
    const noteWidth = frequencyToX(MIN_FREQUENCY * SEMITONE, width);
    for (let note = first; note <= last; note++) {
        const x = frequencyToX(noteFrequency(note), width);
        if (note % 12 === 0) {
            ctx.strokeStyle = css('--grid-strong');
            verticalLine(ctx, x, 0, top);
            ctx.fillText(`C${note / 12 - 1}`, Math.round(x) + 3, top - 4);
        } else if (noteWidth >= 5 && !BLACK_KEYS.has(note % 12)) {
            ctx.strokeStyle = css('--grid');
            verticalLine(ctx, x, 0, top);
        }
    }
    // Each key spans from half a semitone below its note to half a semitone above it.
    const half = Math.sqrt(SEMITONE);
    ctx.fillStyle = 'rgb(255 255 255 / 16%)';
    ctx.fillRect(0, top, width, KEYBOARD_HEIGHT);
    ctx.fillStyle = '#0b0d11';
    for (let note = first - 1; note <= last + 1; note++) {
        if (BLACK_KEYS.has(((note % 12) + 12) % 12)) {
            const frequency = noteFrequency(note);
            const left = frequencyToX(frequency / half, width);
            const right = frequencyToX(frequency * half, width);
            ctx.fillRect(left, top, right - left, KEYBOARD_HEIGHT * 0.62);
        }
    }
    ctx.strokeStyle = css('--grid-strong');
    ctx.beginPath();
    ctx.moveTo(0, top + 0.5);
    ctx.lineTo(width, top + 0.5);
    ctx.stroke();
}

/** The height a spectrum on `scale` can take: the semitone scale keeps its keyboard below it. */
export function plotHeight(scale: SpectrumScale, height: number): number {
    return scale === 'semitone' ? height - KEYBOARD_HEIGHT : height;
}

/**
 * The frequency grid of a spectrum display on `scale`; the log scale draws the same grid as the
 * other displays.
 */
export function drawFrequencyGrid(
    ctx: CanvasRenderingContext2D,
    scale: SpectrumScale,
    width: number,
    height: number,
) {
    if (scale === 'log') {
        drawGrid(ctx, width, height);
        return;
    }
    ctx.save();
    ctx.lineWidth = 1;
    ctx.fillStyle = css('--grid-label');
    ctx.font = uiFont(10);
    if (scale === 'linear') {
        drawLinearGrid(ctx, width, height);
    } else {
        drawSemitoneGrid(ctx, width, height);
    }
    ctx.restore();
}
