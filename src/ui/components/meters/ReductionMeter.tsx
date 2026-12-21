import { useRef } from 'react';
import type { Telemetry } from '../../../shared/messages';
import { css } from '../../graph';
import { useCanvas } from '../../useCanvas';

/** Vertical gain reduction bar growing downwards. */
export function ReductionMeter({
    value,
    label = 'GR',
    range = 24,
    color,
}: {
    value: (telemetry: Telemetry) => number;
    label?: string;
    range?: number;
    color?: string;
}) {
    const readout = useRef<HTMLSpanElement>(null);
    const shown = useRef(0);
    const ref = useCanvas(
        ({ ctx, width, height, telemetry, live, ticks }) => {
            const reduction = telemetry ? value(telemetry) : 0;
            if (!telemetry) {
                shown.current = 0;
            } else if (live) {
                const keep = Math.pow(0.85, ticks);
                shown.current = Math.max(reduction, shown.current * keep + reduction * (1 - keep));
            }
            ctx.fillStyle = css('--meter-bg');
            ctx.fillRect(0, 0, width, height);
            const barHeight = (Math.min(range, shown.current) / range) * height;
            ctx.fillStyle = color ?? css('--reduction');
            ctx.fillRect(0, 0, width, barHeight);
            ctx.fillStyle = css('--meter-tick');
            for (let db = 3; db < range; db += 3) {
                ctx.fillRect(0, Math.round((db / range) * height), width, 1);
            }
            if (readout.current) {
                readout.current.textContent =
                    shown.current < 0.05 ? '0.0' : `-${shown.current.toFixed(1)}`;
            }
        },
        [range, color],
    );
    return (
        <div className="reduction-meter" title="Gain reduction" data-info="reductionMeter">
            <span className="meter-label">{label}</span>
            <canvas ref={ref} className="meter-canvas" />
            <span className="meter-readout" ref={readout}>
                0.0
            </span>
        </div>
    );
}
