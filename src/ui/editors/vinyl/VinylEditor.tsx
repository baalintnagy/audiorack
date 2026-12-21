import { useRef } from 'react';
import { VINYL_FIELDS, vinylBand, vinylCoefficients } from '../../../dsp/kernels/vinyl';
import { SPECS } from '../../../shared/effects';
import { ControlGroup, Segmented } from '../../components/Controls';
import { Knob } from '../../components/Knob';
import { ResponseGraph } from '../../components/ResponseGraph';
import { specValue } from '../../display/handles';
import { css, dbToY, tracePath, withAlpha } from '../../graph';
import { useTelemetry } from '../../telemetry';
import { useCanvas } from '../../useCanvas';
import { drawAxisLabel, drawGridLine, readingOf } from '../shared/effectDisplay';
import { traceSpan } from './vinylTrace';
import { bindParams, type EditorProps } from '../types';
import { clamp } from '../../../dsp/util';
import { drawRecord, drawReel, drawSparks, drawWidth } from './vinylDisplay';

const RANGE = 24;

/** Saturation on the graph's vertical axis: none at 0 dB, full at the top. */
const SATURATION_DB = 18;

const TRACE_LENGTH = 150;

/** Meter frames a second, and how often the tape reels turn. */
const FRAME_RATE = 30;

const REEL_RATE = 0.9;

/** The rate knobs are small, beside the depth they pace, so all the controls fit in one row. */
const RATE_KNOB = 32;

/** Share of the sparks' brightness left after each meter frame. */
const SPARK_FADE = 0.8;

/** The age whose band ends at `frequency`, the inverse of {@link vinylBand}'s high corner. */
function ageAt(frequency: number): number {
    return (Math.log(frequency / 20000) / Math.log(0.15)) * 100;
}

export function VinylEditor({ effect, setParams, color }: EditorProps<'vinyl'>) {
    const p = effect.params;
    const { bind } = bindParams(p, setParams);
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
        const cents = readingOf(telemetry, effect.id, VINYL_FIELDS.cents) ?? 0;
        const steps = Math.min(TRACE_LENGTH, frames);
        const history = trace.current;
        history.copyWithin(0, steps);
        history.fill(cents, TRACE_LENGTH - steps);
        // The record turns as often as its warp passes the needle.
        const rate = (tape ? REEL_RATE : p.warpRate) / FRAME_RATE;
        turn.current = (turn.current + frames * rate * Math.pow(2, cents / 1200)) % 1;
        const clicks = readingOf(telemetry, effect.id, VINYL_FIELDS.clicks) ?? 0;
        const pops = readingOf(telemetry, effect.id, VINYL_FIELDS.pops) ?? 0;
        const fade = Math.pow(SPARK_FADE, frames);
        sparks.current = Math.max(
            sparks.current * fade,
            clicks > 0 ? Math.min(1, 0.6 + clicks / 8) : 0,
        );
        flash.current = Math.max(flash.current * fade, pops > 0 ? 1 : 0);
    });

    const sideRef = useCanvas(
        ({ ctx, width, height, telemetry }) => {
            const cents = readingOf(telemetry, effect.id, VINYL_FIELDS.cents) ?? 0;
            const span = traceSpan(p);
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
                const dropout = readingOf(telemetry, effect.id, VINYL_FIELDS.dropout) ?? 1;
                ctx.fillStyle = dropout < 0.95 ? withAlpha(color, 0.25) : css('--text-dim');
                ctx.fillRect(width * 0.5 - 6, split - 6, 12, 5);
                if (dropout < 0.95) {
                    drawAxisLabel(ctx, 'dropout', width * 0.5, split - 10, 'center');
                }
            } else {
                const radius = Math.min(split * 0.44, width * 0.36);
                drawRecord(ctx, width / 2, split / 2 + 2, radius, angle, p.warp / 100, color);
                // The tonearm resting in the groove, swaying with the bends.
                const sway = (clamp(cents, -span, span) / span) * 0.05;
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
            // The stereo width in the corner, which the node's ring sets.
            const fan = Math.min(28, split * 0.3);
            drawWidth(ctx, fan + 14, fan + 10, fan, p.width, color);
            drawAxisLabel(ctx, `Width ${Math.round(p.width)} %`, 8, fan + 26);
            // The pitch over the last few seconds.
            const traceTop = split + 6;
            const traceHeight = height - traceTop - 4;
            const toY = (value: number) =>
                traceTop + traceHeight / 2 - (value / span) * (traceHeight / 2);
            drawGridLine(ctx, toY(0), width, false, true);
            drawAxisLabel(ctx, `±${span} ct`, width - 4, traceTop + 10, 'end');
            ctx.strokeStyle = color;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            tracePath(
                ctx,
                trace.current.length,
                (index) => (index / (TRACE_LENGTH - 1)) * width,
                (index) => toY(clamp(trace.current[index], -span, span)),
            );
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
                    title="How age and saturation shape the frequency spectrum"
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
                            spec: SPECS.width,
                            ...bind('width'),
                        },
                        onReset: () =>
                            setParams({
                                age: SPECS.age.default,
                                saturation: SPECS.saturation.default,
                                width: SPECS.width.default,
                            }),
                    }}
                />
                <div className="display-overlay top-left">
                    <Segmented
                        info="mode"
                        hint="Character: vinyl record or tape"
                        {...bind('mode')}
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
                    />
                </div>
                <canvas
                    data-info="machine"
                    ref={sideRef}
                    className="effect-side-canvas"
                    title="The medium turning, with its warps, and the pitch bends of wow, flutter and warp"
                />
            </div>
            <div className="control-row">
                <ControlGroup title="Wow">
                    <Knob spec={SPECS.wow} label="Depth" {...bind('wow')} />
                    <Knob spec={SPECS.wowRate} size={RATE_KNOB} {...bind('wowRate')} />
                </ControlGroup>
                <ControlGroup title="Flutter">
                    <Knob spec={SPECS.flutter} label="Depth" {...bind('flutter')} />
                    <Knob spec={SPECS.flutterRate} size={RATE_KNOB} {...bind('flutterRate')} />
                </ControlGroup>
                <ControlGroup title={tape ? 'Stretch' : 'Warp'}>
                    <Knob spec={SPECS.warp} label="Depth" {...bind('warp')} />
                    <Knob spec={SPECS.warpRate} size={RATE_KNOB} {...bind('warpRate')} />
                </ControlGroup>
                <ControlGroup title="Character">
                    <Knob spec={SPECS.saturation} {...bind('saturation')} />
                    <Knob spec={SPECS.age} {...bind('age')} />
                    <Knob spec={SPECS.width} {...bind('width')} />
                    <Knob spec={SPECS.mix} {...bind('mix')} />
                </ControlGroup>
                <ControlGroup title="Noise">
                    <Knob spec={SPECS.noise} {...bind('noise')} />
                    <Knob
                        spec={SPECS.crackle}
                        label={tape ? 'Dropouts' : 'Crackle'}
                        {...bind('crackle')}
                    />
                    {tape && (
                        <Knob spec={SPECS.dropoutRate} size={RATE_KNOB} {...bind('dropoutRate')} />
                    )}
                </ControlGroup>
            </div>
        </div>
    );
}
