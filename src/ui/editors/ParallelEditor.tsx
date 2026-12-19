import { useEffect, useState } from 'react';
import { BRANCH_METER_VALUES } from '../../dsp/parallel';
import { addBranch, branchLimit, removeBranch, setBandSplit } from '../../shared/chain';
import {
    EFFECT_INFO,
    MAX_SPLIT_BANDS,
    MIN_BRANCHES,
    SPECS,
    isBandSplit,
    itemColor,
    type ParallelBranch,
    type ParallelGroup,
} from '../../shared/effects';
import type { Telemetry } from '../../shared/messages';
import { PlusIcon, RemoveButton, Segmented, Toggle } from '../components/Controls';
import { Fader } from '../components/Fader';
import { Knob } from '../components/Knob';
import { LevelMeter } from '../components/Meters';
import { useCanvasDrag } from '../display/pointer';
import { branchName, formatBandRange } from '../format';
import { drawGrid, drawSignalSpectra } from '../graph';
import { readingsOf, signalOf, useTelemetryStore } from '../telemetry';
import { useCanvas } from '../useCanvas';
import {
    bandAtEvent,
    bandEdges,
    bandHandle,
    bandState,
    drawBandGlow,
    drawBandNames,
    drawBandNodes,
    drawCrossovers,
    toggleSoloOnly,
    type BandNode,
} from './bandDisplay';
import { BandColor } from './BandColor';
import { branchColor, placeColor } from './types';

const FADER_MARKS = [12, 6, 0, -6, -12, -24, -48];
const MUTE_COLOR = '#ff5e7a';
const SOLO_COLOR = '#ffd84f';

/** Stereo levels of meter slot `index` of a group: a branch, or the sum after the branches. */
function groupLevels(telemetry: Telemetry | undefined, groupId: string, index: number) {
    const readings = readingsOf(telemetry, groupId) ?? [];
    const at = (offset: number) => readings[index * BRANCH_METER_VALUES + offset] ?? 0;
    return {
        peak: [at(0), at(1)] as [number, number],
        rms: [at(2), at(3)] as [number, number],
    };
}

/** One mixer channel strip: polarity, pan, mute/solo and a fader with a post-fader meter. */
function ChannelStrip({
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
                                ? 'Solo: hear only soloed bands\nOr right-click a band in the display to hear it alone'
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

/**
 * The bands of a band split over the spectrum of its input and output: each band glows with
 * its branch's level, its crossovers drag, and its node sets the branch's level (up), pan
 * (across) and width (wheel).
 */
function BandSplitDisplay({
    group,
    selected,
    onSelect,
    setBranch,
    update,
}: {
    group: ParallelGroup;
    selected: number;
    onSelect: (index: number) => void;
    setBranch: (id: string, patch: Partial<ParallelBranch>) => void;
    update: (updater: (group: ParallelGroup) => ParallelGroup) => void;
}) {
    // While the display is shown, the engine measures the group's spectra.
    const source = useTelemetryStore();
    useEffect(() => source.watch(group.id), [source, group.id]);
    const crossovers = group.crossovers ?? [];
    const color = itemColor(group);
    const tint = (index: number) => branchColor(group, index);
    const nodes: BandNode = {
        specs: { x: SPECS.pan, y: SPECS.branchGainDb, ring: SPECS.branchWidth },
        values: group.branches.map((branch) => ({
            x: branch.pan,
            y: branch.gainDb,
            ring: branch.width,
        })),
        onChange: (index, { x, y, ring }) =>
            setBranch(group.branches[index].id, {
                ...(x === undefined ? {} : { pan: x }),
                ...(y === undefined ? {} : { gainDb: y }),
                ...(ring === undefined ? {} : { width: ring }),
            }),
        format: ({ x, y, ring }) =>
            `${y > 0 ? '+' : ''}${y.toFixed(1)} dB · pan ${Math.round(x)} · width ${Math.round(ring)} %`,
    };
    const { handlers: pointer, hot } = useCanvasDrag((point) =>
        bandHandle({
            point,
            crossovers,
            onCrossovers: (next) => update((previous) => ({ ...previous, crossovers: next })),
            select: onSelect,
            node: nodes,
        }),
    );
    const ref = useCanvas(
        ({ ctx, width, height, telemetry }) => {
            const edges = bandEdges(crossovers, width);
            const soloed = group.branches.some((branch) => branch.solo);
            const lights = group.branches.map((branch, index) => {
                const levels = groupLevels(telemetry, group.id, index);
                return {
                    level: Math.max(levels.rms[0], levels.rms[1]),
                    silenced: branch.mute || (soloed && !branch.solo),
                };
            });
            drawBandGlow(ctx, edges, height, lights, selected, tint);
            drawGrid(ctx, width, height);
            drawSignalSpectra(ctx, signalOf(telemetry, group.id), width, height);
            drawBandNames(
                ctx,
                edges,
                height,
                group.branches.map((branch, index) => `${branchName(index)}${bandState(branch)}`),
                tint,
            );
            drawBandNodes(ctx, nodes, edges, height, selected, tint, hot);
            drawCrossovers(ctx, crossovers, width, height, color);
        },
        [group, selected, color, hot],
    );
    return (
        <div className="display band-split-display">
            <canvas
                data-info="display"
                ref={ref}
                className="display-canvas interactive"
                {...pointer}
                onContextMenu={(event) => {
                    event.preventDefault();
                    const index = bandAtEvent(event, crossovers);
                    onSelect(index);
                    update((previous) => ({
                        ...previous,
                        branches: toggleSoloOnly(previous.branches, index),
                    }));
                }}
                title="Drag crossover handles · drag a band's node up for its level, sideways for its pan · wheel for its width · click a band to select it · right-click it to hear it alone"
            />
        </div>
    );
}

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
