import { useRef } from 'react';
import { STEREO_BANDS, STEREO_BAND_FIELDS, STEREO_FIELDS } from '../../../dsp/kernels/analyzers';
import { clamp } from '../../../dsp/util';
import { MAX_FREQUENCY, MIN_FREQUENCY, SILENCE_DB } from '../../../shared/spectrum';
import { css, uiFont, withAlpha } from '../../graph';
import { readingsOf, settle, useTelemetry } from '../../telemetry';
import { useCanvas } from '../../useCanvas';

/** The frequencies labeled along the image. */
const BAND_LABELS = [50, 100, 200, 500, 1000, 2000, 5000, 10000];
/** Bands below this level are left out. */
const HIDDEN_BELOW_DB = -100;
/** The levels between which a band goes from faint to its full brightness, in dB. */
const FAINT_DB = -80;
const BRIGHT_DB = -10;

/** What the image shows of one band. */
interface Band {
    level: number;
    position: number;
    correlation: number;
}

/** A frequency as the image labels it, such as 2k. */
function frequencyLabel(frequency: number): string {
    return frequency >= 1000 ? `${frequency / 1000}k` : `${frequency}`;
}

/**
 * The stereo image per frequency band, low at the bottom: each band is a bar around a dot that
 * marks where it sits between left and right. The bar is wider the less the channels have in
 * common, brighter the louder the band, and red where they cancel in mono.
 */
export function FrequencyImage({ id, color }: { id: string; color: string }) {
    const bands = useRef<Band[]>(
        Array.from({ length: STEREO_BANDS }, () => ({
            level: SILENCE_DB,
            position: 0,
            correlation: 1,
        })),
    );
    useTelemetry((telemetry, frames) => {
        const readings = readingsOf(telemetry, id);
        // After missed frames, every band has faded as far as that time would have taken it.
        const fall = settle(0.25, frames);
        const complete =
            readings !== undefined &&
            readings.length >= STEREO_FIELDS.bands + STEREO_BANDS * STEREO_BAND_FIELDS.size;
        bands.current.forEach((band, index) => {
            const start = STEREO_FIELDS.bands + index * STEREO_BAND_FIELDS.size;
            // Without readings, as while bypassed, every band fades as it does in silence.
            const level = complete ? readings[start + STEREO_BAND_FIELDS.level] : SILENCE_DB;
            // Fast rise, slower fall, like a meter.
            band.level = level > band.level ? level : band.level + (level - band.level) * fall;
            // A silent band has no image, so it fades where it was. The analyzer has averaged
            // the others already; smoothing them again would only make them lag.
            if (complete && level > SILENCE_DB) {
                band.position = readings[start + STEREO_BAND_FIELDS.position];
                band.correlation = readings[start + STEREO_BAND_FIELDS.correlation];
            }
        });
    });
    const ref = useCanvas(
        ({ ctx, width, height }) => {
            const left = 34;
            const right = width - 10;
            const top = 8;
            const bottom = height - 22;
            const center = (left + right) / 2;
            const half = (right - left) / 2;
            const row = (bottom - top) / STEREO_BANDS;
            const logRange = Math.log(MAX_FREQUENCY / MIN_FREQUENCY);

            const verticalLine = (fraction: number, stroke: string) => {
                const x = Math.round(center + fraction * half) + 0.5;
                ctx.strokeStyle = stroke;
                ctx.beginPath();
                ctx.moveTo(x, top);
                ctx.lineTo(x, bottom);
                ctx.stroke();
            };
            ctx.lineWidth = 1;
            verticalLine(-0.5, css('--grid'));
            verticalLine(0.5, css('--grid'));
            verticalLine(0, css('--grid-strong'));

            ctx.font = uiFont(10);
            ctx.fillStyle = css('--grid-label');
            ctx.textAlign = 'right';
            BAND_LABELS.forEach((frequency) => {
                const share = Math.log(frequency / MIN_FREQUENCY) / logRange;
                ctx.fillText(
                    frequencyLabel(frequency),
                    left - 6,
                    bottom - share * (bottom - top) + 3,
                );
            });
            ctx.textAlign = 'center';
            ctx.fillText('L', left + 4, height - 6);
            ctx.fillText('C', center, height - 6);
            ctx.fillText('R', right - 4, height - 6);
            ctx.textAlign = 'start';

            const opposite = css('--meter-clip');
            const dot = Math.min(2, row * 0.36);
            bands.current.forEach((band, index) => {
                if (band.level < HIDDEN_BELOW_DB) {
                    return;
                }
                const presence = clamp((band.level - FAINT_DB) / (BRIGHT_DB - FAINT_DB), 0.1, 1);
                const y = bottom - (index + 0.5) * row;
                const x = center + band.position * half;
                const spread = (clamp(1 - band.correlation, 0.02, 2) / 2) * half;
                const from = Math.max(left, x - spread);
                const to = Math.min(right, x + spread);
                ctx.fillStyle = withAlpha(
                    band.correlation < 0 ? opposite : color,
                    0.85 * (0.3 + 0.7 * presence),
                );
                ctx.beginPath();
                ctx.roundRect(from, y - row * 0.36, to - from, row * 0.72, 2);
                ctx.fill();
                ctx.fillStyle = withAlpha('#ffffff', presence);
                ctx.beginPath();
                ctx.arc(x, y, dot, 0, Math.PI * 2);
                ctx.fill();
            });

            ctx.strokeStyle = css('--grid-strong');
            ctx.beginPath();
            ctx.roundRect(left + 0.5, top + 0.5, right - left - 1, bottom - top - 1, 4);
            ctx.stroke();
        },
        [color],
    );
    return (
        <canvas
            data-info="bandsDisplay"
            title="Stereo width by frequency"
            ref={ref}
            className="stereo-bands"
        />
    );
}
