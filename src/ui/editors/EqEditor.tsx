import {
    useEffect,
    useMemo,
    useRef,
    useState,
    type MouseEvent,
    type PointerEvent,
    type WheelEvent,
} from 'react';
import { eqListenCoefficients, eqResponseDb, sectionsResponseDb } from '../../dsp/eq';
import {
    EQ_BAND_TYPES,
    MAX_EQ_BANDS,
    SLOPES,
    SPECS,
    defaultEqBand,
    type EqBand,
    type EqBandType,
} from '../../shared/effects';
import {
    BandChip,
    ControlGroup,
    PlusIcon,
    HeadphonesIcon,
    Segmented,
    Toggle,
} from '../components/Controls';
import { Knob } from '../components/Knob';
import { drawRing, ringTurn } from '../display/draw';
import { nodePart, specValue, wheelStep } from '../display/handles';
import { drawControlGuides, nodeHandle, type ControlNode } from '../display/node';
import { wheelEditsDisplays, type DragHandle } from '../display/pointer';
import {
    css,
    dbToY,
    drawGrid,
    drawSignalSpectra,
    frequencyToX,
    pixelFrequencies,
    strokeCurve,
    uiFont,
    withAlpha,
    xToFrequency,
    yToDb,
} from '../graph';
import { formatFrequency, fromNormalized, toNormalized } from '../format';
import { signalOf, useTelemetryStore } from '../telemetry';
import { useCanvas } from '../useCanvas';
import { placeNewBand } from './eqPlacement';
import { BandColor } from './BandColor';
import { placeColor, type EditorProps } from './types';
import { clamp, roundTo } from '../../dsp/util';

const RANGES = [6, 12, 18, 30];
const NODE_RADIUS = 7;
/** Radius of the Q ring around each band's point. */
const RING_RADIUS = NODE_RADIUS + 7;
/** Pointer travel, in pixels, that turns the Q ring through its whole range. */
const RING_DRAG_PIXELS = 160;
/** Share of the pointer movement applied while Shift is held. */
const FINE_SCALE = 0.2;

const TYPE_LABELS: Record<EqBandType, string> = {
    bell: 'Bell',
    lowshelf: 'Low Shelf',
    highshelf: 'High Shelf',
    lowcut: 'Low Cut',
    highcut: 'High Cut',
    notch: 'Notch',
    bandpass: 'Band Pass',
};

function hasGain(type: EqBandType) {
    return type === 'bell' || type === 'lowshelf' || type === 'highshelf';
}

function bandColor(bands: EqBand[], band: EqBand) {
    return band.color ?? placeColor(bands.indexOf(band));
}

