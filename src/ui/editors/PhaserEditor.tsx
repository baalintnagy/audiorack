import { useMemo } from 'react';
import { phaserMagnitude, phaserSweep } from '../../dsp/kernels/phaser';
import { PHASER_STAGES, SPECS, type PhaserParams } from '../../shared/effects';
import { ControlGroup, Segmented } from '../components/Controls';
import { Knob } from '../components/Knob';
import { specValue } from '../display/handles';
import { drawControlNode, nodeHandle, type ControlNode } from '../display/node';
import { useCanvasDrag } from '../display/pointer';
import {
    dbToY,
    drawGrid,
    drawSignalSpectra,
    frequencyToX,
    pixelFrequencies,
    strokeCurve,
    withAlpha,
    xToFrequency,
    yToDb,
} from '../graph';
import { signalOf, useTelemetryStore } from '../telemetry';
import { useCanvas } from '../useCanvas';
import { drawCaption, readingOf } from './specialDisplay';
import type { EditorProps } from './types';

const RANGE = 24;
/** Feedback on the vertical axis: full feedback this many dB from the center. */
const FEEDBACK_DB = 20;

/** The frequency the node sits at: the phaser's center, or the flanger's first notch. */
function nodeFrequency(p: PhaserParams): number {
    return p.mode === 'phaser' ? p.frequency : 500 / p.delayMs;
}

function responseDb(p: PhaserParams, lfo: number, frequency: number, sampleRate: number) {
    return Math.max(
        -RANGE * 2,
        20 * Math.log10(Math.max(1e-4, phaserMagnitude(p, lfo, frequency, sampleRate))),
    );
}

