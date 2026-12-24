import type { MouseEvent } from 'react';
import { CROSSOVER_MIN_GAP as MIN_GAP, SPECS, type NumberSpec } from '../../../shared/effects';
import { specValue } from '../../display/handles';
import { drawControlNode, nodeHandle, ringWheel, type ControlNode } from '../../display/node';
import type { CanvasPoint, DragHandle } from '../../display/pointer';
import { formatFrequency, fromNormalized, toNormalized } from '../../format';
import { css, frequencyToX, spectrumGlow, uiFont, withAlpha, xToFrequency } from '../../graph';
import { levelShare } from './effectDisplay';
import { clamp } from '../../../dsp/util';

/** Room left for the crossover labels above and the band names below the nodes. */
const NODE_TOP = 34;
const NODE_BOTTOM = 32;
/** Room kept clear of the crossovers at each side of a band. */
const NODE_MARGIN = 16;

/** The three settings a band node controls. */
export interface NodeValue {
    /** Across the band, left to right. */
    x: number;
    /** Up the display. */
    y: number;
    /** Mouse wheel, shown as a ring around the node. */
    ring: number;
}

/**
 * Three per-band settings on one node: dragging moves it across and up the band, the wheel
 * turns its ring. Both axes follow the knobs' scales, so log settings such as a ratio spread
 * evenly.
 */
export interface BandNode {
    specs: { [K in keyof NodeValue]: NumberSpec };
    values: NodeValue[];
    onChange: (index: number, patch: Partial<NodeValue>) => void;
    /** Shown next to the selected band's node. */
    format: (value: NodeValue) => string;
}

/** Level at which a band's glow fades out. */
const GLOW_FLOOR_DB = -54;

/** What a band display shows of each band behind its node. */
interface BandLight {
    /** How loud the band is, linear. */
    level: number;
    /** Muted, or left out while other bands are soloed. */
    silenced: boolean;
}

/** The bands to light on a band display `height` high. */
interface BandGlow {
    /** Where the bands meet, from the left edge of the display to its right. */
    edges: number[];
    height: number;
    /** The spectrum coming out of the effect, if measured. */
    spectrum: number[] | undefined;
    bands: BandLight[];
    selected: number;
    tint: (index: number) => string;
}

/**
 * Lights each band of a band display by its level, and within it each frequency by `spectrum`,
 * what comes out: the selected band a little more, a silenced one barely. The band split, the
 * multiband and the saturator all show their bands so.
 */
export function drawBandGlow(
    ctx: CanvasRenderingContext2D,
    { edges, height, spectrum, bands, selected, tint }: BandGlow,
) {
    bands.forEach(({ level, silenced }, index) => {
        ctx.fillStyle = silenced
            ? withAlpha(tint(index), 0.03)
            : spectrumGlow(ctx, spectrum, edges[edges.length - 1], tint(index), {
                  base: index === selected ? 0.12 : 0.04,
                  reach: 0.5 * levelShare(level, GLOW_FLOOR_DB),
              });
        ctx.fillRect(edges[index], 0, edges[index + 1] - edges[index], height);
    });
}

/** What a band is set to, after its name: muted, soloed or bypassed, else `detail` if any. */
export function bandState(
    band: { mute: boolean; solo: boolean; bypass?: boolean },
    detail?: string,
): string {
    const state = band.mute ? 'MUTED' : band.solo ? 'SOLO' : band.bypass ? 'BYPASS' : detail;
    return state ? ` · ${state}` : '';
}

/** The names of the bands, with their states, along the bottom of a band display in their colors. */
export function drawBandNames(
    ctx: CanvasRenderingContext2D,
    edges: number[],
    height: number,
    names: string[],
    tint: (index: number) => string,
) {
    ctx.save();
    ctx.font = uiFont(11, 600);
    ctx.textAlign = 'center';
    names.forEach((name, index) => {
        ctx.fillStyle = tint(index);
        ctx.fillText(name, (edges[index] + edges[index + 1]) / 2, height - 18);
    });
    ctx.restore();
}

/** The name of a band: Low, Mid, High and so on, or Full for an unsplit signal. */
export function bandLabel(index: number, count: number): string {
    const names: Record<number, string[]> = {
        1: ['Full'],
        2: ['Low', 'High'],
        3: ['Low', 'Mid', 'High'],
        4: ['Low', 'Low Mid', 'High Mid', 'High'],
    };
    return names[count]?.[index] ?? '';
}

/** The crossovers between bands: a line with a handle in the middle and the frequency at the top. */
export function drawCrossovers(
    ctx: CanvasRenderingContext2D,
    crossovers: number[],
    width: number,
    height: number,
    color: string,
) {
    ctx.save();
    ctx.font = uiFont(10);
    crossovers.forEach((frequency, index) => {
        const x = Math.round(frequencyToX(frequency, width)) + 0.5;
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x, height / 2, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = css('--text');
        // Neighbouring labels alternate between two rows, so they do not overlap.
        ctx.fillText(formatFrequency(frequency), x + 6, 14 + (index % 2) * 12);
    });
    ctx.restore();
}

export function bandEdges(crossovers: number[], width: number): number[] {
    return [20, ...crossovers, 20000].map((frequency) => frequencyToX(frequency, width));
}

/** The band under the pointer of `event` on a band display's canvas. */
export function bandAtEvent(event: MouseEvent<HTMLCanvasElement>, crossovers: number[]): number {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const above = bandEdges(crossovers, rect.width).findIndex((edge, at) => at > 0 && x < edge);
    return above < 0 ? crossovers.length : above - 1;
}

/**
 * Listening to one band alone: solos only band `index`, or lifts every solo when it is already
 * the only band soloed.
 */
