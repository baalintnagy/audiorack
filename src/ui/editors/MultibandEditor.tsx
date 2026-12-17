import { useRef, useState } from 'react';
import {
    SPECS,
    defaultMultibandBand,
    type MultibandBand,
    type MultibandParams,
} from '../../shared/effects';
import { ControlGroup, Toggle } from '../components/Controls';
import { Knob } from '../components/Knob';
import { useCanvasDrag } from '../display/pointer';
import { css, drawGrid, drawSignalSpectra, uiFont, withAlpha } from '../graph';
import { dbToGain } from '../../dsp/util';
import { useCanvas } from '../useCanvas';
import { BandStrip } from './BandStrip';
import {
    bandAtEvent,
    bandEdges,
    bandHandle,
    bandLabel,
    bandState,
    drawBandGlow,
    drawBandNames,
    drawBandNodes,
    drawCrossovers,
    toggleSoloOnly,
    type BandNode,
} from './bandDisplay';
import { BandColor } from './BandColor';
import { placeColor, placeTint, type EditorProps } from './types';
import { signalOf } from '../telemetry';

const GR_RANGE = 18;

/** Changes the number of bands while keeping existing band settings where possible. */
export function withBandCount(params: MultibandParams, count: number): MultibandParams {
    const presets: Record<number, number[]> = {
        2: [400],
        3: [200, 2500],
        4: [150, 1500, 6000],
    };
    const crossovers = presets[count];
    const bands = Array.from(
        { length: count },
        (_, index) => params.bands[index] ?? defaultMultibandBand(),
    );
    return { ...params, crossovers, bands };
}

