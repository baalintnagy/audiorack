/** How effects and groups are named, described and colored, and which effect types exist. */

import type { EffectType } from './params';
import { type ChainItem, isBandSplit, isParallelGroup } from './rack';

export interface EffectInfo {
    label: string;
    short: string;
    description: string;
    color: string;
    /**
     * The add menu's groups, in studio terms: processors shape the signal's tone, level and
     * dynamics or clean it up; effects add space, movement or character; analyzers pass the
     * audio through unchanged and only visualize it.
     */
    category: 'processor' | 'effect' | 'analyzer';
}

export const EFFECT_INFO: Record<EffectType, EffectInfo> = {
    eq: {
        label: 'Equalizer',
        short: 'EQ',
        description: 'Parametric EQ with up to 12 bands',
        color: '#4fb3ff',
        category: 'processor',
    },
    compressor: {
        label: 'Compressor',
        short: 'COMP',
        description: 'Soft-knee feed-forward compressor',
        color: '#ffb347',
        category: 'processor',
    },
    limiter: {
        label: 'Limiter',
        short: 'LIM',
        description: 'Lookahead brickwall limiter',
        color: '#ff5e7a',
        category: 'processor',
    },
    leveler: {
        label: 'Leveler',
        short: 'LVL',
        description: 'Rides the gain towards a loudness target, like a hand on the fader',
        color: '#c8f560',
        category: 'processor',
    },
    multiband: {
        label: 'Multiband',
        short: 'MB',
        description: 'Up to four-band compressor with Linkwitz-Riley crossovers',
        color: '#b78bff',
        category: 'processor',
    },
    saturator: {
        label: 'Saturator',
        short: 'SAT',
        description: 'Up to four-band saturation with six curves, dynamics and oversampling',
        color: '#ff7a59',
        category: 'processor',
    },
    gate: {
        label: 'Gate',
        short: 'GATE',
        description: 'Noise gate with hold, hysteresis and detector filter',
        color: '#62f08a',
        category: 'processor',
    },
    transient: {
        label: 'Transient Shaper',
        short: 'TRANS',
        description: 'Punches up or softens the attack and the sustain of every hit',
        color: '#ff5fa2',
        category: 'processor',
    },
    deesser: {
        label: 'De-esser',
        short: 'DS',
        description: 'Sibilance tamer with split-band mode',
        color: '#ffd84f',
        category: 'processor',
    },
    denoiser: {
        label: 'Denoiser',
        short: 'DN',
        description: 'Spectral noise reduction that follows the noise floor',
        color: '#7fd1b9',
        category: 'processor',
    },
    utility: {
        label: 'Utility',
        short: 'UTIL',
        description: 'Gain, pan, stereo width, polarity and a loudness meter',
        color: '#9fe870',
        category: 'processor',
    },
    bassboost: {
        label: 'Bass Booster',
        short: 'BASS',
        description: 'Low shelf boost with harmonic enhancer',
        color: '#ff8a3d',
        category: 'processor',
    },
    spectrum: {
        label: 'Spectrum',
        short: 'SPEC',
        description: 'FFT spectrum analyzer with peak hold',
        color: '#6f8cff',
        category: 'analyzer',
    },
    spectrogram: {
        label: 'Spectrogram',
        short: 'SGRAM',
        description: 'Scrolling time-frequency display',
        color: '#ff6fd8',
        category: 'analyzer',
    },
    stereo: {
        label: 'Stereo Image',
        short: 'IMAGE',
        description: 'Goniometer, correlation and balance meters, and the image by frequency',
        color: '#8fe3ff',
        category: 'analyzer',
    },
    loudness: {
        label: 'Loudness',
        short: 'LUFS',
        description: 'EBU R128 loudness: momentary, short-term, integrated, range, true peak',
        color: '#ffcf6f',
        category: 'analyzer',
    },
    reverb: {
        label: 'Reverb',
        short: 'VERB',
        description: 'Algorithmic room with early echoes, decay by frequency and freeze',
        color: '#7aa2ff',
        category: 'effect',
    },
    delay: {
        label: 'Filter Delay',
        short: 'DLY',
        description: 'Three panned echoes, each with its own band-pass filter and feedback',
        color: '#5ad1ff',
        category: 'effect',
    },
    chorus: {
        label: 'Chorus',
        short: 'CHO',
        description: 'Up to four modulated voices spread across the stereo field',
        color: '#c38bff',
        category: 'effect',
    },
    phaser: {
        label: 'Phaser / Flanger',
        short: 'PHAS',
        description: 'Sweeping all-pass notches or a comb filter, with feedback and stereo LFO',
        color: '#f08bff',
        category: 'effect',
    },
    stereoizer: {
        label: 'Stereoizer',
        short: 'WIDE',
        description: 'Makes stereo from mono sound, without changing the mono sum',
        color: '#8fa8ff',
        category: 'effect',
    },
    filter: {
        label: 'Filter',
        short: 'FLT',
        description: 'Resonant multimode filter with LFO',
        color: '#3fe0c5',
        category: 'effect',
    },
    pitch: {
        label: 'Pitch Shifter',
        short: 'PITCH',
        description: 'Transposes by semitones or shifts every frequency by a fixed amount',
        color: '#6ff0c0',
        category: 'effect',
    },
    distortion: {
        label: 'Distortion',
        short: 'DIST',
        description: 'Overdrive, distortion, fuzz and bit crushing with tone shaping',
        color: '#ff6a4f',
        category: 'effect',
    },
    vinyl: {
        label: 'Vinyl & Tape',
        short: 'LOFI',
        description: 'Wow, flutter, warp, saturation, hiss, crackle and worn bandwidth',
        color: '#e8b46b',
        category: 'effect',
    },
};

