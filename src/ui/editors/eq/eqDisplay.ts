/** The EQ's display: the response of each band and of them all, and a point for each band. */

import { eqListenCoefficients, eqResponseDb, sectionsResponseDb } from '../../../dsp/eq';
import { SPECS, type EqBand, type EqBandType } from '../../../shared/effects';
import { drawRing, ringTurn } from '../../display/draw';
import { nodePart } from '../../display/handles';
import { drawControlGuides, type ControlNode } from '../../display/node';
import {
    changedLevels,
    css,
    dbToY,
    drawGrid,
    drawSignalSpectra,
    frequencyToX,
    spectrumGlow,
    strokeCurve,
    uiFont,
    withAlpha,
} from '../../graph';
import type { SignalReading } from '../../../shared/messages';
import { placeColor } from '../types';

/** Radius of each band's point. */
const NODE_RADIUS = 7;
/** Radius of the Q ring around each band's point. */
const RING_RADIUS = NODE_RADIUS + 7;

/** Whether a band of `type` has a gain, which its point shows up and down. */
export function hasGain(type: EqBandType) {
    return type === 'bell' || type === 'lowshelf' || type === 'highshelf';
}

/** A band's tint: its own color, else the one of its place. */
export function bandColor(bands: EqBand[], band: EqBand) {
    return band.color ?? placeColor(bands.indexOf(band));
}

/** What the EQ display shows. */
export interface EqView {
    width: number;
    height: number;
    bands: EqBand[];
    selectedId: string | undefined;
    /** The band heard on its own, if any. */
    listened: EqBand | undefined;
    /** The gain range, in dB above and below zero. */
    range: number;
    /** Whether the spectrum going in is shown as well as the one coming out. */
    showPre: boolean;
    /** The spectra going into and coming out of this equalizer, not the rack. */
    signal: SignalReading | undefined;
    sampleRate: number;
    /** The frequency of each pixel column. */
    frequencies: Float32Array;
    /** The selected band's point as a control node, whose guides are drawn. */
    guides: ControlNode<Partial<EqBand>> | undefined;
    /** The `id` of the band whose ring is under the pointer, to highlight it. */
    hotRing: string | undefined;
    /** The `id` of the selected band's guide under the pointer, to highlight it. */
    hotGuide: string | undefined;
}

/** Draws the grid, the spectra, the band and total responses, and each band's point. */
export function drawEqDisplay(
    ctx: CanvasRenderingContext2D,
    {
        width,
        height,
        bands,
        selectedId,
        listened,
        range,
        showPre,
        signal,
        sampleRate,
        frequencies,
        guides,
        hotRing,
        hotGuide,
    }: EqView,
) {
    const toY = (db: number) => dbToY(db, height, range);
    drawGrid(ctx, width, height, { dbRange: range, dbStep: range <= 6 ? 2 : range / 3 });
    drawSignalSpectra(ctx, signal, width, height, showPre);
    // Each band's area lights up where the sound it cuts or boosts is.
    const changed = changedLevels(signal);
    bands.forEach((band) => {
        if (!band.enabled) {
            return;
        }
        const response = eqResponseDb([band], frequencies, sampleRate);
        const tint = bandColor(bands, band);
        const isSelected = band.id === selectedId;
        strokeCurve(ctx, frequencies, response, width, toY, {
            stroke: withAlpha(tint, isSelected ? 0.9 : 0.35),
            lineWidth: 1,
            fill: spectrumGlow(
                ctx,
                changed,
                width,
                tint,
                isSelected ? { base: 0.12, reach: 0.6 } : { base: 0.06, reach: 0.4 },
            ),
            baseline: toY(0),
        });
    });
    const total = eqResponseDb(bands, frequencies, sampleRate);
    strokeCurve(ctx, frequencies, total, width, toY, {
        stroke: listened ? withAlpha(css('--curve'), 0.35) : css('--curve'),
        lineWidth: 2.2,
        glow: !listened,
    });
    if (listened) {
        // What is heard while listening: only the frequencies the band acts on.
        const heard = sectionsResponseDb(
            eqListenCoefficients(listened, sampleRate),
            frequencies,
            sampleRate,
        );
        const tint = bandColor(bands, listened);
        strokeCurve(ctx, frequencies, heard, width, toY, {
            stroke: tint,
            lineWidth: 2.2,
            fill: spectrumGlow(ctx, signal?.post, width, tint, { base: 0.08, reach: 0.45 }),
            baseline: height,
            glow: true,
        });
    }
    bands.forEach((band) => {
        const x = frequencyToX(band.frequency, width);
        const y = toY(hasGain(band.type) ? band.gainDb : 0);
        const tint = bandColor(bands, band);
        if (band.id === selectedId && guides) {
            // The selected band's guides drag its frequency and its gain.
            drawControlGuides(ctx, guides, tint, hotGuide);
        }
        // The ring shows Q, which the wheel sets.
        drawRing(
            ctx,
            x,
            y,
            RING_RADIUS,
            band.enabled ? tint : css('--node-disabled'),
            ringTurn(SPECS.q, band.q),
            hotRing === band.id,
        );
        ctx.beginPath();
        ctx.arc(x, y, NODE_RADIUS, 0, Math.PI * 2);
        ctx.fillStyle = band.enabled ? tint : css('--node-disabled');
        ctx.globalAlpha = band.id === selectedId ? 1 : 0.8;
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.lineWidth = band.id === selectedId ? 2.5 : 1;
        ctx.strokeStyle = band.id === selectedId ? '#ffffff' : 'rgb(0 0 0 / 50%)';
        ctx.stroke();
        ctx.fillStyle = '#0b0d10';
        ctx.font = uiFont(9, 'bold');
        ctx.textAlign = 'center';
        ctx.fillText(String(bands.indexOf(band) + 1), x, y + 3);
        ctx.textAlign = 'start';
    });
}

/**
 * The band whose point is at `point`, and the part of it there: its center moves it and its ring
 * sets Q. Centers win over overlapping rings, and the bands drawn last are on top.
 */
export function bandAt(
    point: { x: number; y: number },
    bands: EqBand[],
    width: number,
    height: number,
    range: number,
): { band: EqBand; part: 'center' | 'ring' } | undefined {
    const partOf = (band: EqBand) =>
        nodePart(
            point,
            frequencyToX(band.frequency, width),
            dbToY(hasGain(band.type) ? band.gainDb : 0, height, range),
            RING_RADIUS,
        );
    const reversed = [...bands].reverse();
    const center = reversed.find((band) => partOf(band) === 'center');
    if (center) {
        return { band: center, part: 'center' };
    }
    const ring = reversed.find((band) => partOf(band) === 'ring');
    return ring && { band: ring, part: 'ring' };
}
