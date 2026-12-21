import { SPECS, type RackState } from '../../shared/effects';
import type { RackActions } from '../useRack';
import { Knob } from './Knob';
import { LevelMeter } from './meters/LevelMeter';

/** The rack's own input and output meters and gain, beside its panels. */
export function MasterStrip({ rack, actions }: { rack: RackState; actions: RackActions }) {
    return (
        <aside className="master">
            <div className="master-meters">
                <LevelMeter
                    label="IN"
                    info="inputMeter"
                    source={(telemetry) => ({
                        peak: telemetry.meters.inputPeak,
                        rms: telemetry.meters.inputRms,
                    })}
                />
                <LevelMeter
                    label="OUT"
                    info="outputMeter"
                    source={(telemetry) => ({
                        peak: telemetry.meters.outputPeak,
                        rms: telemetry.meters.outputRms,
                    })}
                />
            </div>
            <Knob
                spec={SPECS.masterDb}
                label="Input"
                info="masterInput"
                value={rack.inputDb}
                size={60}
                onChange={(inputDb) => actions.update((previous) => ({ ...previous, inputDb }))}
            />
            <div className="master-divider" />
            <Knob
                spec={SPECS.masterDb}
                label="Output"
                info="masterOutput"
                value={rack.outputDb}
                size={60}
                onChange={(outputDb) => actions.update((previous) => ({ ...previous, outputDb }))}
            />
        </aside>
    );
}
