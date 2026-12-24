import { useMemo } from 'react';
import { cascadeMagnitude, type BiquadCoefficients } from '../../dsp/biquad';
import {
    drawControlNode,
    nodeHandle,
    ringWheel,
    type ControlNode,
    type NodeLayout,
} from '../display/node';
import { useCanvasDrag } from '../display/pointer';
import { EFFECT_DISPLAY } from '../hints/info';
import {
    changedLevels,
    dbToY,
    drawGrid,
    drawSignalSpectra,
    frequencyToX,
    pixelFrequencies,
    spectrumGlow,
    strokeCurve,
    throughCurve,
    xToFrequency,
    yToDb,
} from '../graph';
import type { SignalReading } from '../../shared/messages';
import { signalOf, useTelemetryStore } from '../telemetry';
import { useCanvas, type CanvasFrame } from '../useCanvas';
import { clamp } from '../../dsp/util';

/** The area under a curve is large, so it is lit more softly than the gap to 0 dB. */
const UNDER_CURVE = { base: 0.05, reach: 0.4 };

/**
 * A node on the response graph. Dragging sets its frequency and level; its `ring` controls a
 * third setting, shown around it.
 */
interface GraphNode {
    frequency: number;
    db: number;
    onDrag: (frequency: number, db: number) => void;
    ring: NodeLayout['ring'];
    /**
     * Dotted guides from the handle to the axes whose reading is the setting: the frequency
     * scale below, the level scale at the side.
     */
    guides?: { frequency?: boolean; level?: boolean };
    /** Double-click on the display: restores all three settings. */
    onReset: () => void;
}

/**
 * The control node of a {@link GraphNode} on a graph of the given size and level range. Its
 * guides, when shown, run from top to bottom and across the whole graph; each resets all three
 * settings like the node.
 */
function controlNode(
    node: GraphNode,
    width: number,
    height: number,
    range: number,
): ControlNode<{ frequency?: number; db?: number }> {
    return {
        x: frequencyToX(node.frequency, width),
        y: dbToY(node.db, height, range),
        atX: (x) => ({ frequency: clamp(xToFrequency(x, width), 20, 20000) }),
        atY: (y) => ({ db: clamp(yToDb(y, height, range), -range, range) }),
        apply: ({ frequency = node.frequency, db = node.db }) => node.onDrag(frequency, db),
        ring: node.ring,
        reset: { node: node.onReset, x: node.onReset, y: node.onReset },
        across: node.guides?.level ? { left: 0, right: width } : undefined,
        down: node.guides?.frequency ? { top: 0, bottom: height } : undefined,
    };
}

/**
 * What the curve's area shows, lit where the sound is: `change`, between the curve and 0 dB,
 * what the effect takes away or adds; `output`, under the curve, what comes out; `part`, under
 * the curve, the part of the sound that the curve lets through, for a filter beside the signal.
 */
type CurveGlow = 'change' | 'output' | 'part';

/** The spectrum that lights the area of a curve with the given response, in dB. */
function glowLevels(
    glow: CurveGlow,
    signal: SignalReading | undefined,
    response: Float32Array,
): number[] | undefined {
    switch (glow) {
        case 'change':
            return changedLevels(signal);
        case 'output':
            return signal?.post;
        case 'part':
            return throughCurve(signal?.pre ?? signal?.post, response);
    }
}

/**
 * Frequency-response display over the live spectra of the effect's own output and, for effects
 * that report it, its input, with an optional handle.
 */
export function ResponseGraph({
    effectId,
    sections,
    color,
    range = 24,
    glow = 'change',
    node,
    underlay,
    overlay,
    deps,
    title,
    info = EFFECT_DISPLAY,
}: {
    /** The effect whose own spectra are drawn behind the curve. */
    effectId: string;
    sections: (sampleRate: number) => BiquadCoefficients[];
    color: string;
    range?: number;
    glow?: CurveGlow;
    node?: GraphNode;
    /** Draws over the spectra, under the response curve. */
    underlay?: (frame: CanvasFrame) => void;
    /** Draws over the response curve, under the handle. */
    overlay?: (frame: CanvasFrame) => void;
    deps: unknown[];
    title?: string;
    /** The story its hint tells: the effect's display, unless it is a side graph. */
    info?: string;
}) {
    const store = useTelemetryStore();
    const frequenciesFor = useMemo(() => {
        let cache: { width: number; values: Float32Array } | undefined;
        return (width: number) => {
            if (!cache || cache.width !== width) {
                cache = { width, values: pixelFrequencies(width) };
            }
            return cache.values;
        };
    }, []);

    const { handlers: pointer, hot } = useCanvasDrag((point) => {
        if (!node) {
            return undefined;
        }
        const control = controlNode(node, point.width, point.height, range);
        // Away from the node and its guides, a press moves the node to the pointer.
        return (
            nodeHandle(point, control) ?? {
                cursor: '',
                drag: (to) => control.apply({ ...control.atX(to.x), ...control.atY(to.y) }),
                reset: node.onReset,
                wheel: ringWheel(control),
            }
        );
    });

    const ref = useCanvas(
        (frame) => {
            const { ctx, width, height, telemetry } = frame;
            const sampleRate = telemetry?.sampleRate ?? store.sampleRate;
            const toY = (db: number) => dbToY(db, height, range);
            drawGrid(ctx, width, height, { dbRange: range, dbStep: range / 4 });
            const signal = signalOf(telemetry, effectId);
            drawSignalSpectra(ctx, signal, width, height);
            underlay?.(frame);
            const frequencies = frequenciesFor(width);
            const coefficients = sections(sampleRate);
            const response = Float32Array.from(frequencies, (frequency) =>
                Math.max(
                    -range * 2,
                    20 *
                        Math.log10(
                            Math.max(cascadeMagnitude(coefficients, frequency, sampleRate), 1e-6),
                        ),
                ),
            );
            strokeCurve(ctx, frequencies, response, width, toY, {
                stroke: color,
                lineWidth: 2.5,
                fill: spectrumGlow(
                    ctx,
                    glowLevels(glow, signal, response),
                    width,
                    color,
                    glow === 'change' ? undefined : UNDER_CURVE,
                ),
                baseline: glow === 'change' ? toY(0) : height,
                glow: true,
            });
            overlay?.(frame);
            if (node) {
                drawControlNode(ctx, controlNode(node, width, height, range), color, hot);
            }
        },
        [range, color, hot, glow, ...deps],
    );

    return (
        <canvas
            ref={ref}
            className={`display-canvas ${node ? 'interactive' : ''}`}
            title={title}
            data-info={info}
            {...pointer}
        />
    );
}
