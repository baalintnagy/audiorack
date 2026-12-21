import { useRef } from 'react';
import { STEREO_BANDS, STEREO_BAND_FIELDS, STEREO_FIELDS } from '../../../dsp/kernels/analyzers';
import { MAX_FREQUENCY, MIN_FREQUENCY, SILENCE_DB, logFrequencies } from '../../../shared/spectrum';
import { css, uiFont } from '../../graph';
import { readingsOf, settle, useTelemetry } from '../../telemetry';
import { useCanvas } from '../../useCanvas';

const BAND_FREQUENCIES = logFrequencies(STEREO_BANDS);
/** The frequencies labeled along the image. */
const BAND_LABELS = [50, 100, 200, 500, 1000, 2000, 5000, 10000];
/** The levels a band's brightness spans, in dB. */
const BAND_FLOOR_DB = -90;
const BAND_CEILING_DB = -20;
/** A band's readings for silence, as the analyzer reports them: level, position, width, correlation. */
const SILENT_BAND = [SILENCE_DB, 0, 0, 0];

/** What the image shows of one band, settled over time. */
interface Band {
    level: number;
    position: number;
    width: number;
    correlation: number;
}

/** Green for in-phase content, through yellow, to red for content that cancels in mono. */
function correlationColor(correlation: number): string {
    return correlation < 0
        ? css('--meter-clip')
        : correlation < 0.3
          ? css('--meter-high')
          : css('--meter-low');
}

/** A frequency as the image labels it, such as 2k. */
function frequencyLabel(frequency: number): string {
    return frequency >= 1000 ? `${frequency / 1000}k` : `${frequency}`;
}

/**
 * The stereo image per frequency band, low at the bottom: each band is a bar centered where it
 * sits between left and right, as wide as its side content, colored by its correlation and
 * brighter the louder it is.
 */
export function FrequencyImage({ id }: { id: string }) {
    const bands = useRef<Band[]>(
        Array.from({ length: STEREO_BANDS }, () => ({
            level: -140,
            position: 0,
            width: 0,
            correlation: 1,
        })),
    );
    useTelemetry((telemetry, frames) => {
        const readings = readingsOf(telemetry, id);
        // After missed frames, every band has moved as far as that time would have taken it.
        const fall = settle(0.25, frames);
        const follow = settle(0.3, frames);
        const complete =
            readings !== undefined &&
            readings.length >= STEREO_FIELDS.bands + STEREO_BANDS * STEREO_BAND_FIELDS.size;
        bands.current.forEach((band, index) => {
            // Without readings, as while bypassed, every band settles as it does in silence.
            const start = STEREO_FIELDS.bands + index * STEREO_BAND_FIELDS.size;
            const field = (offset: number) =>
                complete ? readings[start + offset] : SILENT_BAND[offset];
            const level = field(STEREO_BAND_FIELDS.level);
            // Fast rise, slower fall, like a meter.
            band.level = level > band.level ? level : band.level + (level - band.level) * fall;
            band.position += (field(STEREO_BAND_FIELDS.position) - band.position) * follow;
            band.width += (field(STEREO_BAND_FIELDS.width) - band.width) * follow;
            band.correlation += (field(STEREO_BAND_FIELDS.correlation) - band.correlation) * follow;
        });
    });
    const ref = useCanvas(({ ctx, width, height }) => {
        const left = 34;
        const plotWidth = width - left - 10;
        const center = left + plotWidth / 2;
        const half = plotWidth / 2;
        const top = 8;
        const plotHeight = height - top - 22;
        const logRange = Math.log(MAX_FREQUENCY / MIN_FREQUENCY);
        const toY = (frequency: number) =>
            top + plotHeight - (Math.log(frequency / MIN_FREQUENCY) / logRange) * plotHeight;
        ctx.font = uiFont(10);
        ctx.fillStyle = css('--grid-label');
        ctx.strokeStyle = css('--grid');
        ctx.lineWidth = 1;
        BAND_LABELS.forEach((frequency) => {
            const y = Math.round(toY(frequency)) + 0.5;
            ctx.beginPath();
            ctx.moveTo(left, y);
            ctx.lineTo(left + plotWidth, y);
            ctx.stroke();
            ctx.textAlign = 'right';
            ctx.fillText(frequencyLabel(frequency), left - 6, y + 3);
        });
        [-0.5, 0.5].forEach((fraction) => {
            const x = Math.round(center + fraction * half) + 0.5;
            ctx.beginPath();
            ctx.moveTo(x, top);
            ctx.lineTo(x, top + plotHeight);
            ctx.stroke();
        });
        ctx.strokeStyle = css('--grid-strong');
        ctx.beginPath();
        ctx.moveTo(Math.round(center) + 0.5, top);
        ctx.lineTo(Math.round(center) + 0.5, top + plotHeight);
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.fillText('L', left + 6, height - 6);
        ctx.fillText('C', center, height - 6);
        ctx.fillText('R', left + plotWidth - 6, height - 6);
        ctx.textAlign = 'start';
        const bandHeight = Math.max(2, plotHeight / STEREO_BANDS - 1);
        bands.current.forEach((band, index) => {
            const loudness = (band.level - BAND_FLOOR_DB) / (BAND_CEILING_DB - BAND_FLOOR_DB);
            if (loudness <= 0) {
                return;
            }
            const spread = 0.03 + Math.min(1, band.width) * 0.97;
            const from = Math.max(-1, band.position - spread);
            const to = Math.min(1, band.position + spread);
            ctx.globalAlpha = 0.2 + Math.min(1, loudness) * 0.8;
            ctx.fillStyle = correlationColor(band.correlation);
            ctx.fillRect(
                center + from * half,
                toY(BAND_FREQUENCIES[index]) - bandHeight / 2,
                Math.max(2, (to - from) * half),
                bandHeight,
            );
        });
        ctx.globalAlpha = 1;
    }, []);
    return (
        <canvas
            data-info="bandsDisplay"
            title="Stereo width by frequency"
            ref={ref}
            className="stereo-bands"
        />
    );
}
