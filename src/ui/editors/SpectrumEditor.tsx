import { useRef, useState, type PointerEvent } from 'react';
import {
    ANALYZER_CHANNELS,
    FFT_SIZES,
    SPECS,
    SPECTRUM_SCALES,
    type AnalyzerChannel,
    type SpectrumScale,
} from '../../shared/effects';
import { SILENCE_DB, SPECTRUM_BINS, SPECTRUM_FREQUENCIES } from '../../shared/spectrum';
import { ControlGroup, Segmented, Toggle } from '../components/Controls';
import { Knob } from '../components/Knob';
import { formatFrequency } from '../format';
import {
    drawFrequencyGrid,
    plotHeight,
    scaleToFrequency,
    scaleToX,
} from '../display/frequencyScale';
import { css, tracePath, uiFont, withAlpha } from '../graph';
import { useTelemetry } from '../telemetry';
import { useCanvas } from '../useCanvas';
import type { EditorProps } from './types';

export const CHANNEL_LABELS: Record<AnalyzerChannel, string> = {
    mono: 'Mono',
    left: 'L',
    right: 'R',
    mid: 'Mid',
    side: 'Side',
};

const SCALE_LABELS: Record<SpectrumScale, { label: string; title: string }> = {
    linear: { label: 'Lin', title: 'Linear: every kilohertz takes the same width' },
    log: { label: 'Log', title: 'Logarithmic: every octave takes the same width' },
    semitone: { label: 'ST', title: 'Semitones: octaves marked out by note, with a keyboard' },
};

const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const PEAK_FALL_DB = 0.35;
const SILENT_SPECTRUM = new Array<number>(SPECTRUM_BINS).fill(SILENCE_DB);

export function noteName(frequency: number): string {
    const midi = 69 + 12 * Math.log2(frequency / 440);
    const nearest = Math.round(midi);
    const cents = Math.round((midi - nearest) * 100);
    const name = `${NOTES[((nearest % 12) + 12) % 12]}${Math.floor(nearest / 12) - 1}`;
    return cents === 0 ? name : `${name} ${cents > 0 ? '+' : ''}${cents}c`;
}

/** Applies the display tilt that makes typical program material read roughly flat. */
export function tilted(db: number, frequency: number, tilt: number) {
    return db + tilt * Math.log2(frequency / 1000);
}

/** Interpolated value of a log-spaced spectrum at an arbitrary frequency. */
function valueAt(spectrum: Float32Array, frequency: number): number {
    const position =
        (Math.log(frequency / SPECTRUM_FREQUENCIES[0]) /
            Math.log(SPECTRUM_FREQUENCIES[SPECTRUM_BINS - 1] / SPECTRUM_FREQUENCIES[0])) *
        (SPECTRUM_BINS - 1);
    const base = Math.max(0, Math.min(SPECTRUM_BINS - 2, Math.floor(position)));
    const fraction = Math.min(1, Math.max(0, position - base));
    return spectrum[base] * (1 - fraction) + spectrum[base + 1] * fraction;
}

