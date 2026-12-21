import { useEffect, useMemo, useRef, useState } from 'react';
import {
    EQ_BAND_TYPES,
    MAX_EQ_BANDS,
    SPECS,
    defaultEqBand,
    type EqBand,
    type EqBandType,
} from '../../../shared/effects';
import { BandChip, ControlGroup, Segmented, Stack, Toggle } from '../../components/Controls';
import { PlusIcon, HeadphonesIcon } from '../../components/icons';
import { Knob } from '../../components/Knob';
import { specValue } from '../../display/handles';
import type { ControlNode } from '../../display/node';
import { dbToY, frequencyToX, pixelFrequencies, xToFrequency, yToDb } from '../../graph';
import { formatFrequency, formatValue } from '../../format';
import { signalOf, useTelemetryStore } from '../../telemetry';
import { useCanvas } from '../../useCanvas';
import { SLOPE_OPTIONS } from '../shared/options';
import { placeNewBand } from './eqPlacement';
import { BandColor } from '../shared/BandColor';
import { bandColor, drawEqDisplay, hasGain } from './eqDisplay';
import { useEqPointer } from './eqPointer';
import { placeColor, type EditorProps } from '../types';
import { clamp, roundTo } from '../../../dsp/util';

const RANGES = [6, 12, 18, 30];

const TYPE_LABELS: Record<EqBandType, string> = {
    bell: 'Bell',
    lowshelf: 'Low Shelf',
    highshelf: 'High Shelf',
    lowcut: 'Low Cut',
    highcut: 'High Cut',
    notch: 'Notch',
    bandpass: 'Band Pass',
};

