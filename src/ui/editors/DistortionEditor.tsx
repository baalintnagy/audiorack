import { useMemo } from 'react';
import { cascadeMagnitude } from '../../dsp/biquad';
import {
    distort,
    distortionMakeup,
    preFilterCoefficients,
    toneCoefficients,
} from '../../dsp/kernels/distortion';
import {
    DISTORTION_STYLES,
    OVERSAMPLING_FACTORS,
    SPECS,
    type DistortionStyle,
} from '../../shared/effects';
import { ControlGroup, Segmented } from '../components/Controls';
import { Knob } from '../components/Knob';
import { drawHandleLine } from '../display/draw';
import { LINE_GRAB, settingHandle, specValue, wheelStep } from '../display/handles';
import { useCanvasDrag } from '../display/pointer';
import {
    css,
    dbToY,
    drawGrid,
    drawSignalSpectra,
    frequencyToX,
    pixelFrequencies,
    strokeCurve,
    withAlpha,
    xToFrequency,
} from '../graph';
import { signalOf, useTelemetryStore } from '../telemetry';
import { useCanvas } from '../useCanvas';
import { drawAxisLabel, drawCaption, readingOf, signed } from './specialDisplay';
import type { EditorProps } from './types';

const RANGE = 24;

const STYLE_LABELS: Record<DistortionStyle, string> = {
    overdrive: 'Drive',
    distortion: 'Dist',
    fuzz: 'Fuzz',
    crush: 'Crush',
};

const STYLE_TITLES: Record<DistortionStyle, string> = {
    overdrive: 'Overdrive: a mid hump into asymmetric soft clipping, like a pedal',
    distortion: 'Distortion: firm symmetric clipping, odd harmonics',
    fuzz: 'Fuzz: hard exponential clipping, lopsided and buzzing',
    crush: 'Bit crusher: fewer bits and a lower sample rate, aliasing and all',
};