export function SpectrumEditor({ effect, setParams, color }: EditorProps<'spectrum'>) {
    const p = effect.params;
    const [hover, setHover] = useState<{ x: number; y: number }>();
    const display = useRef(new Float32Array(SPECTRUM_BINS).fill(SILENCE_DB));
    const peaks = useRef(new Float32Array(SPECTRUM_BINS).fill(SILENCE_DB));

    useTelemetry((telemetry, frames) => {
        // Without readings, as while bypassed, the spectrum falls away as it does in silence.
        // After missed frames it has fallen as far as that time would have taken it.
        const readings = telemetry.meters.effects[effect.id];
        const data = readings?.length === SPECTRUM_BINS ? readings : SILENT_SPECTRUM;
        // Rise instantly, fall according to the smoothing setting.
        const keep = Math.pow(Math.min(0.97, (p.smoothing / 100) * 0.97), frames);
        data.forEach((value, index) => {
            const previous = display.current[index];
            display.current[index] =
                value > previous ? value : previous * keep + value * (1 - keep);
            peaks.current[index] = Math.max(value, peaks.current[index] - PEAK_FALL_DB * frames);
        });
    });

    const ref = useCanvas(
        ({ ctx, width, height }) => {
            const range = p.rangeDb;
            // The semitone scale keeps its keyboard below the spectrum.
            const plot = plotHeight(p.scale, height);
            const toY = (db: number) => Math.min(plot, Math.max(0, (-db / range) * plot));
            const toX = (frequency: number) => scaleToX(p.scale, frequency, width);
            drawFrequencyGrid(ctx, p.scale, width, height);
            ctx.save();
            ctx.font = uiFont(10);
            for (let db = -12; db > -range; db -= 12) {
                const y = Math.round(toY(db)) + 0.5;
                ctx.strokeStyle = css('--grid');
                ctx.beginPath();
                ctx.moveTo(0, y);
                ctx.lineTo(width, y);
                ctx.stroke();
                ctx.fillStyle = css('--grid-label');
                ctx.fillText(`${db}`, width - 26, y - 3);
            }
            ctx.restore();

            const points = Array.from(display.current, (value, index) => {
                const frequency = SPECTRUM_FREQUENCIES[index];
                return [toX(frequency), toY(tilted(value, frequency, p.tilt))];
            });
            const gradient = ctx.createLinearGradient(0, 0, 0, plot);
            gradient.addColorStop(0, withAlpha(color, 0.55));
            gradient.addColorStop(1, withAlpha(color, 0.04));
            ctx.beginPath();
            ctx.moveTo(0, plot);
            points.forEach(([x, y]) => ctx.lineTo(x, y));
            ctx.lineTo(width, plot);
            ctx.closePath();
            ctx.fillStyle = gradient;
            ctx.fill();
            ctx.beginPath();
            points.forEach(([x, y], index) => (index === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
            ctx.strokeStyle = color;
            ctx.lineWidth = 1.6;
            ctx.shadowColor = color;
            ctx.shadowBlur = 8;
            ctx.stroke();
            ctx.shadowBlur = 0;

            if (p.peakHold) {
                ctx.beginPath();
                tracePath(
                    ctx,
                    peaks.current.length,
                    (index) => toX(SPECTRUM_FREQUENCIES[index]),
                    (index) =>
                        toY(tilted(peaks.current[index], SPECTRUM_FREQUENCIES[index], p.tilt)),
                );
                ctx.strokeStyle = withAlpha('#ffffff', 0.45);
                ctx.lineWidth = 1;
                ctx.stroke();
            }

            if (hover) {
                const frequency = scaleToFrequency(p.scale, hover.x, width);
                const level = tilted(valueAt(display.current, frequency), frequency, p.tilt);
                ctx.strokeStyle = withAlpha('#ffffff', 0.35);
                ctx.setLineDash([3, 3]);
                ctx.beginPath();
                ctx.moveTo(Math.round(hover.x) + 0.5, 0);
                ctx.lineTo(Math.round(hover.x) + 0.5, plot);
                ctx.stroke();
                ctx.setLineDash([]);
                const label = `${formatFrequency(frequency)} · ${noteName(frequency)} · ${level.toFixed(1)} dB`;
                ctx.font = uiFont(11, 600);
                const textWidth = ctx.measureText(label).width;
                const boxX = Math.min(width - textWidth - 16, hover.x + 10);
                ctx.fillStyle = 'rgb(10 12 16 / 85%)';
                ctx.fillRect(boxX, 8, textWidth + 12, 22);
                ctx.fillStyle = css('--text');
                ctx.fillText(label, boxX + 6, 23);
            }
        },
        [p, hover, color],
    );

    const onPointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
        const rect = event.currentTarget.getBoundingClientRect();
        setHover({ x: event.clientX - rect.left, y: event.clientY - rect.top });
    };

    return (
        <div className="editor analyzer-editor">
            <div className="display">
                <canvas
                    ref={ref}
                    className="display-canvas"
                    onPointerMove={onPointerMove}
                    onPointerLeave={() => setHover(undefined)}
                />
            </div>
            <div className="control-row">
                <ControlGroup title="Source">
                    <div className="stack">
                        <Segmented
                            label="Channel"
                            value={p.channel}
                            options={ANALYZER_CHANNELS.map((value) => ({
                                value,
                                label: CHANNEL_LABELS[value],
                            }))}
                            onChange={(channel) => setParams({ channel })}
                            color={color}
                        />
                        <Segmented
                            label="Resolution"
                            value={p.fftSize}
                            options={FFT_SIZES.map((value) => ({
                                value,
                                label: `${value / 1024}k`,
                            }))}
                            onChange={(fftSize) => setParams({ fftSize })}
                            color={color}
                        />
                    </div>
                </ControlGroup>
                <ControlGroup title="Display">
                    <Knob
                        spec={SPECS.analyzerRange}
                        value={p.rangeDb}
                        onChange={(rangeDb) => setParams({ rangeDb })}
                        color={color}
                    />
                    <Knob
                        spec={SPECS.tilt}
                        value={p.tilt}
                        onChange={(tilt) => setParams({ tilt })}
                        color={color}
                    />
                    <Knob
                        spec={SPECS.smoothing}
                        value={p.smoothing}
                        onChange={(smoothing) => setParams({ smoothing })}
                        color={color}
                    />
                    <div className="stack">
                        <Segmented
                            label="Scale"
                            value={p.scale}
                            options={SPECTRUM_SCALES.map((value) => ({
                                value,
                                ...SCALE_LABELS[value],
                            }))}
                            onChange={(scale) => setParams({ scale })}
                            color={color}
                        />
                        <Toggle
                            active={p.peakHold}
                            onChange={(peakHold) => setParams({ peakHold })}
                            color={color}
                        >
                            Peaks
                        </Toggle>
                    </div>
                </ControlGroup>
            </div>
        </div>
    );
}
