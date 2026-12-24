import { biquadCoefficients } from '../../dsp/biquad';
import { SPECS } from '../../shared/effects';
import type { Telemetry } from '../../shared/messages';
import { ControlGroup, Segmented, Stack, Toggle } from '../components/Controls';
import { Knob } from '../components/Knob';
import { DynamicsHistory } from '../components/meters/DynamicsHistory';
import { ReductionMeter } from '../components/meters/ReductionMeter';
import { ResponseGraph } from '../components/ResponseGraph';
import { specValue } from '../display/handles';
import { css, frequencyToX, uiFont } from '../graph';
import { bindParams, type EditorProps } from './types';
import { outputPeak, readingsOf } from '../telemetry';

export function DeesserEditor({ effect, setParams, color }: EditorProps<'deesser'>) {
    const p = effect.params;
    const { bind, bindToggle } = bindParams(p, setParams);
    const reduction = (telemetry: Telemetry) => readingsOf(telemetry, effect.id)?.[0] ?? 0;
    return (
        <div className="editor dynamics-editor">
            <div className="display split">
                <ResponseGraph
                    effectId={effect.id}
                    color={color}
                    range={24}
                    glow="part"
                    deps={[p]}
                    title="Sibilant frequency range and gain reduction"
                    sections={(sampleRate) => [
                        biquadCoefficients('bandpass', p.frequency, 1.2, 0, sampleRate),
                    ]}
                    overlay={({ ctx, width, height }) => {
                        if (p.mode === 'split') {
                            const x = frequencyToX(p.frequency * 0.7, width);
                            ctx.fillStyle = css('--overlay-band');
                            ctx.fillRect(x, 0, width - x, height);
                            ctx.fillStyle = css('--grid-label');
                            ctx.font = uiFont(10);
                            ctx.fillText('processed band', x + 6, 14);
                        }
                    }}
                    // The handle sits as deep as the largest reduction: across for the detection
                    // frequency, down for more range, the wheel for the threshold.
                    node={{
                        frequency: p.frequency,
                        db: -p.rangeDb,
                        onDrag: (frequency, db) =>
                            setParams({
                                frequency: specValue(SPECS.deessFrequency, frequency),
                                rangeDb: specValue(SPECS.rangeDb, -db),
                            }),
                        guides: { frequency: true, level: true },
                        ring: {
                            spec: SPECS.deessThresholdDb,
                            ...bind('thresholdDb'),
                        },
                        onReset: () =>
                            setParams({
                                frequency: SPECS.deessFrequency.default,
                                rangeDb: SPECS.rangeDb.default,
                                thresholdDb: SPECS.deessThresholdDb.default,
                            }),
                    }}
                />
                <DynamicsHistory
                    reduction={reduction}
                    level={(telemetry) => outputPeak(telemetry, effect.id)}
                    color={color}
                    range={24}
                />
                <ReductionMeter value={reduction} color={color} range={24} />
            </div>
            <div className="control-row">
                <ControlGroup title="Detection">
                    <Knob spec={SPECS.deessFrequency} {...bind('frequency')} />
                    <Knob spec={SPECS.deessThresholdDb} {...bind('thresholdDb')} />
                </ControlGroup>
                <ControlGroup title="Reduction">
                    <Knob spec={SPECS.rangeDb} {...bind('rangeDb')} />
                    <Knob spec={SPECS.deessReleaseMs} {...bind('releaseMs')} />
                </ControlGroup>
                <ControlGroup title="Mode">
                    <Stack>
                        <Segmented
                            info="mode"
                            hint="Turn down only the sibilant band, or the whole signal"
                            {...bind('mode')}
                            options={[
                                {
                                    value: 'split',
                                    label: 'Split',
                                    title: 'Split: turns down only the sibilant band',
                                },
                                {
                                    value: 'wide',
                                    label: 'Wide',
                                    title: 'Wide: turns down the whole signal while sibilance lasts',
                                },
                            ]}
                        />
                        <Toggle
                            info="listen"
                            {...bindToggle('listen')}
                            title="Hear only the detected sibilance"
                        >
                            Listen
                        </Toggle>
                    </Stack>
                </ControlGroup>
            </div>
        </div>
    );
}
