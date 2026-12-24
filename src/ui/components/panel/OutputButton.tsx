import { useRef, useState } from 'react';
import {
    itemColor,
    SPECS,
    type Effect,
    type EffectParamsMap,
    type NumberSpec,
} from '../../../shared/effects';
import { formatValue } from '../../format';
import { signalOf, SILENT_LEVELS } from '../../telemetry';
import { useDismiss } from '../../useDismiss';
import { IconButton } from '../Controls';
import { Fader } from '../Fader';
import { OutputLevelIcon } from '../icons';
import { LevelMeter } from '../meters/LevelMeter';

const POPUP_WIDTH = 64;
const POPUP_HEIGHT = 300;
/** The space kept between the popup and the edges of the window, in pixels. */
const WINDOW_MARGIN = 4;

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
 * A header button that opens an effect's output fader with a meter of what comes out of it, like
 * a channel of the band split's mixer. It stays lit while the level is not at its default, which
 * would otherwise go unseen. Not for analyzers, which pass the sound through.
 */
export function OutputButton({
    effect,
    setParams,
}: {
    effect: Effect;
    setParams: (patch: Partial<EffectParamsMap[Effect['type']]>) => void;
}) {
    // Panels clip their content, so the popup is positioned against the viewport.
    const [position, setPosition] = useState<{ left: number; top: number }>();
    const ref = useRef<HTMLDivElement>(null);
    const open = position !== undefined;
    useDismiss(open, ref, () => setPosition(undefined));

    const toggle = () => {
        const rect = ref.current?.getBoundingClientRect();
        if (open || !rect) {
            setPosition(undefined);
            return;
        }
        const within = (start: number, size: number, room: number) =>
            Math.max(WINDOW_MARGIN, Math.min(start, room - size - WINDOW_MARGIN));
        setPosition({
            left: within(
                (rect.left + rect.right - POPUP_WIDTH) / 2,
                POPUP_WIDTH,
                window.innerWidth,
            ),
            top: within(rect.bottom + 6, POPUP_HEIGHT, window.innerHeight),
        });
    };

    const color = itemColor(effect);
    const { spec, value, marks } = outputLevel(effect);
    return (
        <div className="output-button" ref={ref}>
            <IconButton
                small
                className={value === spec.default ? 'output-toggle' : 'output-toggle on'}
                label="Output level"
                hint={`Output level: ${formatValue(spec, value)}\nOpens the output fader and its meter`}
                info="outputLevel"
                aria-haspopup="dialog"
                aria-expanded={open}
                onClick={toggle}
            >
                <OutputLevelIcon />
            </IconButton>
            {position && (
                <div
                    className="strip output-popup"
                    role="dialog"
                    aria-label="Output level"
                    style={{
                        '--strip-color': color,
                        ...position,
                        width: POPUP_WIDTH,
                        height: POPUP_HEIGHT,
                    }}
                >
                    <div className="strip-head">
                        <strong>OUT</strong>
                    </div>
                    <div className="strip-fader">
                        <Fader
                            spec={spec}
                            value={value}
                            onChange={(level) =>
                                setParams(
                                    effect.type === 'utility'
                                        ? { gainDb: level }
                                        : { outputDb: level },
                                )
                            }
                            marks={marks}
                            label="Output level"
                            color={color}
                        />
                        <LevelMeter
                            label=""
                            source={(telemetry) =>
                                signalOf(telemetry, effect.id)?.output ?? SILENT_LEVELS
                            }
                        />
                    </div>
                </div>
            )}
        </div>
    );
}
