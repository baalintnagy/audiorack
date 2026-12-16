import {
    BASS_CROSSOVER_HZ,
    EARLY_REFLECTIONS,
    REVERB_READINGS,
    reverbDecayAt,
    reverbScale,
} from '../../dsp/kernels/reverb';
import { SPECS } from '../../shared/effects';
import { ControlGroup, FreezeIcon, Toggle } from '../components/Controls';
import { Knob } from '../components/Knob';
import { drawHandleLine } from '../display/draw';
import { LINE_GRAB, settingHandle, specValue } from '../display/handles';
import { drawControlNode, nodeHandle, type ControlNode } from '../display/node';
import { useCanvasDrag } from '../display/pointer';
import {
    css,
    drawGrid,
    frequencyToX,
    lighten,
    pixelFrequencies,
    strokeCurve,
    withAlpha,
    xToFrequency,
} from '../graph';
import { useTelemetryStore } from '../telemetry';
import { useCanvas } from '../useCanvas';
import {
    drawAxisLabel,
    drawCaption,
    drawGridLine,
    formatSeconds,
    linearScale,
    logScale,
    readingOf,
} from './effectDisplay';
import type { EditorProps } from './types';

/** Decay times the decay graph spans, in seconds. */
const DECAY_MIN = 0.05;
const DECAY_MAX = 40;
const DECAY_LINES = [0.1, 0.25, 0.5, 1, 2, 4, 8, 16];
/** The envelope shows the first moments of the reverb, where its space is heard. */
const ENVELOPE_SECONDS = 0.4;
const ENVELOPE_FLOOR_DB = -60;
/** The envelope's handle for the early reflections sits this far up at full level. */
const EARLY_TOP = 0.12;
const EARLY_BOTTOM = 0.75;
/**
 * The bands light the decay curve by their balance: the loudest fully, one this far below it
 * not at all; the whole glow fades out as the reverb falls toward the floor.
 */
const GLOW_RANGE_DB = 18;
const GLOW_FLOOR_DB = -60;
/** The designed tail peaks at this level on the envelope. */
const DESIGNED_PEAK_DB = -20;

