import { useRef } from 'react';
import { FILTER_READINGS, filterCoefficients, lfoValue } from '../../dsp/kernels/filter';
import {
    FILTER_MODES,
    SLOPES,
    SPECS,
    type FilterMode,
    type FilterParams,
} from '../../shared/effects';
import { ControlGroup, Segmented } from '../components/Controls';
import { Knob } from '../components/Knob';
import { ResponseGraph } from '../components/ResponseGraph';
import { css, frequencyToX, withAlpha } from '../graph';
import { levelShare } from './specialDisplay';
import type { EditorProps } from './types';

/** Meter frames of the LFO's sweep the trail behind the cutoff keeps. */
const TRAIL_LENGTH = 18;
/** The glow at the cutoff fades out at this level of the output around it. */
const GLOW_FLOOR_DB = -48;
/** How much of the glow is left after each meter frame without a new peak. */
const GLOW_FADE = 0.85;
/** Half the width of the glow at the cutoff at its fullest, in pixels. */
const GLOW_WIDTH = 46;
/** The LFO scope in the display's top left corner, clear of the level labels at the right. */
const SCOPE = { width: 96, height: 34, inset: 10 };

const MODE_LABELS: Record<FilterMode, string> = {
    lowpass: 'LP',
    highpass: 'HP',
    bandpass: 'BP',
    notch: 'Notch',
};

/** Maps resonance to the handle's vertical position on the graph. */
function qToDb(q: number) {
    return 20 * Math.log10(q / 0.71);
}

