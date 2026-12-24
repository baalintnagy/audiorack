import { useState } from 'react';
import { tapFilterCoefficients } from '../../dsp/kernels/delay';
import { SPECS, type DelayTap } from '../../shared/effects';
import { BandChip, ControlGroup, Stack, Toggle } from '../components/Controls';
import { Knob } from '../components/Knob';
import { ResponseGraph } from '../components/ResponseGraph';
import { specValue } from '../display/handles';
import { drawControlNode, nodeHandle, type ControlNode } from '../display/node';
import { useCanvasDrag } from '../display/pointer';
import { css, withAlpha } from '../graph';
import { formatValue, turnOnOff } from '../format';
import { useCanvas } from '../useCanvas';
import {
    drawAxisLabel,
    drawCaption,
    drawGridLine,
    formatSeconds,
    linearScale,
    readingOf,
} from './shared/effectDisplay';
import { BandColor } from './shared/BandColor';
import { bindParams, placeColor, placeTint, type EditorProps } from './types';

/** The timeline spans the longest delay and a little more. */
const TIMELINE_SECONDS = 2.2;
const PAD = 16;
const MAX_REPEATS = 24;
/** Bandwidth on the filter graph's vertical axis: narrow at the top, wide at the bottom. */
const BANDWIDTH_TOP_DB = 12;
const BANDWIDTH_DB_PER_OCTAVE = 3;

function tapName(index: number) {
    return `Tap ${index + 1}`;
}

