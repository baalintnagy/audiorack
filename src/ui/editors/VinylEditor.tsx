import { useRef } from 'react';
import { vinylBand, vinylCoefficients } from '../../dsp/kernels/vinyl';
import { SPECS } from '../../shared/effects';
import { ControlGroup, Segmented } from '../components/Controls';
import { Knob } from '../components/Knob';
import { ResponseGraph } from '../components/ResponseGraph';
import { specValue } from '../display/handles';
import { css, dbToY, withAlpha } from '../graph';
import { useTelemetry } from '../telemetry';
import { useCanvas } from '../useCanvas';
import { drawAxisLabel, drawGridLine, readingOf } from './specialDisplay';
import type { EditorProps } from './types';

const RANGE = 24;
/** Saturation on the graph's vertical axis: none at 0 dB, full at the top. */
const SATURATION_DB = 18;
/** Pitch deviation the trace spans either way, in cents. */
const TRACE_CENTS = 15;
const TRACE_LENGTH = 150;
/** Turns per meter frame at 33⅓ rpm and 30 frames a second; tape reels turn a little faster. */
const RECORD_TURN = 33.333 / 60 / 30;
const REEL_TURN = 0.9 / 30;
/** Where the kernel's readings sit (see `VinylKernel.takeMeters`). */
const READINGS = { cents: 0, dropout: 1, clicks: 2, pops: 3 } as const;
/** Share of the sparks' brightness left after each meter frame. */
const SPARK_FADE = 0.8;

/** The age whose band ends at `frequency`, the inverse of {@link vinylBand}'s high corner. */
function ageAt(frequency: number): number {
    return (Math.log(frequency / 20000) / Math.log(0.15)) * 100;
}

function drawRecord(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    angle: number,
    color: string,
) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fillStyle = '#0b0c0f';
    ctx.fill();
    ctx.strokeStyle = 'rgb(255 255 255 / 5%)';
    ctx.lineWidth = 1;
    for (let groove = radius * 0.42; groove < radius - 2; groove += 3) {
        ctx.beginPath();
        ctx.arc(0, 0, groove, 0, Math.PI * 2);
        ctx.stroke();
    }
    // A highlight that shows the turning.
    ctx.strokeStyle = 'rgb(255 255 255 / 14%)';
    ctx.lineWidth = radius * 0.5;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.7, -0.35, 0.35);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.36, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.fillStyle = withAlpha('#000000', 0.35);
    ctx.fillRect(-radius * 0.2, -radius * 0.04, radius * 0.4, radius * 0.08);
    ctx.beginPath();
    ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
    ctx.fillStyle = '#d8dde6';
    ctx.fill();
    ctx.restore();
}

/** Dust sparks around the needle by their brightness, and a ring for a scratch. */
function drawSparks(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    sparks: number,
    flash: number,
    radius: number,
    color: string,
) {
    if (sparks > 0.02) {
        ctx.fillStyle = withAlpha('#fff4d6', sparks);
        ctx.shadowColor = color;
        ctx.shadowBlur = 6;
        for (let spark = 0; spark < 8; spark++) {
            const angle = Math.random() * Math.PI * 2;
            const distance = 3 + Math.random() * radius * 0.18;
            ctx.fillRect(x + Math.cos(angle) * distance, y + Math.sin(angle) * distance, 2, 2);
        }
        ctx.shadowBlur = 0;
    }
    if (flash > 0.02) {
        ctx.strokeStyle = withAlpha(color, flash);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(x, y, 4 + (1 - flash) * radius * 0.25, 0, Math.PI * 2);
        ctx.stroke();
    }
}

function drawReel(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    wound: number,
    angle: number,
    color: string,
) {
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.arc(0, 0, radius * (0.35 + 0.6 * wound), 0, Math.PI * 2);
    ctx.fillStyle = '#3a2a1c';
    ctx.fill();
    ctx.rotate(angle);
    ctx.strokeStyle = withAlpha(color, 0.9);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();
    for (let spoke = 0; spoke < 3; spoke++) {
        const a = (spoke * Math.PI * 2) / 3;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * radius * 0.2, Math.sin(a) * radius * 0.2);
        ctx.lineTo(Math.cos(a) * radius * 0.95, Math.sin(a) * radius * 0.95);
        ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.18, 0, Math.PI * 2);
    ctx.fillStyle = '#d8dde6';
    ctx.fill();
    ctx.restore();
}