/** A glowing column at the cutoff, as strong as what the filter leaves there. */
function drawCutoffGlow(
    ctx: CanvasRenderingContext2D,
    x: number,
    height: number,
    share: number,
    color: string,
) {
    if (share < 0.02) {
        return;
    }
    const half = GLOW_WIDTH * (0.5 + share / 2);
    const glow = ctx.createLinearGradient(x - half, 0, x + half, 0);
    glow.addColorStop(0, withAlpha(color, 0));
    glow.addColorStop(0.5, withAlpha(color, 0.3 * share));
    glow.addColorStop(1, withAlpha(color, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(x - half, 0, half * 2, height);
}

/** The cutoffs of the last frames, fading with age, so the LFO's sweep leaves a trail. */
function drawTrail(
    ctx: CanvasRenderingContext2D,
    trail: number[],
    width: number,
    height: number,
    color: string,
) {
    ctx.lineWidth = 2;
    trail.forEach((cutoff, index) => {
        const x = Math.round(frequencyToX(cutoff, width)) + 0.5;
        ctx.strokeStyle = withAlpha(color, (0.35 * (index + 1)) / trail.length);
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
    });
    ctx.lineWidth = 1;
}

/** One cycle of the LFO's shape, with a dot where it is now and its rate below. */
function drawLfoScope(
    ctx: CanvasRenderingContext2D,
    p: FilterParams,
    phase: number,
    color: string,
) {
    const { height, inset } = SCOPE;
    const left = inset;
    const top = inset;
    const middle = top + height / 2;
    const at = (t: number) => middle - (lfoValue(p.lfoShape, t) * (height - 8)) / 2;
    ctx.fillStyle = withAlpha(css('--display'), 0.75);
    ctx.strokeStyle = css('--grid');
    ctx.beginPath();
    ctx.roundRect(left, top, SCOPE.width, height, 4);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = withAlpha(color, 0.7);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let step = 0; step <= 48; step++) {
        const t = step / 48;
        const x = left + 4 + t * (SCOPE.width - 8);
        if (step === 0) {
            ctx.moveTo(x, at(t));
        } else {
            ctx.lineTo(x, at(t));
        }
    }
    ctx.stroke();
    ctx.lineWidth = 1;
    ctx.save();
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(left + 4 + phase * (SCOPE.width - 8), at(phase), 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = css('--grid-label');
    ctx.font = '10px ui-sans-serif, system-ui, sans-serif';
    ctx.fillText(`LFO ${p.lfoRate.toFixed(2)} Hz`, left + 2, top + height + 12);
}

export function FilterEditor({ effect, setParams, color }: EditorProps<'filter'>) {
    const p = effect.params;
    const live = useRef(p.cutoff);
    const trail = useRef<number[]>([]);
    const glow = useRef(0);
    return (
        <div className="editor filter-editor">
            <div className="display">
                <ResponseGraph
                    effectId={effect.id}
                    color={color}
                    range={30}
                    sections={(sampleRate) => filterCoefficients(p, live.current, sampleRate)}
                    deps={[p]}
                    title="Drag the handle sideways for cutoff, up and down for resonance · wheel for drive"
                    overlay={({ ctx, width, height, telemetry, live: fresh }) => {
                        const readings = telemetry?.meters.effects[effect.id] ?? [];
                        const modulated = readings[FILTER_READINGS.cutoff];
                        const sweeping = p.lfoDepth > 0;
                        live.current = sweeping && modulated ? modulated : p.cutoff;
                        if (fresh) {
                            const share = levelShare(
                                readings[FILTER_READINGS.atCutoff] ?? 0,
                                GLOW_FLOOR_DB,
                            );
                            glow.current = Math.max(share, glow.current * GLOW_FADE);
                            trail.current = sweeping
                                ? [...trail.current, live.current].slice(-TRAIL_LENGTH)
                                : [];
                        }
                        drawCutoffGlow(
                            ctx,
                            frequencyToX(live.current, width),
                            height,
                            glow.current,
                            color,
                        );
                        if (sweeping) {
                            const low = frequencyToX(p.cutoff / Math.pow(2, p.lfoDepth), width);
                            const high = frequencyToX(p.cutoff * Math.pow(2, p.lfoDepth), width);
                            ctx.fillStyle = withAlpha(color, 0.08);
                            ctx.fillRect(low, 0, high - low, height);
                            drawTrail(ctx, trail.current, width, height, color);
                            drawLfoScope(ctx, p, readings[FILTER_READINGS.phase] ?? 0, color);
                            const x = frequencyToX(live.current, width);
                            ctx.strokeStyle = withAlpha(color, 0.8);
                            ctx.setLineDash([2, 3]);
                            ctx.beginPath();
                            ctx.moveTo(x, 0);
                            ctx.lineTo(x, height);
                            ctx.stroke();
                            ctx.setLineDash([]);
                        }
                    }}
                    node={{
                        frequency: p.cutoff,
                        db: Math.min(28, qToDb(p.q)),
                        onDrag: (frequency, db) =>
                            setParams({
                                cutoff: Math.round(frequency),
                                q:
                                    Math.round(
                                        Math.min(
                                            SPECS.filterQ.max,
                                            Math.max(
                                                SPECS.filterQ.min,
                                                0.71 * Math.pow(10, db / 20),
                                            ),
                                        ) * 100,
                                    ) / 100,
                            }),
                        guides: { frequency: true, level: true },
                        ring: {
                            spec: SPECS.driveDb,
                            value: p.driveDb,
                            onChange: (driveDb) => setParams({ driveDb }),
                        },
                        onReset: () =>
                            setParams({
                                cutoff: SPECS.cutoff.default,
                                q: SPECS.filterQ.default,
                                driveDb: SPECS.driveDb.default,
                            }),
                    }}
                />
            </div>
            <div className="control-row">
                <ControlGroup title="Filter">
                    <div className="stack">
                        <Segmented
                            value={p.mode}
                            label="Mode"
                            options={FILTER_MODES.map((value) => ({
                                value,
                                label: MODE_LABELS[value],
                            }))}
                            onChange={(mode) => setParams({ mode })}
                            color={color}
                        />
                        <Segmented
                            label="Slope"
                            value={p.slope}
                            options={SLOPES.map((value) => ({ value, label: `${value}` }))}
                            onChange={(slope) => setParams({ slope })}
                            color={color}
                        />
                    </div>
                    <Knob
                        spec={SPECS.cutoff}
                        value={p.cutoff}
                        onChange={(cutoff) => setParams({ cutoff })}
                        color={color}
                    />
                    <Knob
                        spec={SPECS.filterQ}
                        value={p.q}
                        onChange={(q) => setParams({ q })}
                        color={color}
                    />
                    <Knob
                        spec={SPECS.driveDb}
                        value={p.driveDb}
                        onChange={(driveDb) => setParams({ driveDb })}
                        color={color}
                    />
                </ControlGroup>
                <ControlGroup title="LFO">
                    <Knob
                        spec={SPECS.lfoRate}
                        value={p.lfoRate}
                        onChange={(lfoRate) => setParams({ lfoRate })}
                        color={color}
                    />
                    <Knob
                        spec={SPECS.lfoDepth}
                        value={p.lfoDepth}
                        onChange={(lfoDepth) => setParams({ lfoDepth })}
                        color={color}
                    />
                    <div className="stack">
                        <Segmented
                            value={p.lfoShape}
                            options={[
                                { value: 'sine', label: 'Sine' },
                                { value: 'triangle', label: 'Tri' },
                            ]}
                            onChange={(lfoShape) => setParams({ lfoShape })}
                            color={color}
                        />
                    </div>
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