export function DelayEditor({ effect, setParams }: EditorProps<'delay'>) {
    const p = effect.params;
    const { bind } = bindParams(p, setParams);
    const [selected, setSelected] = useState(0);
    const tapIndex = Math.min(selected, p.taps.length - 1);
    const tap = p.taps[tapIndex];
    const tapColor = placeTint(p.taps, 1, 2);
    const tint = tapColor(tapIndex);

    const updateTap = (index: number, patch: Partial<DelayTap>) =>
        setParams({ taps: p.taps.map((item, i) => (i === index ? { ...item, ...patch } : item)) });

    const scales = (width: number, height: number) => ({
        time: linearScale(0, TIMELINE_SECONDS, width, PAD),
        pan: linearScale(-100, 100, height, PAD + 4),
    });

    // Each tap's node: across for its time, up and down for its position, its ring the feedback.
    const tapNode = (
        index: number,
        width: number,
        height: number,
    ): ControlNode<{ timeMs?: number; pan?: number }> => {
        const { time, pan } = scales(width, height);
        const item = p.taps[index];
        return {
            key: index,
            x: time.toPixel(item.timeMs / 1000),
            y: pan.toPixel(item.pan),
            atX: (x) => ({ timeMs: specValue(SPECS.delayTimeMs, time.fromPixel(x) * 1000) }),
            atY: (y) => ({ pan: specValue(SPECS.pan, pan.fromPixel(y)) }),
            apply: (patch) => updateTap(index, patch),
            ring: {
                spec: SPECS.feedback,
                value: item.feedback,
                onChange: (feedback) => updateTap(index, { feedback }),
            },
            reset: {
                node: () =>
                    updateTap(index, {
                        timeMs: SPECS.delayTimeMs.default,
                        pan: 0,
                        feedback: SPECS.feedback.default,
                    }),
                x: () => updateTap(index, { timeMs: SPECS.delayTimeMs.default }),
                y: () => updateTap(index, { pan: 0 }),
            },
            across: { left: PAD, right: width - PAD },
            down: { top: 0, bottom: height },
        };
    };

    // The selected tap is on top, so it is found first; a disabled tap cannot be grabbed.
    const order = [tapIndex, ...p.taps.map((_, index) => index).filter((i) => i !== tapIndex)];

    const { handlers: pointer, hot } = useCanvasDrag((point) => {
        for (const index of order) {
            if (!p.taps[index].enabled) {
                continue;
            }
            const node = tapNode(index, point.width, point.height);
            // Grabbing another tap selects it.
            const handle = nodeHandle(
                point,
                node,
                index === tapIndex ? {} : { press: () => setSelected(index) },
            );
            if (handle) {
                return handle;
            }
        }
        return undefined;
    });

    const ref = useCanvas(
        ({ ctx, width, height, telemetry }) => {
            const { time, pan } = scales(width, height);
            [0.25, 0.5, 1, 1.5, 2].forEach((seconds) => {
                drawGridLine(ctx, time.toPixel(seconds), height, true, seconds === 1);
                drawAxisLabel(ctx, formatSeconds(seconds), time.toPixel(seconds) + 3, height - 4);
            });
            drawGridLine(ctx, pan.toPixel(0), width, false, true);
            drawAxisLabel(ctx, 'L', 4, pan.toPixel(-100) + 4);
            drawAxisLabel(ctx, 'R', 4, pan.toPixel(100) + 4);
            // The input at time zero.
            ctx.fillStyle = css('--text-dim');
            ctx.beginPath();
            ctx.arc(time.toPixel(0), pan.toPixel(0), 3, 0, Math.PI * 2);
            ctx.fill();
            p.taps.forEach((item, index) => {
                if (!item.enabled) {
                    return;
                }
                const tint = tapColor(index);
                const level = Math.pow(10, item.levelDb / 20);
                const feedback = item.feedback / 100;
                // The repeats, fading by the feedback, bouncing across in ping-pong.
                for (let repeat = 1; repeat <= MAX_REPEATS; repeat++) {
                    const at = (item.timeMs / 1000) * repeat;
                    const strength = level * Math.pow(feedback, repeat - 1);
                    if (at > TIMELINE_SECONDS || strength < 0.02) {
                        break;
                    }
                    const side = item.pingPong && repeat % 2 === 0 ? -item.pan : item.pan;
                    ctx.beginPath();
                    ctx.arc(
                        time.toPixel(at),
                        pan.toPixel(side),
                        2 + 5 * Math.min(1, strength),
                        0,
                        Math.PI * 2,
                    );
                    ctx.fillStyle = withAlpha(tint, 0.15 + 0.5 * Math.min(1, strength));
                    ctx.fill();
                }
                // A halo that follows how loud the tap's repeats are now.
                const reading = readingOf(telemetry, effect.id, index);
                const node = tapNode(index, width, height);
                if (reading !== undefined && reading > -60) {
                    const glow = Math.min(1, (reading + 60) / 60);
                    ctx.beginPath();
                    ctx.arc(node.x, node.y, 16 + 10 * glow, 0, Math.PI * 2);
                    ctx.fillStyle = withAlpha(tint, 0.25 * glow);
                    ctx.fill();
                }
                drawControlNode(ctx, node, tint, hot, {
                    selected: index === tapIndex,
                    alpha: index === tapIndex ? 0.7 : 0.3,
                });
            });
            drawCaption(
                ctx,
                `${tapName(tapIndex)} · ${Math.round(tap.timeMs)} ms · ${formatValue(SPECS.pan, tap.pan)} · fb ${Math.round(tap.feedback)}%`,
                PAD,
                18,
                tint,
            );
        },
        [p, tapIndex, hot],
    );

    return (
        <div className="editor delay-editor">
            <div className="display split">
                <div className="delay-timeline">
                    <canvas
                        data-info="display"
                        ref={ref}
                        className="display-canvas interactive"
                        title="Echo timing, stereo position and repeats"
                        {...pointer}
                    />
                    <div className="display-overlay top-right">
                        <Toggle
                            info="pingPong"
                            active={tap.pingPong}
                            onChange={(pingPong) => updateTap(tapIndex, { pingPong })}
                            color={tint}
                            title={`${turnOnOff('Ping-Pong', tap.pingPong)} for ${tapName(tapIndex)}\nIts repeats bounce between its position and its mirror image`}
                        >
                            Ping-Pong
                        </Toggle>
                    </div>
                </div>
                <div className="effect-side-graph">
                    <ResponseGraph
                        effectId={effect.id}
                        color={tint}
                        range={24}
                        glow="part"
                        deps={[tap, tint]}
                        info="tapFilter"
                        title="Frequency response of the selected echo’s band-pass filter"
                        sections={(sampleRate) => tapFilterCoefficients(tap, sampleRate)}
                        node={{
                            frequency: tap.frequency,
                            db: BANDWIDTH_TOP_DB - tap.bandwidth * BANDWIDTH_DB_PER_OCTAVE,
                            onDrag: (frequency, db) =>
                                updateTap(tapIndex, {
                                    frequency: specValue(SPECS.frequency, frequency),
                                    bandwidth: specValue(
                                        SPECS.bandwidth,
                                        (BANDWIDTH_TOP_DB - db) / BANDWIDTH_DB_PER_OCTAVE,
                                    ),
                                }),
                            guides: { frequency: true, level: true },
                            ring: {
                                spec: SPECS.branchGainDb,
                                value: tap.levelDb,
                                onChange: (levelDb) => updateTap(tapIndex, { levelDb }),
                            },
                            onReset: () =>
                                updateTap(tapIndex, {
                                    frequency: SPECS.frequency.default,
                                    bandwidth: SPECS.bandwidth.default,
                                    levelDb: 0,
                                }),
                        }}
                    />
                </div>
            </div>
            <div className="band-strip">
                {p.taps.map((item, index) => (
                    <BandChip
                        key={index}
                        color={tapColor(index)}
                        selected={index === tapIndex}
                        picker={
                            <BandColor
                                name={tapName(index).toLowerCase()}
                                kind="tap"
                                color={item.color}
                                fallback={placeColor(index, 1, 2)}
                                onChange={(color) => updateTap(index, { color })}
                                label={index + 1}
                            />
                        }
                        off={!item.enabled}
                        number={index + 1}
                        detail={`${formatValue(SPECS.pan, item.pan)}${item.pingPong ? ' ⇄' : ''}`}
                        title={[
                            `${tapName(index)}: an echo after ${Math.round(item.timeMs)} ms`,
                            [
                                `Pan ${formatValue(SPECS.pan, item.pan)}`,
                                item.pingPong && 'Ping-Pong',
                                !item.enabled && 'switched off',
                            ]
                                .filter(Boolean)
                                .join(', '),
                            'Click to edit this echo',
                        ].join('\n')}
                        onClick={() => setSelected(index)}
                    >
                        <span>{Math.round(item.timeMs)} ms</span>
                    </BandChip>
                ))}
            </div>
            <div className="control-row">
                <ControlGroup
                    title={tapName(tapIndex)}
                    aside={
                        <BandColor
                            name={tapName(tapIndex).toLowerCase()}
                            kind="tap"
                            color={tap.color}
                            fallback={placeColor(tapIndex, 1, 2)}
                            onChange={(color) => updateTap(tapIndex, { color })}
                        />
                    }
                >
                    <Stack>
                        <Toggle
                            info="tapOn"
                            active={tap.enabled}
                            onChange={(enabled) => updateTap(tapIndex, { enabled })}
                            color={tint}
                            title="Hear this tap"
                        >
                            On
                        </Toggle>
                    </Stack>
                    <Knob
                        spec={SPECS.delayTimeMs}
                        value={tap.timeMs}
                        onChange={(timeMs) => updateTap(tapIndex, { timeMs })}
                        color={tint}
                        size={58}
                    />
                    <Knob
                        spec={SPECS.feedback}
                        value={tap.feedback}
                        onChange={(feedback) => updateTap(tapIndex, { feedback })}
                        color={tint}
                    />
                    <Knob
                        spec={SPECS.pan}
                        value={tap.pan}
                        onChange={(pan) => updateTap(tapIndex, { pan })}
                        color={tint}
                    />
                    <Knob
                        spec={SPECS.frequency}
                        value={tap.frequency}
                        onChange={(frequency) => updateTap(tapIndex, { frequency })}
                        color={tint}
                    />
                    <Knob
                        spec={SPECS.bandwidth}
                        value={tap.bandwidth}
                        onChange={(bandwidth) => updateTap(tapIndex, { bandwidth })}
                        color={tint}
                    />
                    <Knob
                        spec={SPECS.branchGainDb}
                        value={tap.levelDb}
                        onChange={(levelDb) => updateTap(tapIndex, { levelDb })}
                        color={tint}
                    />
                    <Knob
                        spec={SPECS.tapDrift}
                        value={tap.drift}
                        onChange={(drift) => updateTap(tapIndex, { drift })}
                        color={tint}
                    />
                </ControlGroup>
                <ControlGroup title="Global">
                    <Knob spec={SPECS.delayModulation} {...bind('modulation')} />
                    <Knob spec={SPECS.wetMix} {...bind('mix')} />
                </ControlGroup>
            </div>
        </div>
    );
}
