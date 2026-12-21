import { SPECS } from '../../shared/effects';
import type { Telemetry } from '../../shared/messages';
import { ControlGroup } from '../components/Controls';
import { Knob } from '../components/Knob';
import { DynamicsHistory } from '../components/meters/DynamicsHistory';
import { ReductionMeter } from '../components/meters/ReductionMeter';
import { bindParams, type EditorProps } from './types';
import { outputPeak, readingsOf } from '../telemetry';

export function LimiterEditor({ effect, setParams, color }: EditorProps<'limiter'>) {
    const p = effect.params;
    const { bind } = bindParams(p, setParams);
    const reduction = (telemetry: Telemetry) => readingsOf(telemetry, effect.id)?.[0] ?? 0;
    return (
        <div className="editor dynamics-editor">
            <div className="display split">
                <DynamicsHistory
                    reduction={reduction}
                    level={(telemetry) => outputPeak(telemetry, effect.id)}
                    color={color}
                    thresholdDb={p.ceilingDb}
                    range={30}
                    threshold={{
                        spec: SPECS.ceilingDb,
                        onChange: (ceilingDb) => setParams({ ceilingDb }),
                    }}
                />
                <ReductionMeter value={reduction} color={color} range={12} />
            </div>
            <div className="control-row">
                <ControlGroup title="Drive">
                    <Knob spec={SPECS.inputDb} {...bind('inputDb')} size={64} />
                </ControlGroup>
                <ControlGroup title="Ceiling">
                    <Knob spec={SPECS.ceilingDb} {...bind('ceilingDb')} size={64} />
                </ControlGroup>
                <ControlGroup title="Character">
                    <Knob spec={SPECS.limiterReleaseMs} {...bind('releaseMs')} />
                    <Knob spec={SPECS.lookaheadMs} {...bind('lookaheadMs')} />
                </ControlGroup>
                <div className="control-note">
                    Lookahead delays the audio by {p.lookaheadMs.toFixed(1)} ms so peaks are caught
                    before they pass. The output never exceeds the ceiling.
                </div>
            </div>
        </div>
    );
}
