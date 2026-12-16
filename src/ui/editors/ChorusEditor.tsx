import { chorusAmplitude, chorusVoiceDelay } from '../../dsp/kernels/chorus';
import { CHORUS_VOICES, SPECS } from '../../shared/effects';
import { ControlGroup, Segmented } from '../components/Controls';
import { Knob } from '../components/Knob';
import { specValue } from '../display/handles';
import { drawControlNode, nodeHandle, type ControlNode } from '../display/node';
import { useCanvasDrag } from '../display/pointer';
import { fromNormalized, toNormalized } from '../format';
import { withAlpha } from '../graph';
import { signalOf } from '../telemetry';
import { useCanvas } from '../useCanvas';
import {
    drawAxisLabel,
    drawCaption,
    drawGridLine,
    formatSeconds,
    levelShare,
    readingOf,
} from './effectDisplay';
import { BAND_COLORS, type EditorProps } from './types';

const PAD = 14;
/** The display shows two cycles of the LFO. */
const CYCLES = 2;
/** The voices start to glow above this level of the chorus's output. */
const GLOW_FLOOR_DB = -48;

function voiceColor(index: number, color: string) {
    return index === 0 ? color : BAND_COLORS[(index * 3) % BAND_COLORS.length];
}

export function ChorusEditor({ effect, setParams, color }: EditorProps<'chorus'>) {
    const p = effect.params;
    const amplitude = chorusAmplitude(p);

    /**
     * The sweep around the center delay: full depth fills the display, so the traces show the
     * depth by their height.
     */
    const sweep = (height: number) => {
        const middle = height / 2;
        const reach = middle - PAD - 8;
        return {
            middle,
            reach,
            toY: (delayMs: number) =>
                amplitude > 0
                    ? middle - ((delayMs - p.delayMs) / amplitude) * reach * (p.depth / 100)
                    : middle,
        };
    };

    // The node: up for depth, sideways for rate, its ring the center delay.
    const node = (
        width: number,
        height: number,
    ): ControlNode<{ depth?: number; rate?: number }> => {
        const { middle, reach } = sweep(height);
        const span = width - PAD * 2;
        return {
            x: PAD + toNormalized(SPECS.chorusRate, p.rate) * span,
            y: middle - reach * (p.depth / 100),
            atX: (x) => ({
                rate: specValue(
                    SPECS.chorusRate,
                    fromNormalized(SPECS.chorusRate, (x - PAD) / span),
                ),
            }),
            atY: (y) => ({ depth: specValue(SPECS.chorusDepth, ((middle - y) / reach) * 100) }),
            apply: (patch) => setParams(patch),
            ring: {
                spec: SPECS.chorusDelayMs,
                value: p.delayMs,
                onChange: (delayMs) => setParams({ delayMs }),
            },
            reset: {
                node: () =>
                    setParams({
                        delayMs: SPECS.chorusDelayMs.default,
                        rate: SPECS.chorusRate.default,
                        depth: SPECS.chorusDepth.default,
                    }),
                x: () => setParams({ rate: SPECS.chorusRate.default }),
                y: () => setParams({ depth: SPECS.chorusDepth.default }),
            },
            across: { left: 0, right: width },
            down: { top: 0, bottom: height },
        };
    };

    const { handlers: pointer, hot } = useCanvasDrag((point) =>
        nodeHandle(point, node(point.width, point.height)),
    );

    const ref = useCanvas(
        ({ ctx, width, height, telemetry }) => {
            const { middle, toY } = sweep(height);
            const toX = (phase: number) => PAD + (phase / CYCLES) * (width - PAD * 2);
            for (let cycle = 0; cycle <= CYCLES * 4; cycle++) {
                drawGridLine(ctx, toX(cycle / 4), height, true, cycle % 4 === 0);
            }
            drawGridLine(ctx, middle, width, false, true);
            drawAxisLabel(ctx, `${p.delayMs.toFixed(1)} ms`, width - 4, middle - 4, 'end');
            if (amplitude > 0) {
                const top = toY(p.delayMs + amplitude);
                const bottom = toY(p.delayMs - amplitude);
                ctx.fillStyle = withAlpha(color, 0.07);
                ctx.fillRect(0, top, width, bottom - top);
                drawAxisLabel(ctx, `+${amplitude.toFixed(1)}`, width - 4, top - 4, 'end');
                drawAxisLabel(ctx, `−${amplitude.toFixed(1)}`, width - 4, bottom + 12, 'end');
            }
            drawAxisLabel(ctx, formatSeconds(CYCLES / p.rate), toX(CYCLES) - 4, height - 4, 'end');
            drawAxisLabel(ctx, `full depth ±${(p.delayMs * 0.5).toFixed(1)} ms`, PAD, height - 4);
            const phase = readingOf(telemetry, effect.id, 0) ?? 0;
            // The voices glow with the chorus's own output.
            const rms = signalOf(telemetry, effect.id)?.output.rms ?? [0, 0];
            const glow = rms.map((level) => levelShare(level, GLOW_FLOOR_DB));
            // Each voice's delay over two cycles, the left channel solid, the right dashed.
            ([0, 1] as const).forEach((channel) => {
                for (let voice = 0; voice < p.voices; voice++) {
                    const tint = voiceColor(voice, color);
                    ctx.beginPath();
                    for (let px = PAD; px <= width - PAD; px += 2) {
                        const at = ((px - PAD) / (width - PAD * 2)) * CYCLES;
                        const y = toY(chorusVoiceDelay(p, voice, channel, at));
                        if (px === PAD) {
                            ctx.moveTo(px, y);
                        } else {
                            ctx.lineTo(px, y);
                        }
                    }
                    ctx.setLineDash(channel === 1 ? [4, 4] : []);
                    ctx.strokeStyle = withAlpha(tint, channel === 0 ? 0.85 : 0.5);
                    ctx.lineWidth = channel === 0 ? 2 : 1.5;
                    ctx.stroke();
                    ctx.setLineDash([]);
                    // Where the voice is now, in both cycles, swelling with its channel's level.
                    const size = (channel === 0 ? 4 : 3) * (1 + glow[channel]);
                    [phase, phase + 1].forEach((at) => {
                        ctx.beginPath();
                        ctx.arc(
                            toX(at),
                            toY(chorusVoiceDelay(p, voice, channel, at)),
                            size,
                            0,
                            Math.PI * 2,
                        );
                        ctx.fillStyle = tint;
                        ctx.shadowColor = tint;
                        ctx.shadowBlur = 12 * glow[channel];
                        ctx.fill();
                        ctx.shadowBlur = 0;
                    });
                }
            });
            [phase, phase + 1].forEach((at) => drawGridLine(ctx, toX(at), height, true, true));
            drawControlNode(ctx, node(width, height), color, hot);
            drawCaption(
                ctx,
                `${p.voices} voice${p.voices > 1 ? 's' : ''} · ${p.delayMs.toFixed(1)} ms ± ${amplitude.toFixed(1)} · ${p.rate.toFixed(2)} Hz`,
                PAD,
                18,
                color,
            );
        },
        [p, color, hot],
    );

    return (
        <div className="editor chorus-editor">
            <div className="display">
                <canvas
                    ref={ref}
                    className="display-canvas interactive"
                    title="Each voice's delay over two LFO cycles, left solid, right dashed · drag the node up for depth, sideways for rate · its ring or the wheel for the delay"
                    {...pointer}
                />
            </div>
            <div className="control-row">
                <ControlGroup title="Voices">
                    <div className="stack">
                        <Segmented
                            label="Voices"
                            value={p.voices}
                            options={CHORUS_VOICES.map((value) => ({ value, label: `${value}` }))}
                            onChange={(voices) => setParams({ voices })}
                            color={color}
                        />
                    </div>
                    <Knob
                        spec={SPECS.chorusDelayMs}
                        value={p.delayMs}
                        onChange={(delayMs) => setParams({ delayMs })}
                        color={color}
                    />
                    <Knob
                        spec={SPECS.spread}
                        value={p.spread}
                        onChange={(spread) => setParams({ spread })}
                        color={color}
                    />
                </ControlGroup>
                <ControlGroup title="Modulation">
                    <Knob
                        spec={SPECS.chorusRate}
                        value={p.rate}
                        onChange={(rate) => setParams({ rate })}
                        color={color}
                    />
                    <Knob
                        spec={SPECS.chorusDepth}
                        value={p.depth}
                        onChange={(depth) => setParams({ depth })}
                        color={color}
                    />
                    <Knob
                        spec={SPECS.signedFeedback}
                        value={p.feedback}
                        onChange={(feedback) => setParams({ feedback })}
                        color={color}
                    />
                </ControlGroup>
                <ControlGroup title="Output">
                    <Knob
                        spec={SPECS.wetHighCut}
                        label="Tone"
                        value={p.highCutHz}
                        onChange={(highCutHz) => setParams({ highCutHz })}
                        color={color}
                    />
                    <Knob
                        spec={SPECS.blendMix}
                        value={p.mix}
                        onChange={(mix) => setParams({ mix })}
                        color={color}
                    />
                </ControlGroup>
            </div>
        </div>
    );
}
