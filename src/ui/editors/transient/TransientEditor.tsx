import { SPECS } from '../../../shared/effects';
import { ControlGroup, Toggle } from '../../components/Controls';
import { Knob } from '../../components/Knob';
import { SUSTAIN_TINT } from './transientShape';
import { TransientHistory } from './TransientHistory';
import { ShapeDisplay } from './TransientShapeDisplay';
import { bindParams, type EditorProps } from '../types';

export function TransientEditor({ effect, setParams, color }: EditorProps<'transient'>) {
    const p = effect.params;
    const { bind, bindToggle } = bindParams(p, setParams);
    return (
        <div className="editor transient-editor">
            <div className="display split">
                <ShapeDisplay params={p} color={color} effectId={effect.id} onChange={setParams} />
                <TransientHistory effectId={effect.id} color={color} />
            </div>
            <div className="control-row">
                <ControlGroup title="Attack">
                    <Knob spec={SPECS.transientAttack} {...bind('attack')} size={64} />
                    <Knob spec={SPECS.transientSpeedMs} {...bind('speedMs')} />
                    <Knob spec={SPECS.transientFocusHz} {...bind('focusHz')} />
                </ControlGroup>
                <ControlGroup title="Sustain">
                    <Knob
                        spec={SPECS.transientSustain}
                        {...bind('sustain')}
                        color={SUSTAIN_TINT}
                        size={64}
                    />
                    <Knob
                        spec={SPECS.transientReleaseMs}
                        {...bind('releaseMs')}
                        color={SUSTAIN_TINT}
                    />
                </ControlGroup>
                <ControlGroup title="Output">
                    <Knob spec={SPECS.mix} {...bind('mix')} />
                    <Knob spec={SPECS.outputDb} {...bind('outputDb')} />
                    <Toggle
                        info="clip"
                        {...bindToggle('clip')}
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
