import { useRef } from 'react';
import { BASS_BOOST_FIELDS, bassShelfCoefficients } from '../../dsp/kernels/bassboost';
import { SPECS } from '../../shared/effects';
import { ControlGroup, Toggle } from '../components/Controls';
import { Knob } from '../components/Knob';
import { ResponseGraph } from '../components/ResponseGraph';
import { dbToY, fillRaisedSpectrum, frequencyToX, withAlpha } from '../graph';
import { readingsOf, signalOf } from '../telemetry';
import { bindParams, type EditorProps } from './types';
import { clamp } from '../../dsp/util';

/** The harmonics whose place the display marks, and how tall each bar is next to the first. */
const HARMONIC_BARS = [
    { harmonic: 2, share: 1 },
    { harmonic: 3, share: 0.8 },
    { harmonic: 4, share: 0.6 },
    { harmonic: 5, share: 0.45 },
];

/**
 * The harmonics' peak level, in dBFS, at which their bars are empty, and at which they are full.
 * Music with a steady bassline keeps the harmonics within a narrow range, between about −32 and
 * −16 dBFS at the default setting, so the bars span little more than that to show each hit.
 */
const HARMONIC_FLOOR_DB = -42;
const HARMONIC_CEILING_DB = -12;

/** How much of a bar's height is kept per meter period once its level drops. */
const BAR_FALL = 0.82;

/** A harmonic peak level (linear) as a bar height from 0 to 1. */
export function harmonicShare(level: number): number {
    const db = 20 * Math.log10(Math.max(level, 1e-9));
    return clamp((db - HARMONIC_FLOOR_DB) / (HARMONIC_CEILING_DB - HARMONIC_FLOOR_DB), 0, 1);
}

export function BassBoostEditor({ effect, setParams, color }: EditorProps<'bassboost'>) {
    const p = effect.params;
    const { bind, bindToggle } = bindParams(p, setParams);
    // How tall the harmonic bars stand, from 0 to 1, following the harmonics mixed in.
    const bars = useRef(0);
    return (
        <div className="editor bass-editor">
            <div className="display">
                <ResponseGraph
                    effectId={effect.id}
                    color={color}
                    range={24}
                    deps={[p]}
                    title="Drag the handle for frequency and boost · wheel for harmonics"
                    sections={(sampleRate) => bassShelfCoefficients(p, sampleRate)}
                    underlay={({ ctx, width, height, telemetry }) =>
                        // Lit where the output rises above the input beyond the output gain:
                        // what the shelf and the harmonics add.
                        fillRaisedSpectrum(
                            ctx,
                            signalOf(telemetry, effect.id),
                            width,
                            height,
                            withAlpha(color, 0.35),
                            p.outputDb,
                        )
                    }
                    overlay={({ ctx, width, height, telemetry, live, ticks }) => {
                        if (live) {
                            const level = readingsOf(telemetry, effect.id)?.[
                                BASS_BOOST_FIELDS.harmonics
                            ];
                            const share = harmonicShare(level ?? 0);
                            const fallen = bars.current * Math.pow(BAR_FALL, ticks);
                            bars.current = Math.max(share, fallen);
                        } else if (!telemetry) {
                            bars.current = 0;
                        }
                        if (p.harmonics <= 0) {
                            return;
                        }
                        // Where the synthesized harmonics land, dim, and how loud they are now.
                        const strength = p.harmonics / 100;
                        const baseline = dbToY(0, height, 24);
                        HARMONIC_BARS.forEach(({ harmonic, share }) => {
                            const x = frequencyToX(p.frequency * harmonic, width);
                            const full = dbToY(24 * share, height, 24);
                            ctx.fillStyle = withAlpha(color, 0.08 + 0.1 * strength);
                            ctx.fillRect(x - 2, full, 4, baseline - full);
                            const top = dbToY(24 * share * bars.current, height, 24);
                            ctx.fillStyle = withAlpha(color, 0.45 + 0.5 * bars.current);
                            ctx.fillRect(x - 2, top, 4, baseline - top);
                        });
                    }}
                    node={{
                        frequency: p.frequency,
                        db: p.boostDb / 2,
                        onDrag: (frequency, db) =>
                            setParams({
                                frequency: Math.round(
                                    Math.min(
                                        SPECS.bassFrequency.max,
                                        Math.max(SPECS.bassFrequency.min, frequency),
                                    ),
                                ),
                                boostDb: Math.round(clamp(db * 2, 0, SPECS.boostDb.max) * 10) / 10,
                            }),
                        guides: { frequency: true, level: true },
                        ring: {
                            spec: SPECS.harmonics,
                            ...bind('harmonics'),
                        },
                        onReset: () =>
                            setParams({
                                frequency: SPECS.bassFrequency.default,
                                boostDb: SPECS.boostDb.default,
                                harmonics: SPECS.harmonics.default,
                            }),
                    }}
                />
            </div>
            <div className="control-row">
                <ControlGroup title="Boost">
                    <Knob spec={SPECS.boostDb} {...bind('boostDb')} color={color} size={68} />
                    <Knob spec={SPECS.bassFrequency} {...bind('frequency')} color={color} />
                </ControlGroup>
                <ControlGroup title="Enhance">
                    <Knob spec={SPECS.harmonics} {...bind('harmonics')} color={color} />
                    <div className="stack">
                        <Toggle
                            info="tighten"
                            {...bindToggle('tighten')}
                            color={color}
                            title="Remove inaudible rumble below 25 Hz"
                        >
                            Tighten
                        </Toggle>
                        <Toggle
                            info="monoBass"
                            {...bindToggle('monoBass')}
                            color={color}
                            title="Sum the low end to mono"
                        >
                            Mono Bass
                        </Toggle>
                    </div>
                </ControlGroup>
                <ControlGroup title="Output">
                    <Knob spec={SPECS.outputDb} {...bind('outputDb')} color={color} />
                </ControlGroup>
            </div>
        </div>
    );
}
