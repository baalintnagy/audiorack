import { TRANSIENT_FIELDS } from '../../../dsp/kernels/transient';
import { clamp } from '../../../dsp/util';
import { useHistory } from '../../display/history';
import { gainToDbValue } from '../../format';
import { css, uiFont, withAlpha } from '../../graph';
import { readingsOf } from '../../telemetry';
import { useCanvas } from '../../useCanvas';
import { SUSTAIN_TINT } from './transientShape';

const HISTORY_LENGTH = 240;
/**
 * The history's gain lane runs from +12 to -12 dB on a square-root scale, so the gain of a dense
 * mix, often below a decibel, still shows; its level area runs down to -48 dB.
 */
const HISTORY_GAIN_DB = 12;
const HISTORY_FLOOR_DB = -48;
/** Share of the history's height taken by the levels; the gain lane takes the rest. */
const HISTORY_SPLIT = 0.58;

/**
 * The music over the last seconds: input level filled, output level traced, and below them the
 * gain the attack and the sustain applied in each meter frame, up for a boost and down for a cut.
 */
export function TransientHistory({ effectId, color }: { effectId: string; color: string }) {
    const fills = { input: Number.NaN, output: Number.NaN, attack: 0, sustain: 0 };
    const history = useHistory(HISTORY_LENGTH, fills, (telemetry) => {
        const readings = readingsOf(telemetry, effectId) ?? [];
        return {
            input: gainToDbValue(readings[TRANSIENT_FIELDS.input] ?? 0),
            output: gainToDbValue(readings[TRANSIENT_FIELDS.output] ?? 0),
            attack: readings[TRANSIENT_FIELDS.attack] ?? 0,
            sustain: readings[TRANSIENT_FIELDS.sustain] ?? 0,
        };
    });
    const ref = useCanvas(
        ({ ctx, width, height }) => {
            const h = history.rings;
            const levelHeight = height * HISTORY_SPLIT;
            const laneTop = levelHeight + 6;
            const laneMiddle = (laneTop + height) / 2;
            const laneHalf = (height - laneTop) / 2 - 2;
            const levelY = (db: number) =>
                (clamp(db, HISTORY_FLOOR_DB, 0) / HISTORY_FLOOR_DB) * levelHeight;
            const gainY = (db: number) =>
                laneMiddle -
                Math.sign(db) * Math.sqrt(Math.min(1, Math.abs(db) / HISTORY_GAIN_DB)) * laneHalf;
            const step = width / HISTORY_LENGTH;
            const at = (index: number) => history.at(index);
            ctx.font = uiFont(10);
            ctx.strokeStyle = css('--grid');
            ctx.fillStyle = css('--grid-label');
            const levelTicks = [-12, -24, -36];
            levelTicks.forEach((db) => {
                const y = Math.round(levelY(db)) + 0.5;
                ctx.beginPath();
                ctx.moveTo(0, y);
                ctx.lineTo(width, y);
                ctx.stroke();
            });
            ctx.beginPath();
            ctx.moveTo(0, Math.round(laneMiddle) + 0.5);
            ctx.lineTo(width, Math.round(laneMiddle) + 0.5);
            ctx.stroke();
            // Input level, filled; missed frames leave a gap.
            ctx.fillStyle = withAlpha(css('--text-dim'), 0.28);
            for (let index = 0; index < HISTORY_LENGTH; index++) {
                const db = h.input[at(index)];
                if (db > HISTORY_FLOOR_DB) {
                    const y = levelY(db);
                    ctx.fillRect(index * step, y, step + 0.5, levelHeight - y);
                }
            }
            // Output level, traced.
            ctx.strokeStyle = color;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            let drawing = false;
            for (let index = 0; index < HISTORY_LENGTH; index++) {
                const db = h.output[at(index)];
                if (!(db > HISTORY_FLOOR_DB)) {
                    drawing = false;
                    continue;
                }
                const x = index * step + step / 2;
                if (drawing) {
                    ctx.lineTo(x, levelY(db));
                } else {
                    ctx.moveTo(x, levelY(db));
                    drawing = true;
                }
            }
            ctx.stroke();
            // Gains: the attack's bars, with the sustain's narrower ones over them.
            const bars = (values: Float32Array, tint: string, inset: number) => {
                ctx.fillStyle = tint;
                for (let index = 0; index < HISTORY_LENGTH; index++) {
                    const db = values[at(index)];
                    if (Number.isNaN(db) || Math.abs(db) < 0.05) {
                        continue;
                    }
                    const y = gainY(db);
                    ctx.fillRect(
                        index * step + inset,
                        Math.min(y, laneMiddle),
                        Math.max(1, step - inset * 2),
                        Math.abs(y - laneMiddle),
                    );
                }
            };
            bars(h.attack, withAlpha(color, 0.85), 0);
            bars(h.sustain, withAlpha(SUSTAIN_TINT, 0.85), step * 0.3);
            ctx.fillStyle = css('--grid-label');
            levelTicks.forEach((db) => ctx.fillText(`${db}`, 4, levelY(db) - 2));
            ctx.fillText(`+${HISTORY_GAIN_DB} dB`, 4, laneTop + 10);
            ctx.fillText(`-${HISTORY_GAIN_DB} dB`, 4, height - 4);
            ctx.fillStyle = color;
            ctx.fillText('attack', width - 84, laneTop + 10);
            ctx.fillStyle = SUSTAIN_TINT;
            ctx.fillText('sustain', width - 44, laneTop + 10);
        },
        [color],
    );
    return (
        <canvas
            data-info="history"
            ref={ref}
            className="history-canvas"
            title="Input level filled, output traced; below, the gain of the attack and the sustain"
        />
    );
}
