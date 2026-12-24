import { useMemo } from 'react';
import { stereoizerCurves, STEREOIZER_MOVEMENT } from '../../../dsp/kernels/stereoizer';
import {
    SPECS,
    STEREOIZER_BANDS,
    type NumberSpec,
    type StereoizerParams,
} from '../../../shared/effects';
import { logFrequencies, SPECTRUM_BINS } from '../../../shared/spectrum';
import { ControlGroup, Segmented, Stack } from '../../components/Controls';
import { Knob } from '../../components/Knob';
import { drawHandleLine } from '../../display/draw';
import { LINE_GRAB, settingHandle } from '../../display/handles';
import { useCanvasDrag, type CanvasPoint, type DragHandle } from '../../display/pointer';
import {
    dbToY,
    drawGrid,
    drawSignalSpectra,
    drawSpectrum,
    frequencyToX,
    spectrumShare,
    strokeCurve,
    tracePath,
    withAlpha,
    xToFrequency,
    yToDb,
} from '../../graph';
import { signalOf, useTelemetryStore } from '../../telemetry';
import { useCanvas } from '../../useCanvas';
import { drawAxisLabel, drawCaption, readingOf } from '../shared/effectDisplay';
import { bindParams, type EditorProps } from '../types';
import { FrequencyImage } from './StereoFrequencyImage';

/** The gain at the top of the graph; a channel gains 6 dB at most. */
const RANGE_DB = 9;
/** Where the channels' gains are worked out: at every bin of the spectrum and halfway between. */
const CURVE_FREQUENCIES = logFrequencies(SPECTRUM_BINS * 2 - 1);
/** Spectrum bins from one color stop of the glow between the channels to the next. */
const GLOW_STEP = 4;
/** Room a cut's label needs to the right of its line; closer to the edge it moves to the left. */
const LABEL_ROOM = 56;

/** The most a channel can gain at `amount`: where the side adds to it in full. */
function amountToDb(amount: number): number {
    return 20 * Math.log10(1 + amount / 100);
}

function dbToAmount(db: number): number {
    return (Math.pow(10, db / 20) - 1) * 100;
}

function modeCaption(p: StereoizerParams): string {
    switch (p.mode) {
        case 'diffuse':
            return `Diffuse ${Math.round(p.diffusion)}%`;
        case 'delay':
            return `Delay ${p.delayMs.toFixed(1)} ms`;
        case 'bands':
            return `${p.bands} bands`;
    }
}

type Lines = Pick<StereoizerParams, 'amount' | 'lowCutHz' | 'highCutHz'>;

/**
 * The line under the pointer: the low or the high cut of the side, or across the graph the
 * amount, at the most the channels can gain. Where lines cross, the nearest is taken.
 */
export function stereoizerLineHandle(
    point: CanvasPoint,
    p: Lines,
    onChange: (patch: Partial<Lines>) => void,
): DragHandle | undefined {
    const { x, y, width, height } = point;
    const cut = (key: 'lowCutHz' | 'highCutHz', spec: NumberSpec) => ({
        distance: Math.abs(x - frequencyToX(p[key], width)),
        handle: settingHandle({
            id: key,
            cursor: 'ew-resize',
            spec,
            value: p[key],
            toValue: (to) => xToFrequency(to.x, width),
            onChange: (value) => onChange({ [key]: value }),
        }),
    });
    const lines = [
        cut('lowCutHz', SPECS.stereoizerLowCut),
        cut('highCutHz', SPECS.wetHighCut),
        {
            distance: Math.abs(y - dbToY(amountToDb(p.amount), height, RANGE_DB)),
            handle: settingHandle({
                id: 'amount',
                cursor: 'ns-resize',
                spec: SPECS.stereoizerAmount,
                value: p.amount,
                toValue: (to) => dbToAmount(yToDb(to.y, height, RANGE_DB)),
                onChange: (amount) => onChange({ amount }),
            }),
        },
    ];
    const nearest = lines.reduce((best, line) => (line.distance < best.distance ? line : best));
    return nearest.distance <= LINE_GRAB ? nearest.handle : undefined;
}