/** Whether `value` names an effect type of this version. */
export function isEffectType(value: string): value is EffectType {
    return Object.hasOwn(EFFECT_INFO, value);
}

export const EFFECT_TYPES: readonly EffectType[] = Object.keys(EFFECT_INFO).filter(isEffectType);

/** Effects whose displays draw their readings over time, which can run on without gaps. */
export const HISTORY_EFFECTS: ReadonlySet<EffectType> = new Set<EffectType>([
    'compressor',
    'limiter',
    'leveler',
    'gate',
    'transient',
    'deesser',
    'loudness',
    'spectrogram',
]);

/** Display metadata for a parallel group, shaped like the effects' own. */
export const PARALLEL_INFO = {
    label: 'Parallel',
    short: 'PAR',
    description: 'Runs branches side by side on the same input and sums them',
    color: '#c7d0dc',
};

/** Display metadata for a band split: a parallel group whose branches get one band each. */
export const BAND_SPLIT_INFO = {
    label: 'Band Split',
    short: 'SPLIT',
    description: 'Splits the signal into frequency bands, each with its own effects, and sums them',
    color: '#8fd8ff',
};

export function itemInfo(item: ChainItem): Omit<EffectInfo, 'category'> {
    if (isParallelGroup(item)) {
        return isBandSplit(item) ? BAND_SPLIT_INFO : PARALLEL_INFO;
    }
    return EFFECT_INFO[item.type];
}

/** The accent color of an item: the user's choice, else the default of its type. */
export function itemColor(item: ChainItem): string {
    return item.color ?? itemInfo(item).color;
}

/** Colors offered in the accent color picker, chosen to read well on the dark theme. */
export const ACCENT_SWATCHES = [
    '#4fb3ff',
    '#6f8cff',
    '#b78bff',
    '#ff6fd8',
    '#ff5e7a',
    '#ff7a59',
    '#ffb347',
    '#ffd84f',
    '#9fe870',
    '#62f08a',
    '#3fe0c5',
    '#8fe3ff',
];

export const ACCENT_COLOR_PATTERN = /^#[0-9a-f]{6}$/;