export function VinylEditor({ effect, setParams, color }: EditorProps<'vinyl'>) {
    const p = effect.params;
    const tape = p.mode === 'tape';
    const band = vinylBand(p.age);
    const trace = useRef(new Float32Array(TRACE_LENGTH));
    const turn = useRef(0);
    /** How bright the dust sparks and the scratch flash are, fading between frames. */
    const sparks = useRef(0);
    const flash = useRef(0);
    // Record every frame as it comes, so the trace and the turning keep time even while the
    // display redraws less often.
    useTelemetry((telemetry, frames) => {
        const cents = readingOf(telemetry, effect.id, READINGS.cents) ?? 0;
        const steps = Math.min(TRACE_LENGTH, frames);
        const history = trace.current;
        history.copyWithin(0, steps);
        history.fill(cents, TRACE_LENGTH - steps);
        const rate = tape ? REEL_TURN : RECORD_TURN;
        turn.current = (turn.current + frames * rate * Math.pow(2, cents / 1200)) % 1;
        const clicks = readingOf(telemetry, effect.id, READINGS.clicks) ?? 0;
        const pops = readingOf(telemetry, effect.id, READINGS.pops) ?? 0;
        const fade = Math.pow(SPARK_FADE, frames);
        sparks.current = Math.max(
            sparks.current * fade,
            clicks > 0 ? Math.min(1, 0.6 + clicks / 8) : 0,
        );
        flash.current = Math.max(flash.current * fade, pops > 0 ? 1 : 0);
    });

    const sideRef = useCanvas(
        ({ ctx, width, height, telemetry }) => {
            const cents = readingOf(telemetry, effect.id, READINGS.cents) ?? 0;
            const split = height * 0.58;
            const angle = turn.current * Math.PI * 2;
            if (tape) {
                const radius = Math.min(split * 0.38, width * 0.17);
                const y = split / 2 + 2;
                drawReel(ctx, width * 0.3, y, radius, 0.7, angle, color);
                drawReel(ctx, width * 0.7, y, radius, 0.35, angle * 1.3, color);
                // The tape between the reels, past the head.
                ctx.strokeStyle = '#5b412b';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(width * 0.3, y + radius * 0.75);
                ctx.lineTo(width * 0.5, split - 6);
                ctx.lineTo(width * 0.7, y + radius * 0.55);
                ctx.stroke();
                // The head lights up with the signal and goes dark through a dropout.
                const dropout = readingOf(telemetry, effect.id, READINGS.dropout) ?? 1;
                ctx.fillStyle = dropout < 0.95 ? withAlpha(color, 0.25) : css('--text-dim');
                ctx.fillRect(width * 0.5 - 6, split - 6, 12, 5);
                if (dropout < 0.95) {
                    drawAxisLabel(ctx, 'dropout', width * 0.5, split - 10, 'center');
                }
            } else {
                const radius = Math.min(split * 0.44, width * 0.36);
                drawRecord(ctx, width / 2, split / 2 + 2, radius, angle, color);
                // The tonearm resting in the groove, swaying with the wow.
                const sway = (cents / TRACE_CENTS) * 0.05;
                ctx.save();
                ctx.translate(width / 2 + radius * 1.05, 8);
                ctx.rotate(0.55 + sway);
                ctx.strokeStyle = '#c9ced8';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(0, 0);
                ctx.lineTo(0, radius * 1.05);
                ctx.stroke();
                ctx.restore();
                // Dust sparks at the needle, and a flash for each scratch.
                const tipAngle = 0.55 + sway;
                const tipX = width / 2 + radius * 1.05 - Math.sin(tipAngle) * radius * 1.05;
                const tipY = 8 + Math.cos(tipAngle) * radius * 1.05;
                drawSparks(ctx, tipX, tipY, sparks.current, flash.current, radius, color);
            }
            // The pitch over the last few seconds.
            const traceTop = split + 6;
            const traceHeight = height - traceTop - 4;
            const toY = (value: number) =>
                traceTop + traceHeight / 2 - (value / TRACE_CENTS) * (traceHeight / 2);
            drawGridLine(ctx, toY(0), width, false, true);
            drawAxisLabel(ctx, `±${TRACE_CENTS} ct`, width - 4, traceTop + 10, 'end');
            ctx.strokeStyle = color;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            trace.current.forEach((value, index) => {
                const x = (index / (TRACE_LENGTH - 1)) * width;
                const y = toY(Math.max(-TRACE_CENTS, Math.min(TRACE_CENTS, value)));
                if (index === 0) {
                    ctx.moveTo(x, y);
                } else {
                    ctx.lineTo(x, y);
                }
            });
            ctx.stroke();
            drawAxisLabel(ctx, `${cents >= 0 ? '+' : ''}${cents.toFixed(1)} ct`, 4, traceTop + 10);
        },
        [p, color, tape],
    );

    return (
        <div className="editor vinyl-editor">
            <div className="display split">
                <ResponseGraph
                    effectId={effect.id}
                    color={color}
                    range={RANGE}
                    deps={[p]}
                    title="The worn bandwidth over the input and output spectra · drag the node sideways for age, up for saturation · its ring or the wheel for noise"
                    sections={(sampleRate) => vinylCoefficients(p, sampleRate)}
                    overlay={({ ctx, width, height }) => {
                        // The noise floor the medium adds.
                        if (p.noise > 0) {
                            const top = dbToY(-RANGE + (p.noise / 100) * 10, height, RANGE);
                            ctx.fillStyle = withAlpha(color, 0.1);
                            ctx.fillRect(0, top, width, height - top);
                        }
                    }}
                    node={{
                        frequency: band.high,
                        db: (p.saturation / 100) * SATURATION_DB,
                        onDrag: (frequency, db) =>
                            setParams({
                                age: specValue(SPECS.age, ageAt(frequency)),
                                saturation: specValue(SPECS.saturation, (db / SATURATION_DB) * 100),
                            }),
                        guides: { frequency: true, level: true },
                        ring: {
                            spec: SPECS.noise,
                            value: p.noise,
                            onChange: (noise) => setParams({ noise }),
                        },
                        onReset: () =>
                            setParams({
                                age: SPECS.age.default,
                                saturation: SPECS.saturation.default,
                                noise: SPECS.noise.default,
                            }),
                    }}
                />
                <canvas
                    ref={sideRef}
                    className="special-side-canvas"
                    title="The medium turning, and the pitch drift of wow and flutter"
                />
            </div>
            <div className="control-row">
                <ControlGroup title="Medium">
                    <div className="stack">
                        <Segmented
                            label="Mode"
                            value={p.mode}
                            options={[
                                {
                                    value: 'vinyl',
                                    label: 'Vinyl',
                                    title: 'Off-center wow, surface noise, clicks and pops',
                                },
                                {
                                    value: 'tape',
                                    label: 'Tape',
                                    title: 'Drifting wow, head bump, hiss and dropouts',
                                },
                            ]}
                            onChange={(mode) => setParams({ mode })}
                            color={color}
                        />
                    </div>
                </ControlGroup>
                <ControlGroup title="Motion">
                    <Knob
                        spec={SPECS.wow}
                        value={p.wow}
                        onChange={(wow) => setParams({ wow })}
                        color={color}
                    />
                    <Knob
                        spec={SPECS.flutter}
                        value={p.flutter}
                        onChange={(flutter) => setParams({ flutter })}
                        color={color}
                    />
                </ControlGroup>
                <ControlGroup title="Character">
                    <Knob
                        spec={SPECS.saturation}
                        value={p.saturation}
                        onChange={(saturation) => setParams({ saturation })}
                        color={color}
                    />
                    <Knob
                        spec={SPECS.age}
                        value={p.age}
                        onChange={(age) => setParams({ age })}
                        color={color}
                    />
                    <Knob
                        spec={SPECS.width}
                        value={p.width}
                        onChange={(width) => setParams({ width })}
                        color={color}
                    />
                </ControlGroup>
                <ControlGroup title="Noise">
                    <Knob
                        spec={SPECS.noise}
                        value={p.noise}
                        onChange={(noise) => setParams({ noise })}
                        color={color}
                    />
                    <Knob
                        spec={SPECS.crackle}
                        label={tape ? 'Dropouts' : 'Crackle'}
                        value={p.crackle}
                        onChange={(crackle) => setParams({ crackle })}
                        color={color}
                    />
                </ControlGroup>
                <ControlGroup title="Mix">
                    <Knob
                        spec={SPECS.mix}
                        value={p.mix}
                        onChange={(mix) => setParams({ mix })}
                        color={color}
                    />
                </ControlGroup>
            </div>
        </div>
    );
}