export function toggleSoloOnly<T extends { solo: boolean }>(bands: T[], index: number): T[] {
    const alone = bands.every((band, at) => band.solo === (at === index));
    return bands.map((band, at) => ({ ...band, solo: !alone && at === index }));
}

function nodeX(spec: NumberSpec, value: number, left: number, right: number): number {
    const span = right - left - 2 * NODE_MARGIN;
    if (span < 8) {
        return (left + right) / 2;
    }
    return left + NODE_MARGIN + toNormalized(spec, value) * span;
}

function nodeXValue(spec: NumberSpec, x: number, left: number, right: number): number {
    const span = right - left - 2 * NODE_MARGIN;
    if (span < 8) {
        return spec.default;
    }
    return fromNormalized(spec, (x - left - NODE_MARGIN) / span);
}

function nodeY(spec: NumberSpec, value: number, height: number): number {
    const bottom = height - NODE_BOTTOM;
    return bottom - toNormalized(spec, value) * (bottom - NODE_TOP);
}

function nodeYValue(spec: NumberSpec, y: number, height: number): number {
    const bottom = height - NODE_BOTTOM;
    return fromNormalized(spec, (bottom - y) / (bottom - NODE_TOP));
}

/**
 * The control node of one band, between its crossovers at `left` and `right`. Both axes follow
 * the knobs' scales; its guides run across the band and down to its floor.
 */
function bandControl(
    node: BandNode,
    band: number,
    left: number,
    right: number,
    height: number,
): ControlNode<Partial<NodeValue>> {
    const { specs, values, onChange } = node;
    const value = values[band];
    const set = (patch: Partial<NodeValue>) =>
        onChange(
            band,
            Object.fromEntries(
                Object.entries(patch).map(([key, next]) => [
                    key,
                    specValue(specs[key as keyof NodeValue], next),
                ]),
            ),
        );
    return {
        x: nodeX(specs.x, value.x, left, right),
        y: nodeY(specs.y, value.y, height),
        atX: (x) => ({ x: nodeXValue(specs.x, x, left, right) }),
        atY: (y) => ({ y: nodeYValue(specs.y, y, height) }),
        apply: set,
        ring: { spec: specs.ring, value: value.ring, onChange: (ring) => set({ ring }) },
        reset: {
            node: () => set({ x: specs.x.default, y: specs.y.default, ring: specs.ring.default }),
            x: () => set({ x: specs.x.default }),
            y: () => set({ y: specs.y.default }),
        },
        across: { left: left + 4, right: right - 4 },
        down: { bottom: height - NODE_BOTTOM },
        key: band,
    };
}

/** Draws every band's node, with its values next to the selected one. */
export function drawBandNodes(
    ctx: CanvasRenderingContext2D,
    node: BandNode,
    edges: number[],
    height: number,
    selected: number,
    tint: (index: number) => string,
    /** The `id` of the handle under the pointer, to highlight it. */
    hot?: string,
) {
    node.values.forEach((value, index) => {
        const left = edges[index];
        const right = edges[index + 1];
        const control = bandControl(node, index, left, right, height);
        const { y } = control;
        const color = tint(index);
        const on = index === selected;
        drawControlNode(ctx, control, color, hot, { selected: on, alpha: on ? 0.7 : 0.3 });
        if (on && right - left > 60) {
            ctx.fillStyle = css('--grid-label');
            ctx.font = uiFont(10);
            ctx.textAlign = 'center';
            // One line when it fits the band, otherwise one line per setting; placed in the half
            // of the band away from the node.
            const text = node.format(value);
            const lines =
                ctx.measureText(text).width < right - left - 8 ? [text] : text.split(' · ');
            const top = y > height / 2 ? 62 : height - NODE_BOTTOM - 6 - (lines.length - 1) * 12;
            lines.forEach((line, row) => ctx.fillText(line, (left + right) / 2, top + row * 12));
            ctx.textAlign = 'start';
        }
    });
}

/**
 * The handle under the pointer on a band display: a crossover, a band's node, or the band
 * itself, which `select`s it.
 */
export function bandHandle({
    point,
    crossovers,
    onCrossovers,
    select,
    node,
}: {
    point: CanvasPoint;
    crossovers: number[];
    onCrossovers: (crossovers: number[]) => void;
    select: (index: number) => void;
    node: BandNode;
}): DragHandle {
    const { x, width } = point;
    const crossover = crossovers.findIndex(
        (frequency) => Math.abs(frequencyToX(frequency, width) - x) < 8,
    );
    if (crossover >= 0) {
        const lower = crossover > 0 ? crossovers[crossover - 1] * MIN_GAP : SPECS.crossover.min;
        const upper =
            crossover < crossovers.length - 1
                ? crossovers[crossover + 1] / MIN_GAP
                : SPECS.crossover.max;
        return {
            cursor: 'ew-resize',
            drag: (to) => {
                const frequency = clamp(xToFrequency(to.x, width), lower, upper);
                onCrossovers(
                    crossovers.map((value, index) =>
                        index === crossover ? Math.round(frequency) : value,
                    ),
                );
            },
        };
    }
    const frequency = xToFrequency(x, width);
    const band = crossovers.filter((value) => value < frequency).length;
    return bandNodeHandle(point, node, band, bandEdges(crossovers, width), () => select(band));
}

/**
 * A band's node under the pointer (see {@link nodeHandle}); elsewhere in the band, a press
 * selects it and the wheel turns its node's ring.
 */
function bandNodeHandle(
    point: CanvasPoint,
    node: BandNode,
    band: number,
    edges: number[],
    press: () => void,
): DragHandle {
    const control = bandControl(node, band, edges[band], edges[band + 1], point.height);
    return (
        nodeHandle(point, control, { press }) ?? { cursor: '', press, wheel: ringWheel(control) }
    );
}
