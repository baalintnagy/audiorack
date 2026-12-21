/** The closest, in octaves, a new band comes to an existing one if there is room. */
import { clamp } from '../../../dsp/util';
export const MIN_BAND_GAP_OCTAVES = 0.5;
/** How far apart, in octaves, the places tried for a new band are. */
const STEP_OCTAVES = 1 / 3;
const LOWEST = 25;
const HIGHEST = 18000;

/**
 * Where to put a new band: as near `touched`, the frequency last worked on, as it can be without
 * coming within half an octave of a band already there. It tries the frequency itself, then
 * steps of a third of an octave above and below in turn; with no room anywhere it takes the
 * place farthest from every band.
 */
export function placeNewBand(touched: number, frequencies: number[]): number {
    const start = Math.log2(clamp(touched, LOWEST, HIGHEST));
    const gap = (octave: number) =>
        frequencies.reduce(
            (closest, frequency) => Math.min(closest, Math.abs(Math.log2(frequency) - octave)),
            Infinity,
        );
    const steps = Math.ceil((Math.log2(HIGHEST) - Math.log2(LOWEST)) / STEP_OCTAVES);
    const candidates = Array.from({ length: steps * 2 + 1 }, (_, index) => {
        const distance = Math.ceil(index / 2) * STEP_OCTAVES;
        return start + (index % 2 === 1 ? distance : -distance);
    }).filter((octave) => octave >= Math.log2(LOWEST) && octave <= Math.log2(HIGHEST));
    const free = candidates.find((octave) => gap(octave) >= MIN_BAND_GAP_OCTAVES);
    const best =
        free ?? candidates.reduce((wide, octave) => (gap(octave) > gap(wide) ? octave : wide));
    return roundFrequency(2 ** best);
}

/** A frequency to three significant figures, as a person would set it. */
function roundFrequency(frequency: number): number {
    const unit = 10 ** Math.max(0, Math.floor(Math.log10(frequency)) - 2);
    return Math.round(frequency / unit) * unit;
}
