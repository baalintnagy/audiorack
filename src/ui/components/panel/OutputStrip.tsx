import {
    EFFECT_INFO,
    SPECS,
    type Effect,
    type EffectParamsMap,
    type NumberSpec,
} from '../../../shared/effects';
import { signalOf, SILENT_LEVELS } from '../../telemetry';
import { useControlColor } from '../effectColor';
import { Fader } from '../Fader';
import { LevelMeter } from '../meters/LevelMeter';
import { useFirstRowHeight } from './useFirstRowHeight';

/** The levels marked beside the fader, in dB. */
const OUTPUT_MARKS = [24, 12, 6, 0, -6, -12, -24, -48];
/** The same for the Utility's wider gain. */
const GAIN_MARKS = [36, 24, 12, 0, -12, -24, -48];

/** What the fader sets: the output level, or for the Utility, which is a gain, that gain. */
function outputLevel(effect: Effect): { spec: NumberSpec; value: number; marks: number[] } {
    if (effect.type === 'utility') {
        return {
            spec: SPECS.utilityGainDb,
            value: effect.params.gainDb,
            marks: GAIN_MARKS,
        };
    }
    const value = 'outputDb' in effect.params ? effect.params.outputDb : 0;
    return { spec: SPECS.outputDb, value, marks: OUTPUT_MARKS };
}

/**
 * The output fader of an effect with a meter of what comes out of it, at the right of its panel,
 * like a channel of the band split's mixer, as tall as the display and first row of controls. Analyzers pass the sound through and have none.
 */
export function OutputStrip({
    effect,
    setParams,
}: {
    effect: Effect;
    setParams: (patch: Partial<EffectParamsMap[Effect['type']]>) => void;
}) {
    const color = useControlColor();
    const { ref, height } = useFirstRowHeight<HTMLDivElement>();
    if (EFFECT_INFO[effect.type].category === 'analyzer') {
        return null;
    }
    const { spec, value, marks } = outputLevel(effect);
    return (
        <div ref={ref} className="strip output-strip" style={{ '--strip-color': color, height }}>
            <div className="strip-head">
                <strong>OUT</strong>
            </div>
            <div className="strip-fader">
                <Fader
                    spec={spec}
                    value={value}
                    onChange={(level) =>
                        setParams(
                            effect.type === 'utility' ? { gainDb: level } : { outputDb: level },
                        )
                    }
                    marks={marks}
                    label="Output level"
                />
                <LevelMeter
                    label=""
                    source={(telemetry) => signalOf(telemetry, effect.id)?.output ?? SILENT_LEVELS}
                />
            </div>
        </div>
    );
}
