import { useRef } from 'react';
import type { Telemetry } from '../../../shared/messages';
import { css } from '../../graph';
import { gainToDbValue } from '../../format';
import { useCanvas } from '../../useCanvas';
import { clamp } from '../../../dsp/util';

/** The level range of the meters, in dBFS. */
const METER_MIN = -60;
const METER_MAX = 6;
/** How many frames a peak hold stays before it falls. */
const HOLD_FRAMES = 45;

/** The height of `db` on a meter `height` pixels tall, from the bottom. */
function meterY(db: number, height: number) {
    const clamped = clamp(db, METER_MIN, METER_MAX);
    return height - ((clamped - METER_MIN) / (METER_MAX - METER_MIN)) * height;
}

/** A held peak and the frames it has been held. */
interface Hold {
    value: number;
    age: number;
}

/** Stereo peak/RMS meter with peak hold. */
export function LevelMeter({
    label,
    info = 'levelMeter',
    source,
}: {
    label: string;
    /** The story its hint tells. */
    info?: string;
    source: (telemetry: Telemetry) => { peak: [number, number]; rms: [number, number] };
}) {
    const holds = useRef<Hold[]>([
        { value: -120, age: 0 },
        { value: -120, age: 0 },
    ]);
    const smoothed = useRef<[number, number]>([-120, -120]);
    const readout = useRef<HTMLSpanElement>(null);
    const ref = useCanvas(({ ctx, width, height, telemetry, live, ticks }) => {
        const barWidth = (width - 3) / 2;
        const levels = telemetry ? source(telemetry) : { peak: [0, 0], rms: [0, 0] };
        const gradient = ctx.createLinearGradient(0, height, 0, 0);
        gradient.addColorStop(0, css('--meter-low'));
        gradient.addColorStop(0.72, css('--meter-mid'));
        gradient.addColorStop(0.88, css('--meter-high'));
        gradient.addColorStop(0.91, css('--meter-clip'));
        gradient.addColorStop(1, css('--meter-clip'));
        ctx.fillStyle = css('--meter-bg');
        ctx.fillRect(0, 0, width, height);
        // Without readings, as when processing stops, the meter empties at once.
        if (!telemetry) {
            smoothed.current = [-120, -120];
            holds.current.forEach((hold) => {
                hold.value = -120;
                hold.age = 0;
            });
        }
        [0, 1].forEach((channel) => {
            const x = channel * (barWidth + 3);
            const peakDb = gainToDbValue(levels.peak[channel]);
            const rmsDb = gainToDbValue(levels.rms[channel]);
            // Fast attack, slower visual decay.
            const previous = smoothed.current[channel];
            const shown = live ? Math.max(peakDb, previous - 1.2 * ticks) : previous;
            smoothed.current[channel] = shown;
            const hold = holds.current[channel];
            if (live) {
                hold.age += ticks;
                if (peakDb >= hold.value || hold.age > HOLD_FRAMES) {
                    hold.value = peakDb;
                    hold.age = 0;
                }
            }
            ctx.globalAlpha = 0.45;
            ctx.fillStyle = gradient;
            const peakY = meterY(shown, height);
            ctx.fillRect(x, peakY, barWidth, height - peakY);
            ctx.globalAlpha = 1;
            const rmsY = meterY(rmsDb, height);
            ctx.fillRect(x, rmsY, barWidth, height - rmsY);
            if (hold.value > METER_MIN) {
                ctx.fillStyle = hold.value > 0 ? css('--meter-clip') : css('--text');
                ctx.fillRect(x, meterY(hold.value, height) - 1, barWidth, 2);
            }
        });
        ctx.fillStyle = css('--meter-tick');
        [0, -6, -12, -18, -24, -36, -48].forEach((db) => {
            ctx.fillRect(0, Math.round(meterY(db, height)), width, 1);
        });
        if (readout.current) {
            const max = Math.max(holds.current[0].value, holds.current[1].value);
            readout.current.textContent = max <= -99 ? '-∞' : max.toFixed(1);
            readout.current.classList.toggle('clip', max > 0);
        }
    }, []);
    return (
        <div className="level-meter" title="Peak and RMS level, left and right" data-info={info}>
            <span className="meter-label">{label}</span>
            <canvas ref={ref} className="meter-canvas" />
            <span className="meter-readout" ref={readout}>
                -∞
            </span>
        </div>
    );
}
