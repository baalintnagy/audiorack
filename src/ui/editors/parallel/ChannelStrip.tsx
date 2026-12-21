import {
    EFFECT_INFO,
    SPECS,
    type ParallelBranch,
    type ParallelGroup,
} from '../../../shared/effects';
import { RemoveButton, Toggle } from '../../components/Controls';
import { Fader } from '../../components/Fader';
import { Knob } from '../../components/Knob';
import { LevelMeter } from '../../components/meters/LevelMeter';
import { branchName, formatBandRange } from '../../format';
import { BandColor } from '../shared/BandColor';
import { branchColor, placeColor } from '../types';
import { groupLevels } from './parallelLevels';

/** The levels marked beside each fader, in dB. */
const FADER_MARKS = [12, 6, 0, -6, -12, -24, -48];
const MUTE_COLOR = '#ff5e7a';
const SOLO_COLOR = '#ffd84f';

/** One mixer channel strip: polarity, pan, mute/solo and a fader with a post-fader meter. */
export function ChannelStrip({
    group,
    index,
    selected,
    onSelect,
    onChange,
    onRemove,
}: {
    group: ParallelGroup;
    index: number;
    selected: boolean;
    onSelect: () => void;
    onChange: (patch: Partial<ParallelBranch>) => void;
    onRemove?: () => void;
}) {
    const branch = group.branches[index];
    const color = branchColor(group, index);
    const path = branch.effects.map((effect) => EFFECT_INFO[effect.type].short).join(' → ');
    const silenced = branch.mute || (!branch.solo && group.branches.some((other) => other.solo));
    const range = group.crossovers && formatBandRange(group.crossovers, index);
    return (
        <div
            className={['strip', silenced ? 'silenced' : '', selected ? 'selected' : ''].join(' ')}
            style={{ '--strip-color': color }}
            onPointerDown={onSelect}
        >
            <div className="strip-head">
                <strong>{branchName(index)}</strong>
                <BandColor
                    name={`branch ${branchName(index)}`}
                    kind="branch"
                    color={branch.color}
                    fallback={placeColor(index)}
                    onChange={(next) => onChange({ color: next })}
                />
                {onRemove && (
                    <RemoveButton
                        label={`Remove branch ${branchName(index)}`}
                        hint={
                            branch.effects.length > 0
                                ? 'Remove this branch and its effects'
                                : 'Remove this branch'
                        }
                        onClick={onRemove}
                    />
                )}
            </div>
            {range && <small className="strip-range">{range}</small>}
            <small className="strip-path" title={path || undefined}>
                {path || 'Dry'}
            </small>
            <div className="strip-controls">
                <div className="strip-knobs">
                    <Knob
                        spec={SPECS.pan}
                        value={branch.pan}
                        onChange={(pan) => onChange({ pan })}
                        color={color}
                        size={30}
                    />
                    <Knob
                        spec={SPECS.branchWidth}
                        value={branch.width}
                        onChange={(width) => onChange({ width })}
                        color={color}
                        size={30}
                    />
                </div>
                <div className="strip-buttons">
                    <Toggle
                        info="branchInvert"
                        className="strip-invert"
                        active={branch.invert}
                        onChange={(invert) => onChange({ invert })}
                        color={color}
                        title="Invert polarity"
                    >
                        Ø
                    </Toggle>
                    <Toggle
                        info="branchMute"
                        className="danger-toggle"
                        active={branch.mute}
                        onChange={(mute) => onChange({ mute })}
                        color={MUTE_COLOR}
                        title="Mute"
                    >
                        M
                    </Toggle>
                    <Toggle
                        info="branchSolo"
                        active={branch.solo}
                        onChange={(solo) => onChange({ solo })}
                        color={SOLO_COLOR}
                        title={
                            group.crossovers
                                ? 'Solo: hear only soloed bands'
                                : 'Solo: hear only soloed branches'
                        }
                    >
                        S
                    </Toggle>
                </div>
            </div>
            <div className="strip-fader">
                <Fader
                    spec={SPECS.branchGainDb}
                    value={branch.gainDb}
                    onChange={(gainDb) => onChange({ gainDb })}
                    marks={FADER_MARKS}
                    label={`Branch ${branchName(index)} level`}
                    color={color}
                />
                <LevelMeter
                    label=""
                    source={(telemetry) => groupLevels(telemetry, group.id, index)}
                />
            </div>
        </div>
    );
}
