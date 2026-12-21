import { useState } from 'react';
import type { NumberSpec } from '../../../shared/effects';
import type { Telemetry } from '../../../shared/messages';
import { drawHandleLine } from '../../display/draw';
import { useHistory } from '../../display/history';
import { LINE_GRAB, settingHandle } from '../../display/handles';
import { useCanvasDrag } from '../../display/pointer';
import { css, uiFont } from '../../graph';
import { gainToDbValue } from '../../format';
import { useCanvas } from '../../useCanvas';
import { EFFECT_DISPLAY } from '../../hints/info';
import { clamp } from '../../../dsp/util';

/** How many meter frames the history shows. */
const HISTORY_LENGTH = 240;

/**
 * Scrolling history of the rack output level and an effect's gain reduction, similar to
 * the level displays of hardware dynamics processors.
 */
export function DynamicsHistory({
    reduction,
    color,
    thresholdDb,
    range = 48,
    level,
    threshold,
}: {
    reduction: (telemetry: Telemetry) => number;
    color: string;
    thresholdDb?: number;
    range?: number;
    /** The effect's own level, linear, such as its output peak; never the rack's. */
    level: (telemetry: Telemetry) => number;
    /** Makes the threshold line draggable. */
    threshold?: { spec: NumberSpec; onChange: (value: number) => void; label?: string };
}) {
    // Record every reading, even when several arrive between animation frames.
    const history = useHistory(HISTORY_LENGTH, { levels: -120, reductions: 0 }, (telemetry) => ({
        levels: gainToDbValue(level(telemetry)),
        reductions: reduction(telemetry),
    }));
    // The scale may follow the threshold; it holds still while the line is dragged.
    const [heldRange, setHeldRange] = useState<number>();
    const scale = heldRange ?? range;
    const { handlers: pointer, hot } = useCanvasDrag((point) => {
        if (!threshold || thresholdDb === undefined) {
            return undefined;
        }
        const lineY = (-clamp(thresholdDb, -scale, 0) / scale) * point.height;
        if (Math.abs(point.y - lineY) > LINE_GRAB) {
            return undefined;
        }
        return settingHandle({
            id: 'line',
            cursor: 'ns-resize',
            spec: threshold.spec,
            value: thresholdDb,
            toValue: ({ y }) => -(y / point.height) * scale,
            onChange: threshold.onChange,
            press: () => setHeldRange(scale),
            release: () => setHeldRange(undefined),
        });
    });

    const ref = useCanvas(
        ({ ctx, width, height }) => {
            const { levels, reductions } = history.rings;
            const at = (index: number) => history.at(index);
            const range = scale;
            const toY = (db: number) => (-clamp(db, -range, 0) / range) * height;
            ctx.strokeStyle = css('--grid');
            ctx.fillStyle = css('--grid-label');
            ctx.font = uiFont(10);
            for (let db = -6; db > -range; db -= 6) {
                const y = Math.round(toY(db)) + 0.5;
                ctx.beginPath();
                ctx.moveTo(0, y);
                ctx.lineTo(width, y);
                ctx.stroke();
                ctx.fillText(`${db}`, 4, y - 2);
            }
            const step = width / (HISTORY_LENGTH - 1);
            // A missed frame draws as no level and no reduction, and breaks the reduction line.
            const level = (index: number) => {
                const value = levels[at(index)];
                return Number.isNaN(value) ? -range : value;
            };
            const reduction = (index: number) => {
                const value = reductions[at(index)];
                return Number.isNaN(value) ? 0 : value;
            };
            ctx.beginPath();
            ctx.moveTo(0, height);
            for (let index = 0; index < HISTORY_LENGTH; index++) {
                ctx.lineTo(index * step, toY(level(index)));
            }
            ctx.lineTo(width, height);
            ctx.closePath();
            const levelGradient = ctx.createLinearGradient(0, 0, 0, height);
            levelGradient.addColorStop(0, css('--history-level-top'));
            levelGradient.addColorStop(1, css('--history-level-bottom'));
            ctx.fillStyle = levelGradient;
            ctx.fill();
            ctx.beginPath();
            ctx.moveTo(0, 0);
            for (let index = 0; index < HISTORY_LENGTH; index++) {
                ctx.lineTo(index * step, toY(-reduction(index)));
            }
            ctx.lineTo(width, 0);
            ctx.closePath();
            ctx.fillStyle = `${color}33`;
            ctx.fill();
            ctx.beginPath();
            let drawing = false;
            for (let index = 0; index < HISTORY_LENGTH; index++) {
                const value = reductions[at(index)];
                if (Number.isNaN(value)) {
                    drawing = false;
                    continue;
                }
                const y = toY(-value);
                if (drawing) {
                    ctx.lineTo(index * step, y);
                } else {
                    ctx.moveTo(index * step, y);
                    drawing = true;
                }
            }
            ctx.strokeStyle = color;
            ctx.lineWidth = 2;
            ctx.shadowColor = color;
            ctx.shadowBlur = 6;
            ctx.stroke();
            ctx.shadowBlur = 0;
            if (thresholdDb !== undefined) {
                const y = Math.round(toY(thresholdDb)) + 0.5;
                drawHandleLine(
                    ctx,
                    [
                        [0, y],
                        [width, y],
                    ],
                    { color, base: css('--threshold'), hot: hot === 'line' },
                );
                if (threshold) {
                    ctx.fillStyle = hot === 'line' ? color : css('--grid-label');
                    ctx.textAlign = 'right';
                    ctx.fillText(
                        `${threshold.label ?? threshold.spec.label} ${thresholdDb.toFixed(1)}`,
                        width - 6,
                        y > 16 ? y - 4 : y + 12,
                    );
                    ctx.textAlign = 'start';
                }
            }
        },
        [color, thresholdDb, scale, threshold !== undefined, hot],
    );
    return (
        <canvas
            ref={ref}
            className="history-canvas"
            data-info={EFFECT_DISPLAY}
            title={
                threshold
                    ? `Drag the dashed line to set the ${threshold.spec.label.toLowerCase()}`
                    : 'Level and gain reduction over time'
            }
            {...(threshold ? pointer : {})}
        />
    );
}
