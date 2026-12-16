import { useMemo, useRef } from 'react';
import { TRANSIENT_FIELDS, TransientDetector } from '../../dsp/kernels/transient';
import { dbToGain } from '../../dsp/util';
import { SPECS, type NumberSpec, type TransientParams } from '../../shared/effects';
import type { Telemetry } from '../../shared/messages';
import { ControlGroup, Toggle } from '../components/Controls';
import { Knob } from '../components/Knob';
import { skipHistory, useMissedFrames } from '../display/history';
import { specValue } from '../display/handles';
import { drawControlNode, nodeHandle, ringWheel, type ControlNode } from '../display/node';
import { useCanvasDrag, type CanvasPoint, type DragHandle } from '../display/pointer';
import { gainToDbValue } from '../format';
import { css, withAlpha } from '../graph';
import { useTelemetry } from '../telemetry';
import { useCanvas } from '../useCanvas';
import type { EditorProps } from './types';

/** The shape display's time axis, logarithmic from the first moments of a hit to its tail. */
const TIME_MIN_MS = 0.3;
const TIME_MAX_MS = 2000;
const TIME_TICKS = [1, 10, 100, 1000];
/** Its level axis, in dB. */
const DB_TOP = 12;
const DB_BOTTOM = -48;
const DB_TICKS = [0, -12, -24, -36];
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
const SUSTAIN_TINT = '#8fd8ff';
/** A node's halo is at its fullest when its gain reaches this, in dB. */
const GLOW_DB = 9;
/** How much of a node's halo is left after each meter frame without a new peak. */
const GLOW_FADE = 0.8;
const HISTORY_LENGTH = 240;
/**
 * The history's gain lane runs from +12 to -12 dB on a square-root scale, so the gain of a dense
 * mix, often below a decibel, still shows; its level area runs down to -48 dB.
 */
const HISTORY_GAIN_DB = 12;
const HISTORY_FLOOR_DB = -48;
/** Share of the history's height taken by the levels; the gain lane takes the rest. */
const HISTORY_SPLIT = 0.58;

type NodeKind = 'attack' | 'sustain';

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

function timeToX(ms: number, width: number): number {
    return (Math.log(ms / TIME_MIN_MS) / TIME_SPAN) * width;
}

function xToTime(x: number, width: number): number {
    return TIME_MIN_MS * Math.exp((x / width) * TIME_SPAN);
}

function dbToY(db: number, height: number): number {
    const clamped = Math.max(DB_BOTTOM, Math.min(DB_TOP, db));
    return ((DB_TOP - clamped) / (DB_TOP - DB_BOTTOM)) * height;
}

/**
 * The level in dB of a hit and of the same hit through the shaper, at times spread evenly over
 * the shape display. It runs the kernel's own detector, so the curve is what the effect does.
 */