export function PhaserEditor({ effect, setParams, color }: EditorProps<'phaser'>) {
    const p = effect.params;
    const store = useTelemetryStore();
    const flanger = p.mode === 'flanger';
    const frequenciesFor = useMemo(() => {
        let cache: { width: number; values: Float32Array } | undefined;
        return (width: number) => {
            if (!cache || cache.width !== width) {
                cache = { width, values: pixelFrequencies(width) };
            }
            return cache.values;
        };
    }, []);

    // The node: sideways for where the sweep is centered, up for feedback, its ring the depth.
    const node = (width: number, height: number): ControlNode<Partial<PhaserParams>> => ({
        x: frequencyToX(nodeFrequency(p), width),
        y: dbToY((p.feedback / SPECS.phaserFeedback.max) * FEEDBACK_DB, height, RANGE),
        atX: (x) => {
            const frequency = xToFrequency(x, width);
            return flanger
                ? { delayMs: specValue(SPECS.flangerDelayMs, 500 / frequency) }
                : { frequency: specValue(SPECS.phaserFrequency, frequency) };
        },
        atY: (y) => ({
            feedback: specValue(
                SPECS.phaserFeedback,
                (yToDb(y, height, RANGE) / FEEDBACK_DB) * SPECS.phaserFeedback.max,
            ),
        }),
        apply: (patch) => setParams(patch),
        ring: { spec: SPECS.sweepDepth, value: p.depth, onChange: (depth) => setParams({ depth }) },
        reset: {
            node: () =>
                setParams({
                    frequency: SPECS.phaserFrequency.default,
                    delayMs: SPECS.flangerDelayMs.default,
                    feedback: SPECS.phaserFeedback.default,
                    depth: SPECS.sweepDepth.default,
                }),
            x: () =>
                setParams(
                    flanger
                        ? { delayMs: SPECS.flangerDelayMs.default }
                        : { frequency: SPECS.phaserFrequency.default },
                ),
            y: () => setParams({ feedback: SPECS.phaserFeedback.default }),
        },
        across: { left: 0, right: width },
        down: { bottom: height },
    });

    const { handlers: pointer, hot } = useCanvasDrag((point) =>
        nodeHandle(point, node(point.width, point.height)),
    );

    const ref = useCanvas(
        ({ ctx, width, height, telemetry }) => {
            const sampleRate = telemetry?.sampleRate ?? store.sampleRate;
            const toY = (db: number) => dbToY(db, height, RANGE);
            drawGrid(ctx, width, height, { dbRange: RANGE, dbStep: RANGE / 4 });
            drawSignalSpectra(ctx, signalOf(telemetry, effect.id), width, height);
            // The range the sweep covers.
            const low = frequencyToX(
                flanger ? 500 / phaserSweep(p, -1) : phaserSweep(p, -1),
                width,
            );
            const high = frequencyToX(flanger ? 500 / phaserSweep(p, 1) : phaserSweep(p, 1), width);
            ctx.fillStyle = withAlpha(color, 0.06);
            ctx.fillRect(Math.min(low, high), 0, Math.abs(high - low), height);
            const frequencies = frequenciesFor(width);
            const curve = (lfo: number) =>
                Float32Array.from(frequencies, (frequency) =>
                    responseDb(p, lfo, frequency, sampleRate),
                );
            // The right channel, where its LFO is now, thin behind the left.
            const right = readingOf(telemetry, effect.id, 1) ?? 0;
            strokeCurve(ctx, frequencies, curve(right), width, toY, {
                stroke: withAlpha(color, 0.45),
                lineWidth: 1.2,
            });
            const left = readingOf(telemetry, effect.id, 0) ?? 0;
            strokeCurve(ctx, frequencies, curve(left), width, toY, {
                stroke: color,
                lineWidth: 2.5,
                fill: withAlpha(color, 0.12),
                baseline: toY(0),
                glow: true,
            });
            drawControlNode(ctx, node(width, height), color, hot);
            const where = flanger ? `${p.delayMs.toFixed(2)} ms` : `${Math.round(p.frequency)} Hz`;
            drawCaption(
                ctx,
                `${flanger ? 'Flanger' : `Phaser · ${p.stages} stages`} · ${where} · fb ${Math.round(p.feedback)}%`,
                10,
                18,
                color,
            );
        },
        [p, color, hot],
    );

    return (
        <div className="editor phaser-editor">
            <div className="display">
                <canvas
                    ref={ref}
                    className="display-canvas interactive"
                    title="The response where the LFO is now, the right channel thin · drag the node sideways for the sweep's center, up for feedback · its ring or the wheel for depth"
                    {...pointer}
                />
            </div>
            <div className="control-row">
                <ControlGroup title="Mode">
                    <div className="stack">
                        <Segmented
                            value={p.mode}
                            label="Mode"
                            options={[
                                {
                                    value: 'phaser',
                                    label: 'Phaser',
                                    title: 'Swept all-pass notches',
                                },
                                { value: 'flanger', label: 'Flanger', title: 'Swept comb filter' },
                            ]}
                            onChange={(mode) => setParams({ mode })}
                            color={color}
                        />
                        {flanger ? (
                            <Segmented
                                value={p.lfoShape}
                                label="LFO"
                                options={[
                                    { value: 'sine', label: 'Sine' },
                                    { value: 'triangle', label: 'Tri' },
                                ]}
                                onChange={(lfoShape) => setParams({ lfoShape })}
                                color={color}
                            />
                        ) : (
                            <Segmented
                                value={p.stages}
                                label="Stages"
                                options={PHASER_STAGES.map((value) => ({
                                    value,
                                    label: `${value}`,
                                    title: `${value / 2} notch${value > 2 ? 'es' : ''}`,
                                }))}
                                onChange={(stages) => setParams({ stages })}
                                color={color}
                            />
                        )}
                    </div>
                    {flanger ? (
                        <Knob
                            spec={SPECS.flangerDelayMs}
                            value={p.delayMs}
                            onChange={(delayMs) => setParams({ delayMs })}
                            color={color}
                        />
                    ) : (
                        <Knob
                            spec={SPECS.phaserFrequency}
                            value={p.frequency}
                            onChange={(frequency) => setParams({ frequency })}
                            color={color}
                        />
                    )}
                    <Knob
                        spec={SPECS.phaserFeedback}
                        value={p.feedback}
                        onChange={(feedback) => setParams({ feedback })}
                        color={color}
                    />
                </ControlGroup>
                <ControlGroup title="LFO">
                    <Knob
                        spec={SPECS.phaserRate}
                        value={p.rate}
                        onChange={(rate) => setParams({ rate })}
                        color={color}
                    />
                    <Knob
                        spec={SPECS.sweepDepth}
                        value={p.depth}
                        onChange={(depth) => setParams({ depth })}
                        color={color}
                    />
                    <Knob
                        spec={SPECS.stereoPhase}
                        value={p.stereo}
                        onChange={(stereo) => setParams({ stereo })}
                        color={color}
                    />
                    {!flanger && (
                        <div className="stack">
                            <Segmented
                                value={p.lfoShape}
                                options={[
                                    { value: 'sine', label: 'Sine' },
                                    { value: 'triangle', label: 'Tri' },
                                ]}
                                onChange={(lfoShape) => setParams({ lfoShape })}
                                color={color}
                            />
                        </div>
                    )}
                </ControlGroup>
                <ControlGroup title="Mix">
                    <Knob
                        spec={SPECS.blendMix}
                        value={p.mix}
                        onChange={(mix) => setParams({ mix })}
                        color={color}
                    />
                </ControlGroup>
            </div>
        </div>
    );
}
