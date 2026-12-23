import { UTILITY_FIELDS, utilityGains } from '../../dsp/kernels/utility';
import { SPECS } from '../../shared/effects';
import { ControlGroup, Stack, Toggle } from '../components/Controls';
import { Knob } from '../components/Knob';
import { LevelMeter } from '../components/meters/LevelMeter';
import { LoudnessBar } from '../components/meters/LoudnessBar';
import { specValue } from '../display/handles';
import { drawControlNode, nodeHandle, ringWheel, type ControlNode } from '../display/node';
import { useCanvasDrag } from '../display/pointer';
import { formatValue, fromNormalized, toNormalized } from '../format';
import { css, uiFont, withAlpha } from '../graph';
import { useCanvas } from '../useCanvas';
import { bindParams, type EditorProps } from './types';
import { readingsOf, signalOf, SILENT_LEVELS } from '../telemetry';

/** The stage's share of the room it has; the halo of widths above 100% grows into the rest. */
const STAGE_SHARE = 0.7;

/** Where the sound stage sits in a canvas of the given size. */
function stage(w: number, height: number) {
    const room = Math.min(w / 2 - 20, height - 32);
    return { cx: w / 2, cy: height - 16, radius: room * STAGE_SHARE };
}

/** The radius of the image's edge: the stage's own up to 100% width, and the halo's above. */
function edgeRadius(width: number, radius: number) {
    const extra = Math.max(0, width - 100) / (SPECS.width.max - 100);
    return radius * (1 + extra * (1 / STAGE_SHARE - 1));
}

/** The arc covered by the image: its center and edges as canvas angles (-π is left). */
function arc(width: number, pan: number) {
    // 100% width spans the full stage; wider settings add a halo instead.
    const spread = Math.max(0.04, Math.PI * Math.min(1, width / 100));
    const center = -Math.PI / 2 + (pan / 100) * (Math.PI / 2);
    return {
        center,
        from: Math.max(-Math.PI, center - spread / 2),
        to: Math.min(0, center + spread / 2),
    };
}

/** Half the width of the stage at a height: how far a guide across it reaches an arc. */
function reachAt(y: number, cy: number, radius: number) {
    return Math.sqrt(Math.max(0, radius * radius - (cy - y) ** 2));
}

/** The settings the sound stage shows. */
interface StageSettings {
    pan: number;
    gainDb: number;
    width: number;
}

/**
 * The node on the sound stage: across it for the pan, from hard left to hard right, and up from
 * its floor for the width, from mono at the floor to the widest setting at the top of the stage.
 * Its ring sets the gain; its guides run across the stage (up to its outer arc, or the halo around
 * it) for the width and down to the floor for the pan.
 */
function stageNode(
    settings: StageSettings,
    w: number,
    height: number,
    onChange: (patch: Partial<StageSettings>) => void,
): ControlNode<Partial<StageSettings>> {
    const { pan, gainDb, width } = settings;
    const { cx, cy, radius } = stage(w, height);
    const y = cy - toNormalized(SPECS.width, width) * radius;
    const reach = reachAt(y, cy, edgeRadius(width, radius));
    return {
        x: cx + (pan / 100) * radius,
        y,
        atX: (x) => ({ pan: specValue(SPECS.pan, ((x - cx) / radius) * 100) }),
        atY: (to) => ({
            width: specValue(SPECS.width, fromNormalized(SPECS.width, (cy - to) / radius)),
        }),
        apply: onChange,
        ring: {
            spec: SPECS.utilityGainDb,
            value: gainDb,
            onChange: (value) => onChange({ gainDb: value }),
        },
        reset: {
            node: () =>
                onChange({
                    pan: SPECS.pan.default,
                    gainDb: SPECS.utilityGainDb.default,
                    width: SPECS.width.default,
                }),
            x: () => onChange({ pan: SPECS.pan.default }),
            y: () => onChange({ width: SPECS.width.default }),
        },
        across: { left: cx - reach, right: cx + reach },
        down: { bottom: cy },
    };
}

/**
 * Visualizes the stereo image after width and pan as a sound stage. Its node sets three
 * settings: drag it sideways for the pan and up or down for the width; its ring sets the gain.
 */
