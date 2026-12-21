/**
 * The Transient Shaper's shape display: its time and level axes, the hit it runs through the
 * detector, its attack and sustain nodes, and the pieces it draws.
 */

import { TransientDetector } from '../../../dsp/kernels/transient';
import { clamp, dbToGain } from '../../../dsp/util';
import { SPECS, type NumberSpec, type TransientParams } from '../../../shared/effects';
import { specValue } from '../../display/handles';
import { nodeHandle, ringWheel, type ControlNode } from '../../display/node';
import type { CanvasPoint, DragHandle } from '../../display/pointer';
import { gainToDbValue } from '../../format';
import { tracePath, withAlpha } from '../../graph';

/** The shape display's time axis, logarithmic from the first moments of a hit to its tail. */
const TIME_MIN_MS = 0.3;
const TIME_MAX_MS = 2000;
export const TIME_TICKS = [1, 10, 100, 1000];
/** Its level axis, in dB. */
const DB_TOP = 12;
const DB_BOTTOM = -48;
export const DB_TICKS = [0, -12, -24, -36];
/** The hit the shape display runs through the detector: a fast rise and a long decay. */
const HIT_LEVEL = 0.5;
const HIT_RISE_MS = 1;
const HIT_DECAY_MS = 220;
/** Fine enough for the first fraction of a millisecond, which the log time axis spreads out. */
const SIMULATION_RATE = 48000;
const SHAPE_POINTS = 240;
/** Room above and below the nodes' amount scale, which runs from +100 % to -100 %. */
const AMOUNT_MARGIN = 26;
/** The sustain's own tint on the displays; the attack draws in the effect's color. */
export const SUSTAIN_TINT = '#8fd8ff';
/** A node's halo is at its fullest when its gain reaches this, in dB. */
const GLOW_DB = 9;
/** How much of a node's halo is left after each meter frame without a new peak. */
export const GLOW_FADE = 0.8;

type NodeKind = 'attack' | 'sustain';

/** The parameters the nodes set, all of them numbers. */
type NodeParam = 'attack' | 'sustain' | 'speedMs' | 'releaseMs' | 'focusHz' | 'mix';

/** What each node sets: its amount up and down, its time across and a third setting on its ring. */
const NODES: Record<
    NodeKind,
    {
        amount: 'attack' | 'sustain';
        time: 'speedMs' | 'releaseMs';
        ring: 'focusHz' | 'mix';
        specs: { amount: NumberSpec; time: NumberSpec; ring: NumberSpec };
    }
> = {
    attack: {
        amount: 'attack',
        time: 'speedMs',
        ring: 'focusHz',
        specs: {
            amount: SPECS.transientAttack,
            time: SPECS.transientSpeedMs,
            ring: SPECS.transientFocusHz,
        },
    },
    sustain: {
        amount: 'sustain',
        time: 'releaseMs',
        ring: 'mix',
        specs: { amount: SPECS.transientSustain, time: SPECS.transientReleaseMs, ring: SPECS.mix },
    },
};

const TIME_SPAN = Math.log(TIME_MAX_MS / TIME_MIN_MS);

export function timeToX(ms: number, width: number): number {
    return (Math.log(ms / TIME_MIN_MS) / TIME_SPAN) * width;
}

function xToTime(x: number, width: number): number {
    return TIME_MIN_MS * Math.exp((x / width) * TIME_SPAN);
}

export function dbToY(db: number, height: number): number {
    const clamped = clamp(db, DB_BOTTOM, DB_TOP);
    return ((DB_TOP - clamped) / (DB_TOP - DB_BOTTOM)) * height;
}

/**
 * The level in dB of a hit and of the same hit through the shaper, at times spread evenly over
 * the shape display. It runs the kernel's own detector, so the curve is what the effect does.
 */
