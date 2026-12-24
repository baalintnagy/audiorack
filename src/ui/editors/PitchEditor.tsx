import { shiftedFrequency } from '../../dsp/kernels/pitch';
import { SPECS, type PitchParams } from '../../shared/effects';
import { ControlGroup, Segmented, Stack } from '../components/Controls';
import { Knob } from '../components/Knob';
import { specValue } from '../display/handles';
import { drawControlNode, nodeHandle, type ControlNode } from '../display/node';
import { useCanvasDrag } from '../display/pointer';
import { formatFrequency } from '../format';
import {
    css,
    drawGrid,
    drawSignalSpectra,
    fillRaisedSpectrum,
    frequencyToX,
    spectrumGlow,
    withAlpha,
    xToFrequency,
} from '../graph';
import { signalOf } from '../telemetry';
import { useCanvas } from '../useCanvas';
import { drawAxisLabel, drawCaption, linearScale, signed } from './shared/effectDisplay';
import { bindParams, type EditorProps } from './types';
import { clamp } from '../../dsp/util';

/** The partials of a note the display maps: the harmonics of A3. */
const FUNDAMENTAL = 220;
const HARMONICS = 8;
/** Where the node's reference partial sits before shifting. */
const REFERENCE = 1000;
const LADDER_TOP = 30;
const LADDER_BOTTOM = 0.62;
const PAD = 16;

function intervalLabel(p: PitchParams): string {
    if (p.mode === 'frequency') {
        return `${signed(p.shiftHz, 1)} Hz`;
    }
    return `${signed(p.semitones)} st${p.cents ? ` ${signed(p.cents)} ct` : ''}`;
}