function StereoField({
    width,
    pan,
    gainDb,
    color,
    mute,
    onChange,
}: {
    width: number;
    pan: number;
    gainDb: number;
    color: string;
    mute: boolean;
    onChange: (patch: { pan?: number; width?: number; gainDb?: number }) => void;
}) {
    const settings = { pan, gainDb, width };
    // The wheel sets the gain anywhere on the stage.
    const { handlers: pointer, hot } = useCanvasDrag((point) => {
        if (mute) {
            return undefined;
        }
        const node = stageNode(settings, point.width, point.height, onChange);
        return nodeHandle(point, node) ?? { cursor: '', wheel: ringWheel(node) };
    });

    const ref = useCanvas(
        ({ ctx, width: w, height }) => {
            const { cx, cy, radius } = stage(w, height);
            ctx.strokeStyle = css('--grid');
            ctx.lineWidth = 1;
            [0.33, 0.66, 1].forEach((scale) => {
                ctx.beginPath();
                ctx.arc(cx, cy, radius * scale, Math.PI, 0);
                ctx.stroke();
            });
            ctx.fillStyle = css('--grid-label');
            ctx.font = uiFont(11);
            // Below the floor, clear of the halo.
            ctx.textAlign = 'center';
            ctx.fillText('L', cx - radius, cy + 13);
            ctx.fillText('R', cx + radius, cy + 13);
            ctx.textAlign = 'start';
            if (mute) {
                ctx.fillStyle = css('--text-dim');
                ctx.textAlign = 'center';
                ctx.font = uiFont(14, 600);
                ctx.fillText('MUTED', cx, cy - radius / 2);
                ctx.textAlign = 'start';
                return;
            }
            const { from, to } = arc(width, pan);
            if (width > 100) {
                const edge = edgeRadius(width, radius);
                // The whole arc, faintly: panned, the halo covers only a part of it.
                ctx.beginPath();
                ctx.arc(cx, cy, edge, Math.PI, 0);
                ctx.stroke();
                ctx.beginPath();
                ctx.arc(cx, cy, edge, from, to);
                ctx.strokeStyle = withAlpha(color, (width - 100) / 150);
                ctx.lineWidth = 6;
                ctx.stroke();
            }
            const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
            gradient.addColorStop(0, withAlpha(color, 0.5));
            gradient.addColorStop(1, withAlpha(color, 0.05));
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.arc(cx, cy, radius, from, to);
            ctx.closePath();
            ctx.fillStyle = gradient;
            ctx.fill();
            ctx.strokeStyle = color;
            ctx.lineWidth = 2;
            ctx.stroke();
            drawControlNode(ctx, stageNode(settings, w, height, onChange), color, hot);
            ctx.fillStyle = css('--grid-label');
            ctx.font = uiFont(10);
            ctx.fillText(
                `${formatValue(SPECS.utilityGainDb, gainDb)} · width ${width.toFixed(0)}%`,
                6,
                14,
            );
        },
        [width, pan, gainDb, color, mute, hot],
    );
    return (
        <canvas
            data-info="display"
            ref={ref}
            className="stereo-canvas"
            title="Stereo position, width and gain"
            {...pointer}
        />
    );
}

export function UtilityEditor({ effect, setParams, color }: EditorProps<'utility'>) {
    const p = effect.params;
    const { bind, bindToggle } = bindParams(p, setParams);
    const gains = utilityGains(p);
    const balance = (value: number) =>
        Math.abs(value) < 1e-6 ? '-∞' : (20 * Math.log10(Math.abs(value))).toFixed(1);
    return (
        <div className="editor utility-editor">
            <div className="display split">
                <StereoField
                    width={p.width}
                    pan={p.pan}
                    gainDb={p.gainDb}
                    color={color}
                    mute={p.mute}
                    onChange={setParams}
                />
                <div className="utility-readout">
                    <div>
                        <span className="readout-label">Left</span>
                        <span className="readout-value">{balance(gains.left)} dB</span>
                    </div>
                    <div>
                        <span className="readout-label">Right</span>
                        <span className="readout-value">{balance(gains.right)} dB</span>
                    </div>
                    <div
                        title="Momentary (bar) and short-term (marker) loudness of the output"
                        data-info="loudnessMeter"
                    >
                        <span className="readout-label">Loudness, LUFS</span>
                        <LoudnessBar
                            color={color}
                            source={(telemetry) => {
                                const data = readingsOf(telemetry, effect.id);
                                return data && data.length > UTILITY_FIELDS.shortTerm
                                    ? {
                                          momentary: data[UTILITY_FIELDS.momentary],
                                          shortTerm: data[UTILITY_FIELDS.shortTerm],
                                      }
                                    : undefined;
                            }}
                        />
                    </div>
                </div>
                <LevelMeter
                    label="OUT"
                    source={(telemetry) => signalOf(telemetry, effect.id)?.output ?? SILENT_LEVELS}
                />
            </div>
            <div className="control-row">
                <ControlGroup title="Stereo & gain">
                    <Knob spec={SPECS.pan} {...bind('pan')} />
                    <Knob spec={SPECS.width} {...bind('width')} />
                    <Knob spec={SPECS.utilityGainDb} {...bind('gainDb')} />
                </ControlGroup>
                <ControlGroup title="Mute & polarity">
                    <Stack>
                        <Toggle
                            info="mute"
                            {...bindToggle('mute')}
                            color="#ff5e7a"
                            className="danger-toggle"
                        >
                            Mute
                        </Toggle>
                        <Toggle
                            info="invertLeft"
                            {...bindToggle('invertLeft')}
                            title="Invert left channel polarity"
                        >
                            Ø L
                        </Toggle>
                        <Toggle
                            info="invertRight"
                            {...bindToggle('invertRight')}
                            title="Invert right channel polarity"
                        >
                            Ø R
                        </Toggle>
                    </Stack>
                </ControlGroup>
            </div>
        </div>
    );
}