export function shapeHit(p: TransientParams) {
    const detector = new TransientDetector(SIMULATION_RATE);
    detector.setParams(p);
    const mix = p.mix / 100;
    const output = dbToGain(p.outputDb);
    const times = Array.from(
        { length: SHAPE_POINTS },
        (_, index) => TIME_MIN_MS * Math.exp((index / (SHAPE_POINTS - 1)) * TIME_SPAN),
    );
    const dry = new Float32Array(SHAPE_POINTS);
    const shaped = new Float32Array(SHAPE_POINTS);
    const samples = Math.ceil((TIME_MAX_MS / 1000) * SIMULATION_RATE);
    let point = 0;
    for (let sample = 0; sample <= samples && point < SHAPE_POINTS; sample++) {
        const ms = (sample * 1000) / SIMULATION_RATE;
        const level = HIT_LEVEL * Math.min(1, ms / HIT_RISE_MS) * Math.exp(-ms / HIT_DECAY_MS);
        const gain = 1 + (dbToGain(detector.gainDb(level)) - 1) * mix;
        while (point < SHAPE_POINTS && times[point] <= ms) {
            dry[point] = gainToDbValue(level);
            shaped[point] = gainToDbValue(level * gain * output);
            point++;
        }
    }
    return { times, dry, shaped };
}

/**
 * A node of the shape display: up for its amount, from -100 % at the bottom to +100 % at the top,
 * across for its time on the display's time axis, and its ring for the third setting.
 */
export function shapeNode(
    kind: NodeKind,
    p: TransientParams,
    width: number,
    height: number,
    onChange: (patch: Partial<TransientParams>) => void,
): ControlNode<Partial<TransientParams>> {
    const { amount, time, ring, specs } = NODES[kind];
    const middle = height / 2;
    const half = middle - AMOUNT_MARGIN;
    const set = (key: NodeParam, spec: NumberSpec, value: number) => {
        const patch: Partial<TransientParams> = {};
        patch[key] = specValue(spec, value);
        return patch;
    };
    return {
        x: timeToX(p[time], width),
        y: middle - (p[amount] / 100) * half,
        atX: (x) => set(time, specs.time, xToTime(x, width)),
        atY: (y) => set(amount, specs.amount, ((middle - y) / half) * 100),
        apply: onChange,
        ring: {
            spec: specs.ring,
            value: p[ring],
            onChange: (value) => onChange(set(ring, specs.ring, value)),
        },
        reset: {
            node: () =>
                onChange({
                    [amount]: specs.amount.default,
                    [time]: specs.time.default,
                    [ring]: specs.ring.default,
                }),
            x: () => onChange({ [time]: specs.time.default }),
            y: () => onChange({ [amount]: specs.amount.default }),
        },
        across: { left: 0, right: width },
        down: { top: 0, bottom: height },
        key: kind,
    };
}

/** The node under the pointer; elsewhere, the wheel turns the ring of the node on that side. */
export function shapeHandle(
    point: CanvasPoint,
    p: TransientParams,
    onChange: (patch: Partial<TransientParams>) => void,
): DragHandle {
    const { width, height } = point;
    const attack = shapeNode('attack', p, width, height, onChange);
    const sustain = shapeNode('sustain', p, width, height, onChange);
    const nearer = Math.abs(point.x - attack.x) < Math.abs(point.x - sustain.x) ? attack : sustain;
    return (
        nodeHandle(point, sustain) ??
        nodeHandle(point, attack) ?? { cursor: '', wheel: ringWheel(nearer) }
    );
}

export function traceCurve(
    ctx: CanvasRenderingContext2D,
    times: number[],
    levels: Float32Array,
    width: number,
    height: number,
) {
    tracePath(
        ctx,
        times.length,
        (index) => timeToX(times[index], width),
        (index) => dbToY(levels[index], height),
    );
}

/** A soft halo behind a node that grows with the gain its setting applies now. */
export function drawHalo(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    gainDb: number,
    color: string,
) {
    // Square root, like the history's gain lane, so a fraction of a decibel already glows.
    const share = Math.sqrt(Math.min(1, Math.abs(gainDb) / GLOW_DB));
    if (share < 0.02) {
        return;
    }
    const radius = 14 + share * 18;
    const halo = ctx.createRadialGradient(x, y, 4, x, y, radius);
    halo.addColorStop(0, withAlpha(color, 0.5 * share));
    halo.addColorStop(1, withAlpha(color, 0));
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
}

export function formatAmount(value: number): string {
    return `${value > 0 ? '+' : ''}${Math.round(value)} %`;
}