export function EqEditor({ effect, setParams, color }: EditorProps<'eq'>) {
    const { bands, outputDb, listen } = effect.params;
    const [selectedId, setSelectedId] = useState<string | undefined>(bands[0]?.id);
    const [range, setRange] = useState(18);
    const [showPre, setShowPre] = useState(true);
    const store = useTelemetryStore();
    const drag = useRef<
        | {
              id: string;
              pointerId: number;
              /** Set while the ring is turned: Q along the knob's scale, and the last pointer y. */
              ring?: { position: number; lastY: number };
              /** Set while a guide is dragged: only its frequency, or only its gain. */
              guide?: DragHandle;
          }
        | undefined
    >(undefined);
    // The band whose ring is under the pointer, to highlight it.
    const [hotRing, setHotRing] = useState<string>();
    // The `id` of the selected band's guide under the pointer, to highlight it.
    const [hotGuide, setHotGuide] = useState<string>();
    const size = useRef({ width: 1, height: 1 });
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

    const ref = useCanvas(
        ({ ctx, width, height, telemetry }) => {
            size.current = { width, height };
            // The spectra going into and coming out of this equalizer, not the rack.
            const own = signalOf(telemetry, effect.id);
            const sampleRate = telemetry?.sampleRate ?? store.sampleRate;
            const frequencies = frequenciesFor(width);
            const toY = (db: number) => dbToY(db, height, range);
            drawGrid(ctx, width, height, { dbRange: range, dbStep: range <= 6 ? 2 : range / 3 });
            drawSignalSpectra(ctx, own, width, height, showPre);
            bands.forEach((band) => {
                if (!band.enabled) {
                    return;
                }
                const response = eqResponseDb([band], frequencies, sampleRate);
                const tint = bandColor(bands, band);
                const isSelected = band.id === selectedId;
                strokeCurve(ctx, frequencies, response, width, toY, {
                    stroke: withAlpha(tint, isSelected ? 0.9 : 0.35),
                    lineWidth: 1,
                    fill: withAlpha(tint, isSelected ? 0.22 : 0.08),
                    baseline: toY(0),
                });
            });
            const total = eqResponseDb(bands, frequencies, sampleRate);
            strokeCurve(ctx, frequencies, total, width, toY, {
                stroke: listened ? withAlpha(css('--curve'), 0.35) : css('--curve'),
                lineWidth: 2.2,
                glow: !listened,
            });
            if (listened) {
                // What is heard while listening: only the frequencies the band acts on.
                const heard = sectionsResponseDb(
                    eqListenCoefficients(listened, sampleRate),
                    frequencies,
                    sampleRate,
                );
                const tint = bandColor(bands, listened);
                strokeCurve(ctx, frequencies, heard, width, toY, {
                    stroke: tint,
                    lineWidth: 2.2,
                    fill: withAlpha(tint, 0.18),
                    baseline: height,
                    glow: true,
                });
            }
            bands.forEach((band) => {
                const x = frequencyToX(band.frequency, width);
                const y = toY(hasGain(band.type) ? band.gainDb : 0);
                const tint = bandColor(bands, band);
                if (band.id === selectedId) {
                    // The selected band's guides drag its frequency and its gain.
                    drawControlGuides(ctx, bandNode(band, width, height), tint, hotGuide);
                }
                // The ring shows Q, which the wheel sets.
                drawRing(
                    ctx,
                    x,
                    y,
                    RING_RADIUS,
                    band.enabled ? tint : css('--node-disabled'),
                    ringTurn(SPECS.q, band.q),
                    hotRing === band.id,
                );
                ctx.beginPath();
                ctx.arc(x, y, NODE_RADIUS, 0, Math.PI * 2);
                ctx.fillStyle = band.enabled ? tint : css('--node-disabled');
                ctx.globalAlpha = band.id === selectedId ? 1 : 0.8;
                ctx.fill();
                ctx.globalAlpha = 1;
                ctx.lineWidth = band.id === selectedId ? 2.5 : 1;
                ctx.strokeStyle = band.id === selectedId ? '#ffffff' : 'rgb(0 0 0 / 50%)';
                ctx.stroke();
                ctx.fillStyle = '#0b0d10';
                ctx.font = uiFont(9, 'bold');
                ctx.textAlign = 'center';
                ctx.fillText(String(bands.indexOf(band) + 1), x, y + 3);
                ctx.textAlign = 'start';
            });
        },
        [bands, selectedId, range, showPre, hotRing, hotGuide, listened],
    );

    const hit = (event: MouseEvent<HTMLCanvasElement>) => {
        const rect = event.currentTarget.getBoundingClientRect();
        const x = event.clientX - rect.left;
        const y = event.clientY - rect.top;
        const { width, height } = size.current;
        // The point's center moves it, its ring sets Q; centers win over overlapping rings.
        const partOf = (candidate: EqBand) =>
            nodePart(
                { x, y },
                frequencyToX(candidate.frequency, width),
                dbToY(hasGain(candidate.type) ? candidate.gainDb : 0, height, range),
                RING_RADIUS,
            );
        const reversed = [...bands].reverse();
        const band =
            reversed.find((candidate) => partOf(candidate) === 'center') ??
            reversed.find((candidate) => partOf(candidate) === 'ring');
        // Away from every point, the selected band's guides: frequency down, gain across.
        const guide =
            band || !selected
                ? undefined
                : nodeHandle({ x, y, width, height }, bandNode(selected, width, height));
        return { x, y, band, part: band && partOf(band), guide, width, height };
    };

    const onPointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
        const { band, part, guide, x, y, width, height } = hit(event);
        if (guide && selected && event.button === 0) {
            drag.current = { id: selected.id, pointerId: event.pointerId, guide };
            guide.drag?.({ x, y, width, height });
            event.currentTarget.setPointerCapture(event.pointerId);
            return;
        }
        if (band && part === 'ring' && event.button === 0 && !event.altKey) {
            selectBand(band);
            drag.current = {
                id: band.id,
                pointerId: event.pointerId,
                ring: { position: toNormalized(SPECS.q, band.q), lastY: y },
            };
            event.currentTarget.setPointerCapture(event.pointerId);
            return;
        }
        if (band) {
            if (event.button === 2 || event.altKey) {
                if (event.altKey) {
                    updateBand(band.id, { enabled: !band.enabled });
                }
                return;
            }
            selectBand(band);
            drag.current = { id: band.id, pointerId: event.pointerId };
            event.currentTarget.setPointerCapture(event.pointerId);
            return;
        }
        if (event.button !== 0) {
            return;
        }
        touched.current = Math.round(xToFrequency(x, width));
    };

    /**
     * A double-click on a point flattens its band and gives it a Q of 1 at the same frequency;
     * away from the points it adds a band there.
     */
    const onDoubleClick = (event: MouseEvent<HTMLCanvasElement>) => {
        drag.current = undefined;
        const { band, guide, x, y, width, height } = hit(event);
        if (band) {
            selectBand(band);
            updateBand(band.id, { gainDb: 0, q: 1 });
        } else if (!guide && bands.length < MAX_EQ_BANDS) {
            addBand({
                frequency: Math.round(xToFrequency(x, width)),
                gainDb: roundTo(yToDb(y, height, range), 1),
            });
        }
    };

    const onPointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
        if (!drag.current) {
            const { band, part, guide } = hit(event);
            event.currentTarget.style.cursor =
                part === 'ring' ? 'ns-resize' : part === 'center' ? 'move' : (guide?.cursor ?? '');
            const hot = part === 'ring' ? band?.id : undefined;
            if (hot !== hotRing) {
                setHotRing(hot);
            }
            if (guide?.id !== hotGuide) {
                setHotGuide(guide?.id);
            }
            return;
        }
        const band = bands.find((candidate) => candidate.id === drag.current?.id);
        if (!band) {
            return;
        }
        const { x, y, width, height } = hit(event);
        const ring = drag.current.ring;
        if (ring) {
            // Up raises Q like a knob; Shift for fine steps.
            const scale = event.shiftKey ? FINE_SCALE : 1;
            ring.position += ((ring.lastY - y) / RING_DRAG_PIXELS) * scale;
            ring.lastY = y;
            updateBand(band.id, { q: specValue(SPECS.q, fromNormalized(SPECS.q, ring.position)) });
            return;
        }
        const guide = drag.current.guide;
        if (guide) {
            guide.drag?.({ x, y, width, height });
            return;
        }
        const frequency = clamp(xToFrequency(x, width), 20, 20000);
        const patch: Partial<EqBand> = { frequency: roundTo(frequency, 1) };
        if (hasGain(band.type) && !event.shiftKey) {
            const gain = Math.min(
                SPECS.gainDb.max,
                Math.max(SPECS.gainDb.min, yToDb(y, height, range)),
            );
            patch.gainDb = roundTo(gain, 1);
        }
        updateBand(band.id, patch);
    };

    const onWheel = (event: WheelEvent<HTMLCanvasElement>) => {
        const { band } = hit(event);
        const target = band ?? selected;
        if (!target || !wheelEditsDisplays()) {
            return;
        }
        const direction = event.deltaY < 0 ? 1 : -1;
        updateBand(target.id, { q: wheelStep(SPECS.q, target.q, direction, event.shiftKey) });
    };

    return (
        <div className="editor eq-editor">
            <div className="display">
                <canvas
                    data-info="display"
                    ref={ref}
                    className="display-canvas interactive"
                    onPointerDown={onPointerDown}
                    onPointerMove={onPointerMove}
                    onPointerUp={() => (drag.current = undefined)}
                    onPointerCancel={() => (drag.current = undefined)}
                    onPointerLeave={() => {
                        if (!drag.current) {
                            setHotRing(undefined);
                            setHotGuide(undefined);
                        }
                    }}
                    onWheel={onWheel}
                    onDoubleClick={onDoubleClick}
                    onContextMenu={(event) => {
                        event.preventDefault();
                        const { band } = hit(event);
                        if (band) {
                            toggleListen(band);
                        } else if (listened) {
                            setParams({ listen: '' });
                        }
                    }}
                    title="Double-click to add a band · drag a point to move it, its ring for Q · double-click a point for 0 dB and a Q of 1 · right-click to listen to its band alone · Alt-click to turn it on or off"
                />
                {listened && (
                    <div className="display-overlay top-left">
                        <Toggle
                            info="listening"
                            active
                            onChange={() => setParams({ listen: '' })}
                            color={bandColor(bands, listened)}
                            title={`Listening to band ${bands.indexOf(listened) + 1} alone\nClick or right-click away from the points to hear the whole EQ`}
                        >
                            <HeadphonesIcon /> Band {bands.indexOf(listened) + 1}
                        </Toggle>
                    </div>
                )}
                <div className="display-overlay top-right">
                    <Segmented
                        info="range"
                        value={range}
                        options={RANGES.map((value) => ({ value, label: `±${value}` }))}
                        onChange={setRange}
                        color={color}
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
                {bands.length === 0 && (
                    <div className="display-hint">Double-click anywhere to add a band</div>
                )}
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
                    title="Add a band\nNear the frequency last worked on, clear of the other bands"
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
                                options={SLOPES.map((value) => ({ value, label: `${value}` }))}
                                onChange={(slope) => updateBand(selected.id, { slope })}
                                color={bandColor(bands, selected)}
                            />
                        )}
                        <div className="stack">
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
                                title={`${selected.id === listen ? 'Stop listening to' : 'Listen to'} band ${bands.indexOf(selected) + 1} alone\nOr right-click its point`}
                            >
                                Listen
                            </Toggle>
                        </div>
                    </ControlGroup>
                ) : (
                    <div className="control-placeholder">Select a band to edit it</div>
                )}
                <ControlGroup title="Output">
                    <Knob
                        spec={SPECS.outputDb}
                        value={outputDb}
                        onChange={(value) => setParams({ outputDb: value })}
                        color={color}
                    />
                </ControlGroup>
            </div>
        </div>
    );
}