export function MultibandEditor({ effect, setParams, color }: EditorProps<'multiband'>) {
    const p = effect.params;
    const [selected, setSelected] = useState(1);
    const shown = useRef<number[]>([]);
    const count = p.crossovers.length + 1;
    const band = p.bands[Math.min(selected, count - 1)];
    const bandIndex = Math.min(selected, count - 1);

    const updateBand = (index: number, patch: Partial<MultibandBand>) =>
        setParams({
            bands: p.bands.map((item, i) => (i === index ? { ...item, ...patch } : item)),
        });

    // Each band's node: up for the threshold, across the band for the ratio, the wheel for
    // makeup gain.
    const nodes: BandNode = {
        specs: { x: SPECS.ratio, y: SPECS.thresholdDb, ring: SPECS.makeupDb },
        values: p.bands.map((item) => ({
            x: item.ratio,
            y: item.thresholdDb,
            ring: item.makeupDb,
        })),
        onChange: (index, { x, y, ring }) =>
            updateBand(index, {
                ...(x === undefined ? {} : { ratio: x }),
                ...(y === undefined ? {} : { thresholdDb: y }),
                ...(ring === undefined ? {} : { makeupDb: ring }),
            }),
        format: ({ x, y, ring }) =>
            `${y.toFixed(1)} dB · ${x >= SPECS.ratio.max ? '∞' : x.toFixed(1)}:1 · makeup ${ring > 0 ? '+' : ''}${ring.toFixed(1)}`,
    };
    const tint = placeTint(p.bands, 4);
    const listen = (index: number) => {
        setSelected(index);
        setParams({ bands: toggleSoloOnly(p.bands, index) });
    };

    const { handlers: pointer, hot } = useCanvasDrag((point) =>
        bandHandle({
            point,
            crossovers: p.crossovers,
            onCrossovers: (crossovers) => setParams({ crossovers }),
            select: setSelected,
            node: nodes,
        }),
    );

    const ref = useCanvas(
        ({ ctx, width: w, height, telemetry, live }) => {
            const edges = bandEdges(p.crossovers, w);
            const soloed = p.bands.some((item) => item.solo);
            // The reduction of each band, then its output level in dB.
            const meters = telemetry?.meters.effects[effect.id] ?? [];
            const readings = meters.slice(0, count);
            drawBandGlow(
                ctx,
                edges,
                height,
                p.bands.map((item, index) => ({
                    level: dbToGain(meters[count + index] ?? -Infinity),
                    silenced: item.mute || (soloed && !item.solo),
                })),
                bandIndex,
                tint,
            );
            drawGrid(ctx, w, height);
            drawSignalSpectra(ctx, signalOf(telemetry, effect.id), w, height);
            // Without readings, as when processing stops, the bars empty at once.
            if (!telemetry) {
                shown.current = [];
            }
            p.bands.forEach((item, index) => {
                const reading = readings[index] ?? 0;
                const previous = shown.current[index] ?? 0;
                shown.current[index] = live
                    ? reading > previous
                        ? reading
                        : previous * 0.85 + reading * 0.15
                    : previous;
                const x = edges[index];
                const bandWidth = edges[index + 1] - edges[index];
                const barHeight =
                    (Math.min(GR_RANGE, shown.current[index]) / GR_RANGE) * height * 0.6;
                ctx.fillStyle = withAlpha(tint(index), 0.55);
                ctx.fillRect(x + bandWidth * 0.3, 0, bandWidth * 0.4, barHeight);
                if (!item.mute && !item.bypass) {
                    ctx.fillStyle = css('--text');
                    ctx.font = uiFont(11, 600);
                    ctx.textAlign = 'center';
                    ctx.fillText(
                        `-${shown.current[index].toFixed(1)} dB`,
                        x + bandWidth / 2,
                        barHeight + 16,
                    );
                    ctx.textAlign = 'start';
                }
            });
            drawBandNames(
                ctx,
                edges,
                height,
                p.bands.map((item, index) => `${bandLabel(index, count)}${bandState(item)}`),
                tint,
            );
            drawBandNodes(ctx, nodes, edges, height, bandIndex, tint, hot);
            drawCrossovers(ctx, p.crossovers, w, height, color);
        },
        [p, bandIndex, color, count, hot],
    );

    const bandColor = tint(bandIndex);
    return (
        <div className="editor multiband-editor">
            <div className="display">
                <canvas
                    ref={ref}
                    className="display-canvas interactive"
                    {...pointer}
                    onContextMenu={(event) => {
                        event.preventDefault();
                        listen(bandAtEvent(event, p.crossovers));
                    }}
                    title="Drag crossover handles · drag a band's node up for the threshold, sideways for the ratio · wheel for makeup · click a band to edit it · right-click it to hear it alone"
                />
            </div>
            <BandStrip
                bands={p.bands}
                picker={(index) => (
                    <BandColor
                        name={`the ${bandLabel(index, count).toLowerCase()} band`}
                        kind="band"
                        color={p.bands[index].color}
                        fallback={placeColor(index, 4)}
                        onChange={(color) => updateBand(index, { color })}
                    />
                )}
                selected={bandIndex}
                onSelect={setSelected}
                tint={tint}
                counts={[2, 3, 4]}
                onListen={listen}
                onCount={(value) => {
                    setParams(withBandCount(p, value));
                    setSelected((current) => Math.min(current, value - 1));
                }}
                color={color}
            />
            <div className="control-row">
                <ControlGroup
                    title={bandLabel(bandIndex, count)}
                    aside={
                        <BandColor
                            name={`the ${bandLabel(bandIndex, count).toLowerCase()} band`}
                            kind="band"
                            color={band.color}
                            fallback={placeColor(bandIndex, 4)}
                            onChange={(color) => updateBand(bandIndex, { color })}
                        />
                    }
                >
                    <Knob
                        spec={SPECS.thresholdDb}
                        value={band.thresholdDb}
                        onChange={(thresholdDb) => updateBand(bandIndex, { thresholdDb })}
                        color={bandColor}
                    />
                    <Knob
                        spec={SPECS.ratio}
                        value={band.ratio}
                        onChange={(ratio) => updateBand(bandIndex, { ratio })}
                        color={bandColor}
                    />
                    <Knob
                        spec={SPECS.attackMs}
                        value={band.attackMs}
                        onChange={(attackMs) => updateBand(bandIndex, { attackMs })}
                        color={bandColor}
                    />
                    <Knob
                        spec={SPECS.releaseMs}
                        value={band.releaseMs}
                        onChange={(releaseMs) => updateBand(bandIndex, { releaseMs })}
                        color={bandColor}
                    />
                    <Knob
                        spec={SPECS.makeupDb}
                        label="Gain"
                        value={band.makeupDb}
                        onChange={(makeupDb) => updateBand(bandIndex, { makeupDb })}
                        color={bandColor}
                    />
                    <div className="stack">
                        <Toggle
                            active={band.solo}
                            onChange={(solo) => updateBand(bandIndex, { solo })}
                            color="#ffd84f"
                            title={
                                'Hear only the soloed bands\nOr right-click a band to hear it alone'
                            }
                        >
                            Solo
                        </Toggle>
                        <Toggle
                            active={band.mute}
                            onChange={(mute) => updateBand(bandIndex, { mute })}
                            color="#ff5e7a"
                        >
                            Mute
                        </Toggle>
                        <Toggle
                            active={band.bypass}
                            onChange={(bypass) => updateBand(bandIndex, { bypass })}
                            color="#8a94a6"
                        >
                            Bypass
                        </Toggle>
                    </div>
                </ControlGroup>
                <ControlGroup title="Global">
                    <Knob
                        spec={SPECS.kneeDb}
                        value={p.kneeDb}
                        onChange={(kneeDb) => setParams({ kneeDb })}
                        color={color}
                    />
                    <Knob
                        spec={SPECS.outputDb}
                        value={p.outputDb}
                        onChange={(outputDb) => setParams({ outputDb })}
                        color={color}
                    />
                </ControlGroup>
            </div>
        </div>
    );
}
