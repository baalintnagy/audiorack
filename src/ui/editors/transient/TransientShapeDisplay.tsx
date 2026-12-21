import { useMemo, useRef } from 'react';
import { TRANSIENT_FIELDS } from '../../../dsp/kernels/transient';
import type { TransientParams } from '../../../shared/effects';
import { drawControlNode } from '../../display/node';
import { useCanvasDrag } from '../../display/pointer';
import { css, uiFont, withAlpha } from '../../graph';
import { readingsOf } from '../../telemetry';
import { useCanvas } from '../../useCanvas';
import {
    DB_TICKS,
    GLOW_FADE,
    SUSTAIN_TINT,
    TIME_TICKS,
    dbToY,
    drawHalo,
    formatAmount,
    shapeHandle,
    shapeHit,
    shapeNode,
    timeToX,
    traceCurve,
} from './transientShape';

/**
 * How a hit comes out of the shaper: the dry hit's envelope, dim, and the shaped one over it,
 * with what the shaper adds or takes filled between them. The attack and sustain nodes glow
 * with the gain each applies to the music now.
 */
export function ShapeDisplay({
    params,
    color,
    effectId,
    onChange,
}: {
    params: TransientParams;
    color: string;
    effectId: string;
    onChange: (patch: Partial<TransientParams>) => void;
}) {
    const glow = useRef({ attack: 0, sustain: 0 });
    const { attack, sustain, speedMs, releaseMs, mix, outputDb } = params;
    // The hit changes only with the settings that shape it (focus and clip do not), so it is not
    // simulated again on every meter frame.
    const { times, dry, shaped } = useMemo(
        () => shapeHit(params),
        [attack, sustain, speedMs, releaseMs, mix, outputDb],
    );
    const { handlers: pointer, hot } = useCanvasDrag((point) =>
        shapeHandle(point, params, onChange),
    );
    const ref = useCanvas(
        ({ ctx, width, height, telemetry, live }) => {
            if (live) {
                const readings = readingsOf(telemetry, effectId) ?? [];
                const fade = (previous: number, reading: number) =>
                    Math.abs(reading) > Math.abs(previous * GLOW_FADE)
                        ? reading
                        : previous * GLOW_FADE;
                glow.current = {
                    attack: fade(glow.current.attack, readings[TRANSIENT_FIELDS.attack] ?? 0),
                    sustain: fade(glow.current.sustain, readings[TRANSIENT_FIELDS.sustain] ?? 0),
                };
            }
            ctx.font = uiFont(10);
            ctx.lineWidth = 1;
            ctx.strokeStyle = css('--grid');
            ctx.fillStyle = css('--grid-label');
            DB_TICKS.forEach((db) => {
                const y = Math.round(dbToY(db, height)) + 0.5;
                ctx.beginPath();
                ctx.moveTo(0, y);
                ctx.lineTo(width, y);
                ctx.stroke();
                ctx.fillText(`${db}`, width - 24, y - 3);
            });
            TIME_TICKS.forEach((ms) => {
                const x = Math.round(timeToX(ms, width)) + 0.5;
                ctx.beginPath();
                ctx.moveTo(x, 0);
                ctx.lineTo(x, height);
                ctx.stroke();
                ctx.fillText(ms >= 1000 ? `${ms / 1000} s` : `${ms} ms`, x + 4, height - 6);
            });
            // The dry hit, filled from the bottom.
            ctx.beginPath();
            traceCurve(ctx, times, dry, width, height);
            ctx.lineTo(width, height);
            ctx.lineTo(0, height);
            ctx.closePath();
            ctx.fillStyle = withAlpha(css('--text-dim'), 0.12);
            ctx.fill();
            // What the shaper adds or takes, between the dry and the shaped hit.
            ctx.beginPath();
            traceCurve(ctx, times, shaped, width, height);
            [...times].reverse().forEach((ms, index) => {
                const point = times.length - 1 - index;
                ctx.lineTo(timeToX(ms, width), dbToY(dry[point], height));
            });
            ctx.closePath();
            ctx.fillStyle = withAlpha(color, 0.22);
            ctx.fill();
            ctx.strokeStyle = withAlpha(css('--text-dim'), 0.7);
            ctx.setLineDash([3, 3]);
            ctx.beginPath();
            traceCurve(ctx, times, dry, width, height);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.save();
            ctx.strokeStyle = color;
            ctx.lineWidth = 2.5;
            ctx.shadowColor = color;
            ctx.shadowBlur = 10;
            ctx.beginPath();
            traceCurve(ctx, times, shaped, width, height);
            ctx.stroke();
            ctx.restore();
            const attack = shapeNode('attack', params, width, height, onChange);
            const sustain = shapeNode('sustain', params, width, height, onChange);
            drawHalo(ctx, attack.x, attack.y, glow.current.attack, color);
            drawHalo(ctx, sustain.x, sustain.y, glow.current.sustain, SUSTAIN_TINT);
            drawControlNode(ctx, sustain, SUSTAIN_TINT, hot, { alpha: 0.45 });
            drawControlNode(ctx, attack, color, hot, { alpha: 0.45 });
            ctx.fillStyle = css('--text');
            ctx.fillText(
                `Attack ${formatAmount(params.attack)} · ${params.speedMs.toFixed(1)} ms`,
                6,
                14,
            );
            ctx.fillStyle = SUSTAIN_TINT;
            ctx.fillText(
                `Sustain ${formatAmount(params.sustain)} · ${Math.round(params.releaseMs)} ms`,
                6,
                28,
            );
        },
        [params, times, dry, shaped, color, effectId, hot],
    );
    return (
        <canvas
            data-info="display"
            ref={ref}
            className="display-canvas interactive"
            {...pointer}
            title="How the effect shapes the attack and sustain of a hit"
        />
    );
}