export function ReverbEditor({ effect, setParams, color }: EditorProps<'reverb'>) {
    const p = effect.params;
    const store = useTelemetryStore();

    // Decay by frequency: the node sets the damping across and the decay up, its ring the bass.
    const decayNode = (
        width: number,
        height: number,
    ): ControlNode<{ dampingHz?: number; decayS?: number }> => {
        const y = logScale(DECAY_MIN, DECAY_MAX, height, 12, true);
        return {
            x: frequencyToX(p.dampingHz, width),
            y: y.toPixel(p.decayS),
            atX: (x) => ({ dampingHz: specValue(SPECS.reverbDampingHz, xToFrequency(x, width)) }),
            atY: (py) => ({ decayS: specValue(SPECS.reverbDecayS, y.fromPixel(py)) }),
            apply: (patch) => setParams(patch),
            ring: {
                spec: SPECS.reverbBass,
                value: p.bassRatio,
                onChange: (bassRatio) => setParams({ bassRatio }),
            },
            reset: {
                node: () =>
                    setParams({
                        decayS: SPECS.reverbDecayS.default,
                        dampingHz: SPECS.reverbDampingHz.default,
                        bassRatio: SPECS.reverbBass.default,
                    }),
                x: () => setParams({ dampingHz: SPECS.reverbDampingHz.default }),
                y: () => setParams({ decayS: SPECS.reverbDecayS.default }),
            },
            across: { left: 0, right: width },
            down: { top: 0, bottom: height },
        };
    };

    const { handlers: decayPointer, hot: decayHot } = useCanvasDrag((point) =>
        nodeHandle(point, decayNode(point.width, point.height)),
    );

    const decayRef = useCanvas(
        ({ ctx, width, height, telemetry }) => {
            const sampleRate = telemetry?.sampleRate ?? store.sampleRate;
            const y = logScale(DECAY_MIN, DECAY_MAX, height, 12, true);
            drawGrid(ctx, width, height);
            DECAY_LINES.forEach((seconds) => {
                drawGridLine(ctx, y.toPixel(seconds), width, false, seconds === 1);
                drawAxisLabel(
                    ctx,
                    formatSeconds(seconds),
                    width - 4,
                    y.toPixel(seconds) - 3,
                    'end',
                );
            });
            // The lows below the crossover decay at the bass ratio.
            const bass = frequencyToX(BASS_CROSSOVER_HZ, width);
            ctx.fillStyle = withAlpha(color, 0.05);
            ctx.fillRect(0, 0, bass, height);
            const frequencies = pixelFrequencies(width);
            const decays = Float32Array.from(frequencies, (frequency) =>
                Math.min(DECAY_MAX, reverbDecayAt(p, frequency, sampleRate)),
            );
            // The reverb ringing now: each band lights the curve's area by its share.
            const bands = [
                [0, bass, REVERB_READINGS.low],
                [bass, frequencyToX(Math.max(p.dampingHz, 400), width), REVERB_READINGS.mid],
                [frequencyToX(Math.max(p.dampingHz, 400), width), width, REVERB_READINGS.high],
            ] as const;
            ctx.save();
            ctx.beginPath();
            ctx.moveTo(0, height);
            decays.forEach((decay, index) =>
                ctx.lineTo((index / (decays.length - 1)) * width, y.toPixel(decay)),
            );
            ctx.lineTo(width, height);
            ctx.closePath();
            ctx.clip();
            const levels = bands.map(
                ([, , reading]) => readingOf(telemetry, effect.id, reading) ?? -Infinity,
            );
            const loudest = Math.max(...levels);
            const presence = Math.min(1, Math.max(0, (loudest - GLOW_FLOOR_DB) / 30));
            bands.forEach(([left, right], index) => {
                const share = Math.max(0, 1 - (loudest - levels[index]) / GLOW_RANGE_DB);
                if (share > 0 && presence > 0) {
                    ctx.fillStyle = withAlpha(color, 0.32 * share * presence);
                    ctx.fillRect(left, 0, right - left, height);
                }
            });
            ctx.restore();
            strokeCurve(ctx, frequencies, decays, width, y.toPixel, {
                stroke: p.freeze ? css('--text-dim') : color,
                lineWidth: 2.5,
                fill: withAlpha(color, p.freeze ? 0.05 : 0.14),
                baseline: height,
                glow: !p.freeze,
            });
            drawControlNode(ctx, decayNode(width, height), color, decayHot);
            drawCaption(
                ctx,
                p.freeze
                    ? 'FROZEN · the tail holds'
                    : `Decay ${formatSeconds(p.decayS)} · bass ×${p.bassRatio.toFixed(2)}`,
                10,
                18,
                p.freeze ? css('--text-dim') : color,
            );
        },
        [p, color, decayHot, effect.id],
    );

    // Envelope: the predelay line, and a node for the early reflections: across for the size of
    // the room, which spreads them, up for their level, its ring for the diffusion.
    const envelope = (width: number, height: number) => {
        const x = linearScale(0, ENVELOPE_SECONDS, width, 0);
        const level = linearScale(0, 100, height, 0, true);
        const span = EARLY_REFLECTIONS[EARLY_REFLECTIONS.length - 1][0] / 1000;
        const predelay = p.predelayMs / 1000;
        const earlyY = (early: number) =>
            height * (EARLY_BOTTOM - (EARLY_BOTTOM - EARLY_TOP) * (early / 100));
        const node: ControlNode<{ size?: number; early?: number }> = {
            x: x.toPixel(predelay + span * reverbScale(p.size)),
            y: earlyY(p.early),
            atX: (px) => {
                const scale = (x.fromPixel(px) - predelay) / span;
                return { size: specValue(SPECS.reverbSize, ((scale - 0.35) / 1.25) * 100) };
            },
            atY: (py) => ({
                early: specValue(
                    SPECS.early,
                    ((EARLY_BOTTOM - py / height) / (EARLY_BOTTOM - EARLY_TOP)) * 100,
                ),
            }),
            apply: (patch) => setParams(patch),
            ring: {
                spec: SPECS.diffusion,
                value: p.diffusion,
                onChange: (diffusion) => setParams({ diffusion }),
            },
            reset: {
                node: () =>
                    setParams({
                        size: SPECS.reverbSize.default,
                        early: SPECS.early.default,
                        diffusion: SPECS.diffusion.default,
                    }),
                x: () => setParams({ size: SPECS.reverbSize.default }),
                y: () => setParams({ early: SPECS.early.default }),
            },
            across: { left: x.toPixel(predelay), right: width },
            down: { top: 0, bottom: height },
        };
        return { x, level, node, predelayX: x.toPixel(predelay) };
    };

    const { handlers: envelopePointer, hot: envelopeHot } = useCanvasDrag((point) => {
        const { x, node, predelayX } = envelope(point.width, point.height);
        const handle = nodeHandle(point, node);
        if (handle) {
            return handle;
        }
        if (Math.abs(point.x - predelayX) <= LINE_GRAB) {
            return settingHandle({
                id: 'predelay',
                cursor: 'ew-resize',
                spec: SPECS.reverbPredelayMs,
                value: p.predelayMs,
                toValue: (to) => x.fromPixel(to.x) * 1000,
                onChange: (predelayMs) => setParams({ predelayMs }),
            });
        }
        return undefined;
    });

    const envelopeRef = useCanvas(
        ({ ctx, width, height, telemetry }) => {
            const { x, node, predelayX } = envelope(width, height);
            const toY = (db: number) => (db / ENVELOPE_FLOOR_DB) * (height - 16);
            [0.1, 0.2, 0.3].forEach((seconds) => {
                drawGridLine(ctx, x.toPixel(seconds), height, true);
                drawAxisLabel(ctx, formatSeconds(seconds), x.toPixel(seconds) + 3, height - 4);
            });
            [-12, -24, -36, -48].forEach((db) => drawGridLine(ctx, toY(db), width, false));
            // Predelay: silence before the room answers.
            ctx.fillStyle = withAlpha(color, 0.06);
            ctx.fillRect(0, 0, predelayX, height);
            drawHandleLine(
                ctx,
                [
                    [predelayX, 0],
                    [predelayX, height],
                ],
                { color, base: withAlpha(color, 0.6), hot: envelopeHot === 'predelay' },
            );
            drawAxisLabel(ctx, `${Math.round(p.predelayMs)} ms`, predelayX + 4, 14);
            const predelay = p.predelayMs / 1000;
            const scale = reverbScale(p.size);
            // The tail builds up as the echoes multiply, then falls at the decay rate.
            const onset = predelay + 0.006 * scale;
            const buildUp = 0.02 + 0.06 * scale * (1.2 - p.diffusion / 100);
            ctx.beginPath();
            ctx.moveTo(x.toPixel(onset), height);
            for (let px = Math.floor(x.toPixel(onset)); px <= width; px += 2) {
                const t = x.fromPixel(px) - onset;
                const rise = Math.min(1, t / buildUp);
                const db = DESIGNED_PEAK_DB + (-60 * t) / Math.max(0.05, p.freeze ? 1e9 : p.decayS);
                const levelDb = db + 20 * Math.log10(Math.max(1e-3, rise));
                ctx.lineTo(px, Math.min(height, toY(Math.max(ENVELOPE_FLOOR_DB, levelDb))));
            }
            ctx.lineTo(width, height);
            ctx.closePath();
            ctx.fillStyle = withAlpha(color, 0.18);
            ctx.fill();
            ctx.strokeStyle = withAlpha(color, 0.7);
            ctx.lineWidth = 1.5;
            ctx.stroke();
            // Early reflections, each at its time and level, in a lighter shade than the tail.
            const earlyColor = lighten(color, 0.35);
            EARLY_REFLECTIONS.forEach(([time, gain]) => {
                const rx = x.toPixel(predelay + (time / 1000) * scale);
                const db = 20 * Math.log10(gain * (p.early / 100) + 1e-4);
                const top = toY(Math.max(ENVELOPE_FLOOR_DB, db));
                ctx.fillStyle = withAlpha(earlyColor, 0.9);
                ctx.fillRect(rx - 0.75, top, 1.5, height - top);
            });
            // The reverb's own output level now, as a bar at the right edge.
            const peak = readingOf(telemetry, effect.id, 0);
            if (peak !== undefined && peak > ENVELOPE_FLOOR_DB) {
                const top = toY(Math.min(0, peak));
                ctx.fillStyle = withAlpha(color, 0.5);
                ctx.fillRect(width - 6, top, 4, height - top);
            }
            drawControlNode(ctx, node, color, envelopeHot);
            drawAxisLabel(ctx, 'Early', node.x, node.y - 20, 'center');
        },
        [p, color, envelopeHot, effect.id],
    );

    return (
        <div className="editor reverb-editor">
            <div className="display split">
                <canvas
                    ref={decayRef}
                    className="display-canvas interactive"
                    title="Decay by frequency · drag the node up for decay, sideways for damping · its ring or the wheel for the bass"
                    {...decayPointer}
                />
                <canvas
                    ref={envelopeRef}
                    className="effect-side-canvas"
                    title="The first 400 ms · drag the line for predelay · drag the node sideways for size, up for early reflections · its ring for diffusion"
                    {...envelopePointer}
                />
            </div>
            <div className="control-row">
                <ControlGroup title="Decay">
                    <Knob
                        spec={SPECS.reverbDecayS}
                        value={p.decayS}
                        onChange={(decayS) => setParams({ decayS })}
                        color={color}
                        size={58}
                    />
                    <Knob
                        spec={SPECS.reverbDampingHz}
                        value={p.dampingHz}
                        onChange={(dampingHz) => setParams({ dampingHz })}
                        color={color}
                    />
                    <Knob
                        spec={SPECS.reverbBass}
                        value={p.bassRatio}
                        onChange={(bassRatio) => setParams({ bassRatio })}
                        color={color}
                    />
                    <Knob
                        spec={SPECS.modulation}
                        value={p.modulation}
                        onChange={(modulation) => setParams({ modulation })}
                        color={color}
                    />
                    <div className="stack">
                        <Toggle
                            active={p.freeze}
                            onChange={(freeze) => setParams({ freeze })}
                            color={color}
                            title="Hold the tail forever and let no new sound in"
                        >
                            <FreezeIcon /> Freeze
                        </Toggle>
                    </div>
                </ControlGroup>
                <ControlGroup title="Space">
                    <Knob
                        spec={SPECS.reverbPredelayMs}
                        value={p.predelayMs}
                        onChange={(predelayMs) => setParams({ predelayMs })}
                        color={color}
                    />
                    <Knob
                        spec={SPECS.reverbSize}
                        value={p.size}
                        onChange={(size) => setParams({ size })}
                        color={color}
                    />
                    <Knob
                        spec={SPECS.early}
                        value={p.early}
                        onChange={(early) => setParams({ early })}
                        color={color}
                    />
                    <Knob
                        spec={SPECS.diffusion}
                        value={p.diffusion}
                        onChange={(diffusion) => setParams({ diffusion })}
                        color={color}
                    />
                </ControlGroup>
                <ControlGroup title="Output">
                    <Knob
                        spec={SPECS.wetLowCut}
                        value={p.lowCutHz}
                        onChange={(lowCutHz) => setParams({ lowCutHz })}
                        color={color}
                    />
                    <Knob
                        spec={SPECS.wetHighCut}
                        value={p.highCutHz}
                        onChange={(highCutHz) => setParams({ highCutHz })}
                        color={color}
                    />
                    <Knob
                        spec={SPECS.width}
                        value={p.width}
                        onChange={(width) => setParams({ width })}
                        color={color}
                    />
                    <Knob
                        spec={SPECS.wetMix}
                        value={p.mix}
                        onChange={(mix) => setParams({ mix })}
                        color={color}
                    />
                </ControlGroup>
            </div>
        </div>
    );
}