function shapeHit(p: TransientParams) {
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
function shapeNode(
    kind: NodeKind,
    p: TransientParams,
    width: number,
    height: number,
    onChange: (patch: Partial<TransientParams>) => void,
): ControlNode<Partial<TransientParams>> {
    const { amount, time, ring, specs } = NODES[kind];
    const middle = height / 2;
    const half = middle - AMOUNT_MARGIN;
    const set = (key: keyof TransientParams, spec: NumberSpec, value: number) =>
        ({ [key]: specValue(spec, value) }) as Partial<TransientParams>;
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
function shapeHandle(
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

function traceCurve(
    ctx: CanvasRenderingContext2D,
    times: number[],
    levels: Float32Array,
    width: number,
    height: number,
) {
    times.forEach((ms, index) => {
        const x = timeToX(ms, width);
        const y = dbToY(levels[index], height);
        if (index === 0) {
            ctx.moveTo(x, y);
        } else {
            ctx.lineTo(x, y);
        }
    });
}

/** A soft halo behind a node that grows with the gain its setting applies now. */
function drawHalo(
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

function formatAmount(value: number): string {
    return `${value > 0 ? '+' : ''}${Math.round(value)} %`;
}

/**
 * How a hit comes out of the shaper: the dry hit's envelope, dim, and the shaped one over it,
 * with what the shaper adds or takes filled between them. The attack and sustain nodes glow
 * with the gain each applies to the music now.
 */
function ShapeDisplay({
    params,
    color,
    effectId,
    onChange,
}: {
    params: TransientParams;
    color: string;
    effectId: string;
    onChange: (patch: Partial<TransientParams>) => void;
}) {
    const glow = useRef({ attack: 0, sustain: 0 });
    const { attack, sustain, speedMs, releaseMs, mix, outputDb } = params;
    // The hit changes only with the settings that shape it (focus and clip do not), so it is not
    // simulated again on every meter frame.
    const { times, dry, shaped } = useMemo(
        () => shapeHit(params),
        [attack, sustain, speedMs, releaseMs, mix, outputDb],
    );
    const { handlers: pointer, hot } = useCanvasDrag((point) =>
        shapeHandle(point, params, onChange),
    );
    const ref = useCanvas(
        ({ ctx, width, height, telemetry, live }) => {
            if (live) {
                const readings = telemetry?.meters.effects[effectId] ?? [];
                const fade = (previous: number, reading: number) =>
                    Math.abs(reading) > Math.abs(previous * GLOW_FADE)
                        ? reading
                        : previous * GLOW_FADE;
                glow.current = {
                    attack: fade(glow.current.attack, readings[TRANSIENT_FIELDS.attack] ?? 0),
                    sustain: fade(glow.current.sustain, readings[TRANSIENT_FIELDS.sustain] ?? 0),
                };
            }
            ctx.font = '10px ui-sans-serif, system-ui, sans-serif';
            ctx.lineWidth = 1;
            ctx.strokeStyle = css('--grid');
            ctx.fillStyle = css('--grid-label');
            DB_TICKS.forEach((db) => {
                const y = Math.round(dbToY(db, height)) + 0.5;
                ctx.beginPath();
                ctx.moveTo(0, y);
                ctx.lineTo(width, y);
                ctx.stroke();
                ctx.fillText(`${db}`, width - 24, y - 3);
            });
            TIME_TICKS.forEach((ms) => {
                const x = Math.round(timeToX(ms, width)) + 0.5;
                ctx.beginPath();
                ctx.moveTo(x, 0);
                ctx.lineTo(x, height);
                ctx.stroke();
                ctx.fillText(ms >= 1000 ? `${ms / 1000} s` : `${ms} ms`, x + 4, height - 6);
            });
            // The dry hit, filled from the bottom.
            ctx.beginPath();
            traceCurve(ctx, times, dry, width, height);
            ctx.lineTo(width, height);
            ctx.lineTo(0, height);
            ctx.closePath();
            ctx.fillStyle = withAlpha(css('--text-dim'), 0.12);
            ctx.fill();
            // What the shaper adds or takes, between the dry and the shaped hit.
            ctx.beginPath();
            traceCurve(ctx, times, shaped, width, height);
            [...times].reverse().forEach((ms, index) => {
                const point = times.length - 1 - index;
                ctx.lineTo(timeToX(ms, width), dbToY(dry[point], height));
            });
            ctx.closePath();
            ctx.fillStyle = withAlpha(color, 0.22);
            ctx.fill();
            ctx.strokeStyle = withAlpha(css('--text-dim'), 0.7);
            ctx.setLineDash([3, 3]);
            ctx.beginPath();
            traceCurve(ctx, times, dry, width, height);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.save();
            ctx.strokeStyle = color;
            ctx.lineWidth = 2.5;
            ctx.shadowColor = color;
            ctx.shadowBlur = 10;
            ctx.beginPath();
            traceCurve(ctx, times, shaped, width, height);
            ctx.stroke();
            ctx.restore();
            const attack = shapeNode('attack', params, width, height, onChange);
            const sustain = shapeNode('sustain', params, width, height, onChange);
            drawHalo(ctx, attack.x, attack.y, glow.current.attack, color);
            drawHalo(ctx, sustain.x, sustain.y, glow.current.sustain, SUSTAIN_TINT);
            drawControlNode(ctx, sustain, SUSTAIN_TINT, hot, { alpha: 0.45 });
            drawControlNode(ctx, attack, color, hot, { alpha: 0.45 });
            ctx.fillStyle = css('--text');
            ctx.fillText(
                `Attack ${formatAmount(params.attack)} · ${params.speedMs.toFixed(1)} ms`,
                6,
                14,
            );
            ctx.fillStyle = SUSTAIN_TINT;
            ctx.fillText(
                `Sustain ${formatAmount(params.sustain)} · ${Math.round(params.releaseMs)} ms`,
                6,
                28,
            );
        },
        [params, times, dry, shaped, color, effectId, hot],
    );
    return (
        <canvas
            ref={ref}
            className="display-canvas interactive"
            {...pointer}
            title="Drag a node up or down for its amount, sideways for its time · its ring or the wheel: the attack's focus, the sustain's mix"
        />
    );
}

/**
 * The music over the last seconds: input level filled, output level traced, and below them the
 * gain the attack and the sustain applied in each meter frame, up for a boost and down for a cut.
 */
function TransientHistory({ effectId, color }: { effectId: string; color: string }) {
    const history = useRef({
        input: new Float32Array(HISTORY_LENGTH).fill(Number.NaN),
        output: new Float32Array(HISTORY_LENGTH).fill(Number.NaN),
        attack: new Float32Array(HISTORY_LENGTH),
        sustain: new Float32Array(HISTORY_LENGTH),
        position: 0,
    });
    const missedFrames = useMissedFrames();
    useTelemetry((telemetry: Telemetry, frames: number) => {
        const h = history.current;
        const rings = [h.input, h.output, h.attack, h.sustain];
        h.position = skipHistory(rings, h.position, missedFrames(frames));
        const readings = telemetry.meters.effects[effectId] ?? [];
        h.input[h.position] = gainToDbValue(readings[TRANSIENT_FIELDS.input] ?? 0);
        h.output[h.position] = gainToDbValue(readings[TRANSIENT_FIELDS.output] ?? 0);
        h.attack[h.position] = readings[TRANSIENT_FIELDS.attack] ?? 0;
        h.sustain[h.position] = readings[TRANSIENT_FIELDS.sustain] ?? 0;
        h.position = (h.position + 1) % HISTORY_LENGTH;
    });
    const ref = useCanvas(
        ({ ctx, width, height }) => {
            const h = history.current;
            const levelHeight = height * HISTORY_SPLIT;
            const laneTop = levelHeight + 6;
            const laneMiddle = (laneTop + height) / 2;
            const laneHalf = (height - laneTop) / 2 - 2;
            const levelY = (db: number) =>
                (Math.max(HISTORY_FLOOR_DB, Math.min(0, db)) / HISTORY_FLOOR_DB) * levelHeight;
            const gainY = (db: number) =>
                laneMiddle -
                Math.sign(db) * Math.sqrt(Math.min(1, Math.abs(db) / HISTORY_GAIN_DB)) * laneHalf;
            const step = width / HISTORY_LENGTH;
            const at = (index: number) => (h.position + index) % HISTORY_LENGTH;
            ctx.font = '10px ui-sans-serif, system-ui, sans-serif';
            ctx.strokeStyle = css('--grid');
            ctx.fillStyle = css('--grid-label');
            const levelTicks = [-12, -24, -36];
            levelTicks.forEach((db) => {
                const y = Math.round(levelY(db)) + 0.5;
                ctx.beginPath();
                ctx.moveTo(0, y);
                ctx.lineTo(width, y);
                ctx.stroke();
            });
            ctx.beginPath();
            ctx.moveTo(0, Math.round(laneMiddle) + 0.5);
            ctx.lineTo(width, Math.round(laneMiddle) + 0.5);
            ctx.stroke();
            // Input level, filled; missed frames leave a gap.
            ctx.fillStyle = withAlpha(css('--text-dim'), 0.28);
            for (let index = 0; index < HISTORY_LENGTH; index++) {
                const db = h.input[at(index)];
                if (db > HISTORY_FLOOR_DB) {
                    const y = levelY(db);
                    ctx.fillRect(index * step, y, step + 0.5, levelHeight - y);
                }
            }
            // Output level, traced.
            ctx.strokeStyle = color;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            let drawing = false;
            for (let index = 0; index < HISTORY_LENGTH; index++) {
                const db = h.output[at(index)];
                if (!(db > HISTORY_FLOOR_DB)) {
                    drawing = false;
                    continue;
                }
                const x = index * step + step / 2;
                if (drawing) {
                    ctx.lineTo(x, levelY(db));
                } else {
                    ctx.moveTo(x, levelY(db));
                    drawing = true;
                }
            }
            ctx.stroke();
            // Gains: the attack's bars, with the sustain's narrower ones over them.
            const bars = (values: Float32Array, tint: string, inset: number) => {
                ctx.fillStyle = tint;
                for (let index = 0; index < HISTORY_LENGTH; index++) {
                    const db = values[at(index)];
                    if (Number.isNaN(db) || Math.abs(db) < 0.05) {
                        continue;
                    }
                    const y = gainY(db);
                    ctx.fillRect(
                        index * step + inset,
                        Math.min(y, laneMiddle),
                        Math.max(1, step - inset * 2),
                        Math.abs(y - laneMiddle),
                    );
                }
            };
            bars(h.attack, withAlpha(color, 0.85), 0);
            bars(h.sustain, withAlpha(SUSTAIN_TINT, 0.85), step * 0.3);
            ctx.fillStyle = css('--grid-label');
            levelTicks.forEach((db) => ctx.fillText(`${db}`, 4, levelY(db) - 2));
            ctx.fillText(`+${HISTORY_GAIN_DB} dB`, 4, laneTop + 10);
            ctx.fillText(`-${HISTORY_GAIN_DB} dB`, 4, height - 4);
            ctx.fillStyle = color;
            ctx.fillText('attack', width - 84, laneTop + 10);
            ctx.fillStyle = SUSTAIN_TINT;
            ctx.fillText('sustain', width - 44, laneTop + 10);
        },
        [color],
    );
    return (
        <canvas
            ref={ref}
            className="history-canvas"
            title="Input level filled, output traced; below, the gain of the attack and the sustain"
        />
    );
}

export function TransientEditor({ effect, setParams, color }: EditorProps<'transient'>) {
    const p = effect.params;
    return (
        <div className="editor transient-editor">
            <div className="display split">
                <ShapeDisplay params={p} color={color} effectId={effect.id} onChange={setParams} />
                <TransientHistory effectId={effect.id} color={color} />
            </div>
            <div className="control-row">
                <ControlGroup title="Attack">
                    <Knob
                        spec={SPECS.transientAttack}
                        value={p.attack}
                        onChange={(attack) => setParams({ attack })}
                        color={color}
                        size={64}
                    />
                    <Knob
                        spec={SPECS.transientSpeedMs}
                        value={p.speedMs}
                        onChange={(speedMs) => setParams({ speedMs })}
                        color={color}
                    />
                    <Knob
                        spec={SPECS.transientFocusHz}
                        value={p.focusHz}
                        onChange={(focusHz) => setParams({ focusHz })}
                        color={color}
                    />
                </ControlGroup>
                <ControlGroup title="Sustain">
                    <Knob
                        spec={SPECS.transientSustain}
                        value={p.sustain}
                        onChange={(sustain) => setParams({ sustain })}
                        color={SUSTAIN_TINT}
                        size={64}
                    />
                    <Knob
                        spec={SPECS.transientReleaseMs}
                        value={p.releaseMs}
                        onChange={(releaseMs) => setParams({ releaseMs })}
                        color={SUSTAIN_TINT}
                    />
                </ControlGroup>
                <ControlGroup title="Output">
                    <Knob
                        spec={SPECS.mix}
                        value={p.mix}
                        onChange={(mix) => setParams({ mix })}
                        color={color}
                    />
                    <Knob
                        spec={SPECS.outputDb}
                        value={p.outputDb}
                        onChange={(outputDb) => setParams({ outputDb })}
                        color={color}
                    />
                    <Toggle
                        active={p.clip}
                        onChange={(clip) => setParams({ clip })}
                        color={color}
                        title="Soft-clip the output, so boosted attacks stay below full scale"
                    >
                        Clip
                    </Toggle>
                </ControlGroup>
                <div className="control-note">
                    Attack raises or softens the start of every hit, sustain its tail, at any level.
                    Speed is how long the start counts as the attack; focus keeps hits below it,
                    such as the kick, from triggering the attack.
                </div>
            </div>
        </div>
    );
}