export function EqEditor({ effect, setParams }: EditorProps<'eq'>) {
    const { bands, outputDb, listen } = effect.params;
    const [selectedId, setSelectedId] = useState<string | undefined>(bands[0]?.id);
    const [range, setRange] = useState(18);
    const [showPre, setShowPre] = useState(true);
    const store = useTelemetryStore();
    const selected = bands.find((band) => band.id === selectedId);
    // The band heard on its own, if any.
    const listened = bands.find((band) => band.id === listen);
    // The frequency last worked on, near which a new band goes.
    const touched = useRef<number>(undefined);

    // Leaving the panel stops listening, so a band is never heard alone unseen.
    const stopListening = useRef(() => setParams({ listen: '' }));
    stopListening.current = () => setParams({ listen: '' });
    useEffect(() => () => stopListening.current(), []);

    const updateBand = (id: string, patch: Partial<EqBand>) => {
        if (patch.frequency !== undefined) {
            touched.current = patch.frequency;
        }
        setParams({ bands: bands.map((band) => (band.id === id ? { ...band, ...patch } : band)) });
    };

    const selectBand = (band: EqBand) => {
        setSelectedId(band.id);
        touched.current = band.frequency;
    };

    /** Listens to a band on its own, or to the whole EQ again if it was already. */
    const toggleListen = (band: EqBand) => {
        selectBand(band);
        setParams({ listen: listen === band.id ? '' : band.id });
    };

    const addBand = (partial: Partial<EqBand>) => {
        const created = defaultEqBand(partial);
        setParams({ bands: [...bands, created] });
        selectBand(created);
    };

    /**
     * A band's point as a control node, for its guides: from top to bottom for the frequency and,
     * on bands with a gain, across for the gain. Its center and ring are handled here, with the
     * other bands' points.
     */
    const bandNode = (
        band: EqBand,
        width: number,
        height: number,
    ): ControlNode<Partial<EqBand>> => ({
        x: frequencyToX(band.frequency, width),
        y: dbToY(hasGain(band.type) ? band.gainDb : 0, height, range),
        atX: (x) => ({
            frequency: roundTo(clamp(xToFrequency(x, width), 20, 20000), 1),
        }),
        atY: (y) =>
            hasGain(band.type) ? { gainDb: specValue(SPECS.gainDb, yToDb(y, height, range)) } : {},
        apply: (patch) => updateBand(band.id, patch),
        ring: { spec: SPECS.q, value: band.q, onChange: (q) => updateBand(band.id, { q }) },
        across: hasGain(band.type) ? { left: 0, right: width } : undefined,
        down: { top: 0, bottom: height },
    });

    const removeBand = (id: string) => {
        setParams({
            bands: bands.filter((band) => band.id !== id),
            ...(listen === id ? { listen: '' } : {}),
        });
        if (selectedId === id) {
            setSelectedId(undefined);
        }
    };

    const frequenciesFor = useMemo(() => {
        let cache: { width: number; values: Float32Array } | undefined;
        return (width: number) => {
            if (!cache || cache.width !== width) {
                cache = { width, values: pixelFrequencies(width) };
            }
            return cache.values;
        };
    }, []);

    const pointer = useEqPointer({
        bands,
        selected,
        listened,
        range,
        bandNode,
        updateBand,
        selectBand,
        addBand,
        toggleListen,
        stopListening: () => setParams({ listen: '' }),
        touch: (frequency) => (touched.current = frequency),
    });

    const ref = useCanvas(
        ({ ctx, width, height, telemetry }) => {
            pointer.size.current = { width, height };
            drawEqDisplay(ctx, {
                width,
                height,
                bands,
                selectedId,
                listened,
                range,
                showPre,
                signal: signalOf(telemetry, effect.id),
                sampleRate: telemetry?.sampleRate ?? store.sampleRate,
                frequencies: frequenciesFor(width),
                guides: selected && bandNode(selected, width, height),
                hotRing: pointer.hotRing,
                hotGuide: pointer.hotGuide,
            });
        },
        [bands, selectedId, range, showPre, pointer.hotRing, pointer.hotGuide, listened],
    );

    return (
        <div className="editor eq-editor">
            <div className="display">
                <canvas
                    data-info="display"
                    ref={ref}
                    className="display-canvas interactive"
                    {...pointer.handlers}
                    title="How the EQ bands shape the frequency spectrum"
                />
                {listened && (
                    <div className="display-overlay top-left">
                        <Toggle
                            info="listening"
                            active
                            onChange={() => setParams({ listen: '' })}
                            color={bandColor(bands, listened)}
                            title={`Listening to band ${bands.indexOf(listened) + 1} alone\nRestores playback of the whole EQ`}
                        >
                            <HeadphonesIcon /> Band {bands.indexOf(listened) + 1}
                        </Toggle>
                    </div>
                )}
                <div className="display-overlay top-right">
                    <Segmented
                        info="range"
                        hint="Gain range of the display, in dB"
                        value={range}
                        options={RANGES.map((value) => ({
                            value,
                            label: `±${value}`,
                            title: `The display spans ±${value} dB`,
                        }))}
                        onChange={setRange}
                    />
                    <Toggle
                        active={showPre}
                        onChange={setShowPre}
                        title="Show input spectrum"
                        info="pre"
                    >
                        Pre
                    </Toggle>
                </div>
                {bands.length === 0 && <div className="display-hint">No EQ bands</div>}
            </div>
            <div className="band-strip">
                {bands.map((band, index) => (
                    <BandChip
                        key={band.id}
                        color={bandColor(bands, band)}
                        selected={band.id === selectedId}
                        off={!band.enabled}
                        number={index + 1}
                        detail={formatFrequency(band.frequency)}
                        listening={band.id === listen}
                        title={[
                            `Band ${index + 1}: ${TYPE_LABELS[band.type]} at ${formatFrequency(band.frequency)}`,
                            [
                                hasGain(band.type) && formatValue(SPECS.gainDb, band.gainDb),
                                `Q ${formatValue(SPECS.q, band.q)}`,
                                !band.enabled && 'switched off',
                                band.id === listen && 'heard alone',
                            ]
                                .filter(Boolean)
                                .join(', '),
                            'Click to edit it, right-click to hear it alone',
                        ].join('\n')}
                        onClick={() => selectBand(band)}
                        onContextMenu={(event) => {
                            event.preventDefault();
                            toggleListen(band);
                        }}
                        remove={{
                            label: `Remove band ${index + 1}`,
                            onClick: () => removeBand(band.id),
                        }}
                        picker={
                            <BandColor
                                name={`band ${index + 1}`}
                                kind="band"
                                color={band.color}
                                fallback={placeColor(index)}
                                onChange={(color) => updateBand(band.id, { color })}
                                label={index + 1}
                            />
                        }
                    >
                        <span>{TYPE_LABELS[band.type]}</span>
                    </BandChip>
                ))}
                <button
                    type="button"
                    className="band-chip add"
                    data-info="addBand"
                    disabled={bands.length >= MAX_EQ_BANDS}
                    title={
                        'Add a band\nNear the frequency last worked on, clear of the other bands'
                    }
                    aria-label="Add a band"
                    onClick={() =>
                        addBand({
                            frequency: placeNewBand(
                                touched.current ?? selected?.frequency ?? 1000,
                                bands.map((band) => band.frequency),
                            ),
                        })
                    }
                >
                    <PlusIcon />
                </button>
            </div>
            <div className="control-row">
                {selected ? (
                    <ControlGroup
                        title={`Band ${bands.indexOf(selected) + 1}`}
                        aside={
                            <BandColor
                                name={`band ${bands.indexOf(selected) + 1}`}
                                kind="band"
                                color={selected.color}
                                fallback={placeColor(bands.indexOf(selected))}
                                onChange={(color) => updateBand(selected.id, { color })}
                            />
                        }
                    >
                        <label className="select-field">
                            <span>Type</span>
                            <select
                                value={selected.type}
                                onChange={(event) => {
                                    // The options are the band types, so one always matches.
                                    const type = EQ_BAND_TYPES.find(
                                        (option) => option === event.target.value,
                                    );
                                    if (type) {
                                        updateBand(selected.id, { type });
                                    }
                                }}
                            >
                                {EQ_BAND_TYPES.map((type) => (
                                    <option key={type} value={type}>
                                        {TYPE_LABELS[type]}
                                    </option>
                                ))}
                            </select>
                        </label>
                        <Knob
                            spec={SPECS.frequency}
                            value={selected.frequency}
                            onChange={(frequency) => updateBand(selected.id, { frequency })}
                            color={bandColor(bands, selected)}
                        />
                        <Knob
                            spec={SPECS.gainDb}
                            value={selected.gainDb}
                            disabled={!hasGain(selected.type)}
                            onChange={(gainDb) => updateBand(selected.id, { gainDb })}
                            color={bandColor(bands, selected)}
                        />
                        <Knob
                            spec={SPECS.q}
                            value={selected.q}
                            defaultValue={
                                hasGain(selected.type) && selected.type === 'bell' ? 1 : 0.71
                            }
                            onChange={(q) => updateBand(selected.id, { q })}
                            color={bandColor(bands, selected)}
                        />
                        {(selected.type === 'lowcut' || selected.type === 'highcut') && (
                            <Segmented
                                info="slope"
                                label="Slope"
                                value={selected.slope}
                                options={SLOPE_OPTIONS}
                                onChange={(slope) => updateBand(selected.id, { slope })}
                                color={bandColor(bands, selected)}
                            />
                        )}
                        <Stack>
                            <Toggle
                                info="bandOn"
                                active={selected.enabled}
                                onChange={(enabled) => updateBand(selected.id, { enabled })}
                                color={bandColor(bands, selected)}
                            >
                                On
                            </Toggle>
                            <Toggle
                                info="bandListen"
                                active={selected.id === listen}
                                onChange={() => toggleListen(selected)}
                                color={bandColor(bands, selected)}
                                title={`${selected.id === listen ? 'Stop listening to' : 'Listen to'} band ${bands.indexOf(selected) + 1} alone`}
                            >
                                Listen
                            </Toggle>
                        </Stack>
                    </ControlGroup>
                ) : (
                    <div className="control-placeholder">Select a band to edit it</div>
                )}
                <ControlGroup title="Output">
                    <Knob
                        spec={SPECS.outputDb}
                        value={outputDb}
                        onChange={(value) => setParams({ outputDb: value })}
                    />
                </ControlGroup>
            </div>
        </div>
    );
}
