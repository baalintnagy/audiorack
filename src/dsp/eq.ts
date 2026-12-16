import type { EqBand } from '../shared/effects';
import {
    BUTTERWORTH_Q,
    biquadCoefficients,
    cascadeMagnitude,
    cutFilterCoefficients,
    type BiquadCoefficients,
} from './biquad';

export function eqBandCoefficients(band: EqBand, sampleRate: number): BiquadCoefficients[] {
    if (!band.enabled) {
        return [];
    }
    switch (band.type) {
        case 'bell':
            return [biquadCoefficients('peaking', band.frequency, band.q, band.gainDb, sampleRate)];
        case 'lowshelf':
            return [
                biquadCoefficients('lowshelf', band.frequency, band.q, band.gainDb, sampleRate),
            ];
        case 'highshelf':
            return [
                biquadCoefficients('highshelf', band.frequency, band.q, band.gainDb, sampleRate),
            ];
        case 'lowcut':
            return cutFilterCoefficients(
                'highpass',
                band.frequency,
                band.slope,
                band.q / BUTTERWORTH_Q,
                sampleRate,
            );
        case 'highcut':
            return cutFilterCoefficients(
                'lowpass',
                band.frequency,
                band.slope,
                band.q / BUTTERWORTH_Q,
                sampleRate,
            );
        case 'notch':
            return [biquadCoefficients('notch', band.frequency, band.q, 0, sampleRate)];
        case 'bandpass':
            return [biquadCoefficients('bandpass', band.frequency, band.q, 0, sampleRate)];
    }
}

/**
 * The filter for listening to one band on its own: the frequencies it acts on. A bell, notch or
 * band pass passes the band around its frequency at its Q; a low shelf or low cut the lows below
 * its frequency, a high shelf or high cut the highs above it, each at 24 dB per octave.
 */
export function eqListenCoefficients(band: EqBand, sampleRate: number): BiquadCoefficients[] {
    switch (band.type) {
        case 'bell':
        case 'notch':
        case 'bandpass':
            return [biquadCoefficients('bandpass', band.frequency, band.q, 0, sampleRate)];
        case 'lowshelf':
        case 'lowcut':
            return cutFilterCoefficients('lowpass', band.frequency, 24, 1, sampleRate);
        case 'highshelf':
        case 'highcut':
            return cutFilterCoefficients('highpass', band.frequency, 24, 1, sampleRate);
    }
}

/** The response in dB of a cascade of sections at each frequency. */
export function sectionsResponseDb(
    sections: BiquadCoefficients[],
    frequencies: ArrayLike<number>,
    sampleRate: number,
): Float32Array {
    return Float32Array.from({ length: frequencies.length }, (_, index) => {
        const magnitude = cascadeMagnitude(sections, frequencies[index], sampleRate);
        return 20 * Math.log10(Math.max(magnitude, 1e-6));
    });
}

/** Combined EQ response in dB at each frequency. */
export function eqResponseDb(
    bands: EqBand[],
    frequencies: ArrayLike<number>,
    sampleRate: number,
): Float32Array {
    const sections = bands.flatMap((band) => eqBandCoefficients(band, sampleRate));
    return sectionsResponseDb(sections, frequencies, sampleRate);
}
