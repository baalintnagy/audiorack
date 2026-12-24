import { useEffect } from 'react';
import { SPECS, itemColor, type ParallelBranch, type ParallelGroup } from '../../../shared/effects';
import { useCanvasDrag } from '../../display/pointer';
import { branchName } from '../../format';
import { drawGrid, drawSignalSpectra } from '../../graph';
import { signalOf, useTelemetryStore } from '../../telemetry';
import { useCanvas } from '../../useCanvas';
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
} from '../shared/bandDisplay';
import { branchColor } from '../types';
import { groupLevels } from './parallelLevels';

/**
 * The bands of a band split over the spectrum of its input and output: each band glows with
 * its branch's level, its crossovers drag, and its node sets the branch's level (up), pan
 * (across) and width (wheel).
 */
export function BandSplitDisplay({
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
            const signal = signalOf(telemetry, group.id);
            drawBandGlow(ctx, {
                edges,
                height,
                spectrum: signal?.post,
                bands: lights,
                selected,
                tint,
            });
            drawGrid(ctx, width, height);
            drawSignalSpectra(ctx, signal, width, height);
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
                title="Crossover frequencies and the level and pan of each band"
            />
        </div>
    );
}
