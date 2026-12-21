import { useState } from 'react';
import { addBranch, branchLimit, removeBranch, setBandSplit } from '../../../shared/chain';
import {
    MAX_SPLIT_BANDS,
    MIN_BRANCHES,
    isBandSplit,
    itemColor,
    type ParallelBranch,
    type ParallelGroup,
} from '../../../shared/effects';
import { Segmented } from '../../components/Controls';
import { PlusIcon } from '../../components/icons';
import { LevelMeter } from '../../components/meters/LevelMeter';
import { groupLevels } from './parallelLevels';
import { ChannelStrip } from './ChannelStrip';
import { BandSplitDisplay } from './BandSplitDisplay';

export function ParallelEditor({
    group,
    update,
}: {
    group: ParallelGroup;
    update: (updater: (group: ParallelGroup) => ParallelGroup) => void;
}) {
    const [selected, setSelected] = useState(0);
    const split = isBandSplit(group);
    const setBranch = (id: string, patch: Partial<ParallelBranch>) =>
        update((previous) => ({
            ...previous,
            branches: previous.branches.map((branch) =>
                branch.id === id ? { ...branch, ...patch } : branch,
            ),
        }));
    const removable = group.branches.length > MIN_BRANCHES;
    const canSplit = group.branches.length <= MAX_SPLIT_BANDS;
    const shown = Math.min(selected, group.branches.length - 1);
    return (
        <div className={`editor parallel-editor ${split ? 'band-split' : ''}`}>
            {split && (
                <BandSplitDisplay
                    group={group}
                    selected={shown}
                    onSelect={setSelected}
                    setBranch={setBranch}
                    update={update}
                />
            )}
            <div className="mixer">
                {group.branches.map((branch, index) => (
                    <ChannelStrip
                        key={branch.id}
                        group={group}
                        index={index}
                        selected={split && index === shown}
                        onSelect={() => setSelected(index)}
                        onChange={(patch) => setBranch(branch.id, patch)}
                        onRemove={
                            removable
                                ? () => update((previous) => removeBranch(previous, branch.id))
                                : undefined
                        }
                    />
                ))}
                {group.branches.length < branchLimit(group) && (
                    <button
                        type="button"
                        className="strip-add"
                        onClick={() => update(addBranch)}
                        title={split ? 'Add a band, splitting the widest one' : 'Add a branch'}
                        data-info={split ? 'addBand' : 'addBranch'}
                        aria-label={split ? 'Add a band' : 'Add a branch'}
                    >
                        <PlusIcon />
                    </button>
                )}
                <div className="strip sum">
                    <div className="strip-head">
                        <strong>Sum</strong>
                    </div>
                    <LevelMeter
                        label=""
                        source={(telemetry) =>
                            groupLevels(telemetry, group.id, group.branches.length)
                        }
                    />
                </div>
                <div className="parallel-side">
                    <div>
                        <Segmented
                            info="branchInput"
                            label="Branch input"
                            value={split ? 'bands' : 'same'}
                            options={[
                                {
                                    value: 'same',
                                    label: 'Same input',
                                    title: 'Every branch receives the whole input',
                                },
                                {
                                    value: 'bands',
                                    label: 'Bands',
                                    title: canSplit
                                        ? 'Each branch receives one frequency band of the input'
                                        : `A band split has up to ${MAX_SPLIT_BANDS} bands: remove branches first`,
                                },
                            ]}
                            onChange={(mode) =>
                                update((previous) => setBandSplit(previous, mode === 'bands'))
                            }
                            color={itemColor(group)}
                        />
                    </div>
                    <p className="control-note">
                        {split
                            ? 'Each branch receives one frequency band, low to high, and the outputs are summed. The crossovers keep the bands in phase, so empty branches at 0 dB give back the input unchanged. Drag effects into the branches in the chain above.'
                            : 'Every branch receives the same input and the outputs are summed. An empty branch carries the dry signal, so a compressor next to it gives parallel compression. Drag effects into the branches in the chain above; branches are delay-compensated for effects with lookahead.'}
                    </p>
                </div>
            </div>
        </div>
    );
}