export function PitchEditor({ effect, setParams, color }: EditorProps<'pitch'>) {
    const p = effect.params;
    const { bind } = bindParams(p, setParams);
    const frequencyMode = p.mode === 'frequency';

    // The node: sideways moves the reference partial to its new place, up sets the mix, its
    // ring the feedback. In pitch mode it snaps to semitones, keeping the fine tuning.
    const node = (width: number, height: number): ControlNode<Partial<PitchParams>> => {
        const mix = linearScale(0, 100, height, PAD + 10, true);
        return {
            x: frequencyToX(clamp(shiftedFrequency(p, REFERENCE), 20, 20000), width),
            y: mix.toPixel(p.mix),
            atX: (x) => {
                const target = xToFrequency(x, width);
                if (frequencyMode) {
                    return { shiftHz: specValue(SPECS.shiftHz, Math.round(target - REFERENCE)) };
                }
                const semitones = 12 * Math.log2(target / REFERENCE) - p.cents / 100;
                return { semitones: specValue(SPECS.semitones, Math.round(semitones)) };
            },
            atY: (y) => ({ mix: specValue(SPECS.blendMix, mix.fromPixel(y)) }),
            apply: (patch) => setParams(patch),
            ring: {
                spec: SPECS.pitchFeedback,
                ...bind('feedback'),
            },
            reset: {
                node: () =>
                    setParams({
                        semitones: SPECS.semitones.default,
                        cents: 0,
                        shiftHz: SPECS.shiftHz.default,
                        mix: SPECS.blendMix.default,
                        feedback: 0,
                    }),
                x: () =>
                    setParams(
                        frequencyMode
                            ? { shiftHz: SPECS.shiftHz.default }
                            : { semitones: SPECS.semitones.default, cents: 0 },
                    ),
                y: () => setParams({ mix: SPECS.blendMix.default }),
            },
            across: { left: 0, right: width },
            down: { top: LADDER_TOP, bottom: height },
        };
    };

    const { handlers: pointer, hot } = useCanvasDrag((point) =>
        nodeHandle(point, node(point.width, point.height)),
    );

    const ref = useCanvas(
        ({ ctx, width, height, telemetry }) => {
            drawGrid(ctx, width, height);
            const signal = signalOf(telemetry, effect.id);
            drawSignalSpectra(ctx, signal, width, height);
            // Lit where the shifted sound rises above what went in.
            fillRaisedSpectrum(
                ctx,
                signal,
                width,
                height,
                spectrumGlow(ctx, signal?.post, width, color),
                p.outputDb,
            );
            // Each harmonic above, joined to where it lands below: in pitch mode the ladder keeps
            // its spacing; in frequency mode the partials bunch up or spread, out of tune.
            const bottom = height * LADDER_BOTTOM;
            for (let harmonic = 1; harmonic <= HARMONICS; harmonic++) {
                const source = FUNDAMENTAL * harmonic;
                const target = shiftedFrequency(p, source);
                const from = frequencyToX(source, width);
                const alpha = 1 - harmonic * 0.07;
                ctx.strokeStyle = withAlpha(css('--text'), alpha * 0.8);
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(from, LADDER_TOP - 10);
                ctx.lineTo(from, LADDER_TOP);
                ctx.stroke();
                if (target < 20 || target > 20000) {
                    continue;
                }
                const to = frequencyToX(target, width);
                ctx.strokeStyle = withAlpha(color, alpha * 0.8);
                ctx.beginPath();
                ctx.moveTo(from, LADDER_TOP);
                ctx.lineTo(to, bottom);
                ctx.stroke();
                ctx.fillStyle = withAlpha(color, alpha);
                ctx.fillRect(to - 2, bottom, 4, 12);
            }
            drawAxisLabel(ctx, `harmonics of ${FUNDAMENTAL} Hz`, 6, LADDER_TOP - 14);
            const node0 = node(width, height);
            drawAxisLabel(
                ctx,
                `${formatFrequency(REFERENCE)} → ${formatFrequency(Math.max(0, shiftedFrequency(p, REFERENCE)))}`,
                node0.x,
                node0.y - 20,
                'center',
            );
            drawControlNode(ctx, node0, color, hot);
            drawCaption(
                ctx,
                `${frequencyMode ? 'Frequency shift' : 'Pitch'} ${intervalLabel(p)} · mix ${Math.round(p.mix)}%`,
                width - 10,
                height - 18,
                color,
                'end',
            );
        },
        [p, color, hot],
    );

    return (
        <div className="editor pitch-editor">
            <div className="display">
                <canvas
                    data-info="display"
                    ref={ref}
                    className="display-canvas interactive"
                    title="Where the pitch shifter moves each harmonic"
                    {...pointer}
                />
            </div>
            <div className="control-row">
                <ControlGroup title="Shift">
                    <Stack>
                        <Segmented
                            info="mode"
                            {...bind('mode')}
                            label="Mode"
                            options={[
                                {
                                    value: 'pitch',
                                    label: 'Pitch',
                                    title: 'Transpose, keeping harmonics in tune',
                                },
                                {
                                    value: 'frequency',
                                    label: 'Freq',
                                    title: 'Move every partial by the same number of hertz',
                                },
                            ]}
                        />
                    </Stack>
                    {frequencyMode ? (
                        <Knob spec={SPECS.shiftHz} {...bind('shiftHz')} size={58} />
                    ) : (
                        <>
                            <Knob
                                spec={SPECS.semitones}
                                value={p.semitones}
                                onChange={(semitones) =>
                                    setParams({ semitones: Math.round(semitones) })
                                }
                                size={58}
                            />
                            <Knob
                                spec={SPECS.cents}
                                value={p.cents}
                                onChange={(cents) => setParams({ cents: Math.round(cents) })}
                            />
                            <Knob spec={SPECS.windowMs} {...bind('windowMs')} />
                        </>
                    )}
                </ControlGroup>
                <ControlGroup title="Character">
                    <Knob spec={SPECS.pitchFeedback} {...bind('feedback')} />
                    <Knob spec={SPECS.pitchSpread} {...bind('spread')} />
                    <Knob spec={SPECS.blendMix} {...bind('mix')} />
                </ControlGroup>
            </div>
        </div>
    );
}