export function StereoizerEditor({ effect, setParams, color }: EditorProps<'stereoizer'>) {
    const p = effect.params;
    const { bind } = bindParams(p, setParams);
    const { sampleRate } = useTelemetryStore();
    const curvesAt = useMemo(
        () => stereoizerCurves(p, CURVE_FREQUENCIES, sampleRate),
        [p, sampleRate],
    );

    const { handlers: pointer, hot } = useCanvasDrag((point) =>
        stereoizerLineHandle(point, p, setParams),
    );

    const ref = useCanvas(
        ({ ctx, width, height, telemetry }) => {
            // Where the LFO has moved the image now; still while nothing is processed.
            const gains = curvesAt(readingOf(telemetry, effect.id, STEREOIZER_MOVEMENT) ?? 0);
            const toY = (db: number) => dbToY(Math.max(db, -RANGE_DB), height, RANGE_DB);
            const toX = (index: number) => frequencyToX(CURVE_FREQUENCIES[index], width);
            drawGrid(ctx, width, height, { dbRange: RANGE_DB, dbStep: RANGE_DB / 3 });

            // The sound, and in color over it the side made from it now: it rises with the
            // amount and thins out past the cuts.
            const signal = signalOf(telemetry, effect.id);
            drawSignalSpectra(ctx, signal, width, height);
            const side = signal?.post?.map((level, bin) => level + gains.side[bin * 2]);
            drawSpectrum(ctx, side, width, height, withAlpha(color, 0.2), withAlpha(color, 0.7));

            // The gap between the channels lights up where that side is sounding.
            const glow = ctx.createLinearGradient(0, 0, width, 0);
            for (let bin = 0; bin < SPECTRUM_BINS; bin += GLOW_STEP) {
                const share = side ? spectrumShare(side[bin], bin) : 0;
                glow.addColorStop(bin / (SPECTRUM_BINS - 1), withAlpha(color, 0.12 + 0.6 * share));
            }
            ctx.beginPath();
            tracePath(ctx, CURVE_FREQUENCIES.length, toX, (index) => toY(gains.left[index]));
            for (let index = CURVE_FREQUENCIES.length - 1; index >= 0; index--) {
                ctx.lineTo(toX(index), toY(gains.right[index]));
            }
            ctx.closePath();
            ctx.fillStyle = glow;
            ctx.fill();

            // The left channel solid, the right dashed, as in the other stereo displays.
            strokeCurve(ctx, CURVE_FREQUENCIES, gains.left, width, toY, {
                stroke: color,
                lineWidth: 2.5,
                glow: true,
            });
            ctx.save();
            ctx.setLineDash([4, 4]);
            strokeCurve(ctx, CURVE_FREQUENCIES, gains.right, width, toY, {
                stroke: withAlpha(color, 0.7),
                lineWidth: 1.5,
            });
            ctx.restore();

            // Past the cuts the sound stays in the center.
            const lowX = frequencyToX(p.lowCutHz, width);
            const highX = frequencyToX(p.highCutHz, width);
            ctx.fillStyle = 'rgb(0 0 0 / 28%)';
            ctx.fillRect(0, 0, lowX, height);
            ctx.fillRect(highX, 0, width - highX, height);

            const line = (id: string, from: [number, number], to: [number, number]) =>
                drawHandleLine(ctx, [from, to], {
                    color,
                    base: withAlpha(color, 0.7),
                    hot: hot === id,
                });
            const amountY = toY(amountToDb(p.amount));
            line('amount', [0, amountY], [width, amountY]);
            line('lowCutHz', [lowX, 0], [lowX, height]);
            line('highCutHz', [highX, 0], [highX, height]);
            const cutLabel = (text: string, x: number) => {
                const fits = x + LABEL_ROOM < width;
                drawAxisLabel(ctx, text, fits ? x + 4 : x - 4, 30, fits ? 'start' : 'end');
            };
            cutLabel('Low Cut', lowX);
            cutLabel('High Cut', highX);
            drawAxisLabel(ctx, `Amount ${Math.round(p.amount)}%`, 10, amountY - 5);
            drawCaption(ctx, modeCaption(p), 10, 16, color);
            drawAxisLabel(ctx, 'left solid, right dashed', 10, 30);
        },
        [p, curvesAt, color, hot, effect.id],
    );

    return (
        <div className="editor stereoizer-editor">
            <div className="display split">
                <canvas
                    data-info="display"
                    ref={ref}
                    className="display-canvas interactive"
                    title="What each channel gains, over the sound and the side made from it"
                    {...pointer}
                />
                <FrequencyImage id={effect.id} color={color} />
            </div>
            <div className="control-row">
                <ControlGroup title="Side">
                    <Stack>
                        <Segmented
                            info="mode"
                            label="Mode"
                            {...bind('mode')}
                            options={[
                                {
                                    value: 'diffuse',
                                    label: 'Diffuse',
                                    title: 'Smear the phase for an even, airy width',
                                },
                                {
                                    value: 'delay',
                                    label: 'Delay',
                                    title: 'A short delay, for a roomier sound',
                                },
                                {
                                    value: 'bands',
                                    label: 'Bands',
                                    title: 'Lean frequency bands left and right in turn',
                                },
                            ]}
                        />
                    </Stack>
                    {p.mode === 'diffuse' && <Knob spec={SPECS.diffusion} {...bind('diffusion')} />}
                    {p.mode === 'delay' && (
                        <Knob spec={SPECS.stereoizerDelayMs} {...bind('delayMs')} />
                    )}
                    {p.mode === 'bands' && (
                        <Stack>
                            <Segmented
                                info="stereoizerBands"
                                label="Bands"
                                {...bind('bands')}
                                options={STEREOIZER_BANDS.map((value) => ({
                                    value,
                                    label: `${value}`,
                                    title: `${value} bands, leaning left and right in turn`,
                                }))}
                            />
                        </Stack>
                    )}
                </ControlGroup>
                <ControlGroup title="Movement">
                    <Knob spec={SPECS.stereoizerMotion} {...bind('motion')} />
                    <Knob
                        spec={SPECS.stereoizerMotionRate}
                        {...bind('motionRate')}
                        disabled={p.motion === 0}
                    />
                </ControlGroup>
                <ControlGroup title="Width">
                    <Knob spec={SPECS.stereoizerAmount} {...bind('amount')} size={58} />
                    <Knob spec={SPECS.stereoizerLowCut} {...bind('lowCutHz')} />
                    <Knob spec={SPECS.wetHighCut} {...bind('highCutHz')} />
                </ControlGroup>
            </div>
        </div>
    );
}
