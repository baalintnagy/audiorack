import {
    ANALYZER_CHANNELS,
    FFT_SIZES,
    OVERSAMPLING_FACTORS,
    SLOPES,
    type AnalyzerChannel,
} from '../../../shared/effects';

/** The choices of a switch that several editors share, each with its own hint. */
interface Option<T> {
    value: T;
    label: string;
    title: string;
}

const CHANNEL_CHOICES: Record<AnalyzerChannel, { label: string; title: string }> = {
    mono: { label: 'Mono', title: 'Mono: both channels summed' },
    left: { label: 'L', title: 'Left channel alone' },
    right: { label: 'R', title: 'Right channel alone' },
    mid: { label: 'Mid', title: 'Mid: what both channels share, the center of the image' },
    side: { label: 'Side', title: 'Side: what differs between the channels, the width' },
};

/** The signals an analyzer can look at. */
export const CHANNEL_OPTIONS: Option<AnalyzerChannel>[] = ANALYZER_CHANNELS.map((value) => ({
    value,
    ...CHANNEL_CHOICES[value],
}));

const FFT_SIZE_TITLES: Record<(typeof FFT_SIZES)[number], string> = {
    2048: '2048 samples: quickest to react, coarse in the bass',
    4096: '4096 samples: balanced detail and speed',
    8192: '8192 samples: finest detail in the bass, slowest to react',
};

/** The FFT sizes an analyzer can use. */
export const FFT_SIZE_OPTIONS: Option<(typeof FFT_SIZES)[number]>[] = FFT_SIZES.map((value) => ({
    value,
    label: `${value / 1024}k`,
    title: FFT_SIZE_TITLES[value],
}));

const SLOPE_FEEL: Record<(typeof SLOPES)[number], string> = {
    12: 'gentle',
    24: 'firm',
    36: 'steep',
    48: 'steepest',
};

/** How steeply a cut filter rolls off. */
export const SLOPE_OPTIONS: Option<(typeof SLOPES)[number]>[] = SLOPES.map((value) => ({
    value,
    label: `${value}`,
    title: `${value} dB per octave: ${SLOPE_FEEL[value]}`,
}));

/** The waveforms of a sweeping LFO. */
export const LFO_SHAPE_OPTIONS: Option<'sine' | 'triangle'>[] = [
    { value: 'sine', label: 'Sine', title: 'Sine: a smooth, rounded sweep' },
    { value: 'triangle', label: 'Tri', title: 'Triangle: an even sweep that turns sharply' },
];

/**
 * The oversampling factors of a distorting effect. `note`, if given, is every option's hint
 * instead, for a mode the factor does not apply to.
 */
export function oversamplingOptions(
    note?: string,
): Option<(typeof OVERSAMPLING_FACTORS)[number]>[] {
    return OVERSAMPLING_FACTORS.map((value) => ({
        value,
        label: `${value}×`,
        title:
            note ??
            (value === 1
                ? 'Off: lightest on the CPU, most aliasing'
                : `${value}× the sample rate against aliasing`),
    }));
}