export function DistortionEditor({ effect, setParams, color }: EditorProps<'distortion'>) {
    const p = effect.params;
    const store = useTelemetryStore();
    const crush = p.style === 'crush';
    const frequenciesFor = useMemo(() => {
        let cache: { width: number; values: Float32Array } | undefined;
        return (width: number) => {
            if (!cache || cache.width !== width) {
                cache = { width, values: pixelFrequencies(width) };
            }
            return cache.values;
        };
    }, []);

    // The filters: a line for the low cut before the curve, one for the tone after it.
    const { handlers: filterPointer, hot: filterHot } = useCanvasDrag((point) => {
        const lines = [
            { id: 'lowCut', spec: SPECS.distLowCutHz, value: p.lowCutHz, key: 'lowCutHz' },
            { id: 'tone', spec: SPECS.distToneHz, value: p.toneHz, key: 'toneHz' },
        ] as const;
        const line = lines.find(
            ({ value }) => Math.abs(point.x - frequencyToX(value, point.width)) <= LINE_GRAB,
        );
        if (!line) {
            return undefined;
        }
        return settingHandle({
            id: line.id,
            cursor: 'ew-resize',
            spec: line.spec,
            value: line.value,
            toValue: (to) => xToFrequency(to.x, to.width),
            onChange: (value) =>
                setParams(line.key === 'lowCutHz' ? { lowCutHz: value } : { toneHz: value }),
        });
    });

    const filterRef = useCanvas(
        ({ ctx, width, height, telemetry }) => {
            const sampleRate = telemetry?.sampleRate ?? store.sampleRate;
            const toY = (db: number) => dbToY(db, height, RANGE);
            drawGrid(ctx, width, height, { dbRange: RANGE, dbStep: RANGE / 4 });
            drawSignalSpectra(ctx, signalOf(telemetry, effect.id), width, height);
            const sections = [
                ...preFilterCoefficients(p, sampleRate),
                ...toneCoefficients(p.toneHz, sampleRate),
            ];
            const frequencies = frequenciesFor(width);
            const response = Float32Array.from(frequencies, (frequency) =>
                Math.max(
                    -RANGE * 2,
                    20 *
                        Math.log10(
                            Math.max(1e-6, cascadeMagnitude(sections, frequency, sampleRate)),
                        ),
                ),
            );
            strokeCurve(ctx, frequencies, response, width, toY, {
                stroke: color,
                lineWidth: 2.5,
                fill: withAlpha(color, 0.12),
                baseline: toY(0),
                glow: true,
            });
            (
                [
                    ['lowCut', p.lowCutHz, 'Low Cut'],
                    ['tone', p.toneHz, 'Tone'],
                ] as const
            ).forEach(([id, frequency, label]) => {
                const x = frequencyToX(frequency, width);
                drawHandleLine(
                    ctx,
                    [
                        [x, 0],
                        [x, height],
                    ],
                    { color, base: withAlpha(color, 0.55), hot: filterHot === id },
                );
                drawAxisLabel(ctx, label, x + 4, 28);
            });
            drawCaption(
                ctx,
                `${STYLE_LABELS[p.style]} · ${signed(p.driveDb, 1)} dB${crush ? ` · ${p.bits.toFixed(1)} bit · ÷${p.downsample.toFixed(1)}` : ''}`,
                10,
                16,
                color,
            );
        },
        [p, color, filterHot],
    );

    // The curve: dragging up drives it harder, the wheel sets the bias.
    const { handlers: curvePointer } = useCanvasDrag(({ y, height }) => {
        const set = (driveDb: number) =>
            setParams({ driveDb: specValue(SPECS.distDriveDb, driveDb) });
        return {
            cursor: 'ns-resize',
            drag: (to) => set(p.driveDb + ((y - to.y) / height) * SPECS.distDriveDb.max),
            reset: () => set(SPECS.distDriveDb.default),
            wheel: (direction, fine) =>
                setParams({ bias: wheelStep(SPECS.bias, p.bias, direction, fine) }),
        };
    });

    const curveRef = useCanvas(
        ({ ctx, width, height, telemetry }) => {
            const size = Math.min(width, height) - 16;
            const left = (width - size) / 2;
            const top = (height - size) / 2;
            const toX = (input: number) => left + ((input + 1) / 2) * size;
            const toY = (output: number) => top + size / 2 - (output * size) / 2;
            ctx.strokeStyle = css('--grid');
            ctx.lineWidth = 1;
            ctx.strokeRect(left + 0.5, top + 0.5, size, size);
            ctx.beginPath();
            ctx.moveTo(left, toY(0));
            ctx.lineTo(left + size, toY(0));
            ctx.moveTo(toX(0), top);
            ctx.lineTo(toX(0), top + size);
            ctx.stroke();
            // The straight line: what an undistorted signal would do.
            ctx.strokeStyle = css('--grid-strong');
            ctx.setLineDash([3, 4]);
            ctx.beginPath();
            ctx.moveTo(toX(-1), toY(-1));
            ctx.lineTo(toX(1), toY(1));
            ctx.stroke();
            ctx.setLineDash([]);
            const drive = Math.pow(10, p.driveDb / 20);
            const makeup = distortionMakeup(drive) * Math.pow(10, p.outputDb / 20);
            const levels = Math.pow(2, p.bits - 1);
            const curve = (input: number) => {
                const shaped = distort(p.style, input, drive, p.bias) * makeup;
                return crush ? Math.round(shaped * levels) / levels : shaped;
            };
            ctx.save();
            ctx.beginPath();
            ctx.rect(left, top, size, size);
            ctx.clip();
            ctx.strokeStyle = color;
            ctx.lineWidth = 2;
            ctx.shadowColor = color;
            ctx.shadowBlur = 8;
            ctx.beginPath();
            for (let px = 0; px <= size; px++) {
                const input = (px / size) * 2 - 1;
                const y = toY(Math.max(-1.1, Math.min(1.1, curve(input))));
                if (px === 0) {
                    ctx.moveTo(left + px, y);
                } else {
                    ctx.lineTo(left + px, y);
                }
            }
            ctx.stroke();
            ctx.restore();
            // How far the signal reaches into the curve now.
            const peakDb = readingOf(telemetry, effect.id, 0);
            if (peakDb !== undefined && peakDb > -60) {
                const input = Math.min(1, Math.pow(10, peakDb / 20) / drive);
                [input, -input].forEach((value) => {
                    ctx.beginPath();
                    ctx.arc(
                        toX(value),
                        toY(Math.max(-1.1, Math.min(1.1, curve(value)))),
                        4,
                        0,
                        Math.PI * 2,
                    );
                    ctx.fillStyle = '#ffffff';
                    ctx.fill();
                });
            }
            drawAxisLabel(ctx, `bias ${signed(p.bias)}%`, left + 4, top + size - 6);
        },
        [p, color, crush],
    );

    return (
        <div className="editor distortion-editor">
            <div className="display split">
                <canvas
                    ref={filterRef}
                    className="display-canvas interactive"
                    title="Tone shaping over the input and output spectra · drag the Low Cut and Tone lines"
                    {...filterPointer}
                />
                <canvas
                    ref={curveRef}
                    className="transfer-canvas"
                    title="Transfer curve at the drive, dots where the signal reaches · drag up or down for drive · wheel for bias"
                    {...curvePointer}
                />
            </div>
            <div className="control-row">
                <ControlGroup title="Drive">
                    <div className="stack distortion-styles">
                        <Segmented
                            label="Style"
                            value={p.style}
                            options={DISTORTION_STYLES.map((value) => ({
                                value,
                                label: STYLE_LABELS[value],
                                title: STYLE_TITLES[value],
                            }))}
                            onChange={(style) => setParams({ style })}
                            color={color}
                        />
                    </div>
                    <Knob
                        spec={SPECS.distDriveDb}
                        value={p.driveDb}
                        onChange={(driveDb) => setParams({ driveDb })}
                        color={color}
                        size={58}
                    />
                    <Knob
                        spec={SPECS.bias}
                        value={p.bias}
                        onChange={(bias) => setParams({ bias })}
                        color={color}
                    />
                </ControlGroup>
                <ControlGroup title="Tone">
                    <Knob
                        spec={SPECS.distLowCutHz}
                        value={p.lowCutHz}
                        onChange={(lowCutHz) => setParams({ lowCutHz })}
                        color={color}
                    />
                    <Knob
                        spec={SPECS.distToneHz}
                        value={p.toneHz}
                        onChange={(toneHz) => setParams({ toneHz })}
                        color={color}
                    />
                </ControlGroup>
                <ControlGroup title="Crush">
                    <Knob
                        spec={SPECS.bits}
                        value={p.bits}
                        onChange={(bits) => setParams({ bits })}
                        color={color}
                        disabled={!crush}
                    />
                    <Knob
                        spec={SPECS.downsample}
                        value={p.downsample}
                        onChange={(downsample) => setParams({ downsample })}
                        color={color}
                        disabled={!crush}
                    />
                </ControlGroup>
                <ControlGroup title="Output">
                    <div className="stack">
                        <Segmented
                            label="Oversampling"
                            value={p.oversampling}
                            options={OVERSAMPLING_FACTORS.map((value) => ({
                                value,
                                label: `${value}×`,
                                title: crush
                                    ? 'The crusher runs at the base rate'
                                    : value === 1
                                      ? 'Off: lightest on the CPU, most aliasing'
                                      : `${value}× the sample rate against aliasing`,
                            }))}
                            onChange={(oversampling) => setParams({ oversampling })}
                            color={color}
                        />
                    </div>
                    <Knob
                        spec={SPECS.mix}
                        value={p.mix}
                        onChange={(mix) => setParams({ mix })}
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
