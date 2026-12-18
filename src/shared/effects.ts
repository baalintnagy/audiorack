export type EffectType =
    | 'eq'
    | 'compressor'
    | 'limiter'
    | 'leveler'
    | 'multiband'
    | 'saturator'
    | 'gate'
    | 'transient'
    | 'filter'
    | 'deesser'
    | 'denoiser'
    | 'utility'
    | 'bassboost'
    | 'spectrum'
    | 'spectrogram'
    | 'stereo'
    | 'loudness'
    | 'reverb'
    | 'delay'
    | 'chorus'
    | 'phaser'
    | 'pitch'
    | 'distortion'
    | 'vinyl';

export type AnalyzerChannel = 'mono' | 'left' | 'right' | 'mid' | 'side';

export const ANALYZER_CHANNELS: AnalyzerChannel[] = ['mono', 'left', 'right', 'mid', 'side'];

/**
 * How the spectrum analyzer spaces frequencies: evenly, by octaves, or by octaves marked out in
 * semitones with a keyboard.
 */
export const SPECTRUM_SCALES = ['linear', 'log', 'semitone'] as const;
export type SpectrumScale = (typeof SPECTRUM_SCALES)[number];

export const FFT_SIZES = [2048, 4096, 8192] as const;

export const SPECTROGRAM_PALETTES = ['magma', 'ice', 'mono'] as const;

export type EqBandType =
    'bell' | 'lowshelf' | 'highshelf' | 'lowcut' | 'highcut' | 'notch' | 'bandpass';

export const EQ_BAND_TYPES: EqBandType[] = [
    'bell',
    'lowshelf',
    'highshelf',
    'lowcut',
    'highcut',
    'notch',
    'bandpass',
];

export const SLOPES = [12, 24, 36, 48] as const;

export interface EqBand {
    id: string;
    enabled: boolean;
    type: EqBandType;
    frequency: number;
    gainDb: number;
    q: number;
    slope: number;
    /** The band's own color as `#rrggbb`, replacing the one it gets by its place. */
    color?: string;
}

export interface EqParams {
    bands: EqBand[];
    outputDb: number;
    /** The band being listened to on its own, by id; empty for the whole EQ. */
    listen: string;
}

export interface CompressorParams {
    thresholdDb: number;
    ratio: number;
    kneeDb: number;
    attackMs: number;
    releaseMs: number;
    makeupDb: number;
    autoMakeup: boolean;
    mix: number;
    detection: 'peak' | 'rms';
    sidechainHpHz: number;
}

export interface LimiterParams {
    inputDb: number;
    ceilingDb: number;
    releaseMs: number;
    lookaheadMs: number;
}

export interface MultibandBand {
    thresholdDb: number;
    ratio: number;
    attackMs: number;
    releaseMs: number;
    makeupDb: number;
    solo: boolean;
    bypass: boolean;
    mute: boolean;
    /** The band's own color as `#rrggbb`, replacing the one it gets by its place. */
    color?: string;
}

export interface MultibandParams {
    crossovers: number[];
    bands: MultibandBand[];
    kneeDb: number;
    outputDb: number;
}

export type SaturationStyle = 'tube' | 'tape' | 'soft' | 'hard' | 'fold' | 'rectify';

export const SATURATION_STYLES: SaturationStyle[] = [
    'tube',
    'tape',
    'soft',
    'hard',
    'fold',
    'rectify',
];

export const OVERSAMPLING_FACTORS = [1, 2, 4] as const;

export type OversamplingFactor = (typeof OVERSAMPLING_FACTORS)[number];

export const MAX_SATURATOR_BANDS = 4;

export interface SaturatorBand {
    style: SaturationStyle;
    driveDb: number;
    /** -100 to 100: how far the drive follows the band's level (negative: falls with it). */
    dynamics: number;
    /** Tilt of the saturated band in dB, positive brightens. */
    tone: number;
    mix: number;
    levelDb: number;
    solo: boolean;
    mute: boolean;
    bypass: boolean;
    /** The band's own color as `#rrggbb`, replacing the one it gets by its place. */
    color?: string;
}

export interface SaturatorParams {
    /** Zero to three ascending crossover frequencies, for one to four bands. */
    crossovers: number[];
    bands: SaturatorBand[];
    oversampling: OversamplingFactor;
    mix: number;
    outputDb: number;
}

export interface GateParams {
    thresholdDb: number;
    /** How far the closed gate attenuates. */
    rangeDb: number;
    attackMs: number;
    holdMs: number;
    releaseMs: number;
    /** The gate closes this far below the threshold, so it does not chatter. */
    hysteresisDb: number;
    sidechainHpHz: number;
}

/** Boosts or tames the start and the tail of each hit; see the transient kernel. */
export interface TransientParams {
    /** How far the start of each hit is raised (positive) or softened (negative), in percent. */
    attack: number;
    /** The same for the tail that follows it. */
    sustain: number;
    /** How long the start of a hit counts as its attack. */
    speedMs: number;
    /** How long the tail of a hit counts as its sustain. */
    releaseMs: number;
    /** High-pass on the detector, so only the brighter hits, such as snares, are shaped. */
    focusHz: number;
    outputDb: number;
    mix: number;
    /** Soft-clips the output, so boosted attacks do not overshoot full scale. */
    clip: boolean;
}

export type FilterMode = 'lowpass' | 'highpass' | 'bandpass' | 'notch';

export const FILTER_MODES: FilterMode[] = ['lowpass', 'highpass', 'bandpass', 'notch'];

export interface FilterParams {
    mode: FilterMode;
    cutoff: number;
    q: number;
    slope: number;
    driveDb: number;
    lfoRate: number;
    lfoDepth: number;
    lfoShape: 'sine' | 'triangle';
    mix: number;
}

export interface DeesserParams {
    frequency: number;
    thresholdDb: number;
    rangeDb: number;
    releaseMs: number;
    mode: 'split' | 'wide';
    listen: boolean;
}

/** Number of log-spaced bands in a learned noise profile. */
export const NOISE_PROFILE_BANDS = 128;

export interface DenoiserParams {
    /** Largest attenuation applied to noise. */
    reductionDb: number;
    /** How far above the noise floor a bin has to be to pass untouched. */
    thresholdDb: number;
    /** Time smoothing of the gains, against "musical noise" artifacts. */
    smoothing: number;
    /**
     * `adaptive` follows the noise floor of the audio; `profile` removes the learned noise
     * profile instead (and falls back to adaptive while there is none).
     */
    mode: 'adaptive' | 'profile';
    /** Stops adapting the noise floor (adaptive mode). */
    freeze: boolean;
    /** Outputs only what is removed. */
    listen: boolean;
    /** Averaging the spectrum of the audio into a new noise profile. */
    learning: boolean;
    /**
     * Learned noise power per band in dB, {@link NOISE_PROFILE_BANDS} log-spaced bands from 20 Hz
     * to 20 kHz, or empty.
     */
    profile: number[];
}

/** Rides the gain towards a loudness target; see the leveler kernel. */
export interface LevelerParams {
    targetLufs: number;
    /**
     * Fast: reacts within milliseconds, like a compressor that also lifts; otherwise it rides
     * the level slowly, over seconds.
     */
    fast: boolean;
    /** Seconds the slow leveler takes to close most of the gap to the target; down is faster. */
    responseS: number;
    /** The same for the fast leveler, in milliseconds. */
    fastResponseMs: number;
    maxBoostDb: number;
    maxCutDb: number;
    /** Below this momentary loudness the gain holds still. */
    gateLufs: number;
}

export interface UtilityParams {
    gainDb: number;
    pan: number;
    width: number;
    invertLeft: boolean;
    invertRight: boolean;
    mute: boolean;
}

export interface BassBoostParams {
    boostDb: number;
    frequency: number;
    harmonics: number;
    tighten: boolean;
    monoBass: boolean;
    outputDb: number;
}

export interface SpectrumParams {
    channel: AnalyzerChannel;
    fftSize: number;
    tilt: number;
    rangeDb: number;
    smoothing: number;
    peakHold: boolean;
    scale: SpectrumScale;
}

export interface SpectrogramParams {
    channel: AnalyzerChannel;
    fftSize: number;
    tilt: number;
    floorDb: number;
    ceilingDb: number;
    palette: (typeof SPECTROGRAM_PALETTES)[number];
}

export interface StereoParams {
    display: 'lines' | 'dots';
    persistence: number;
    autoGain: boolean;
}

export interface LoudnessParams {
    targetLufs: number;
    /** Incremented to restart the integrated measurement. */
    resets: number;
}

export interface ReverbParams {
    /** Time before the reverb starts, in milliseconds. */
    predelayMs: number;
    /** Size of the room: scales the reflections and the delay lines of the tail. */
    size: number;
    /** Seconds the tail takes to fall by 60 dB in the mids. */
    decayS: number;
    /** Above this frequency the tail decays faster, as air and soft walls absorb highs. */
    dampingHz: number;
    /** How much longer (above 1) or shorter the lows ring than the mids. */
    bassRatio: number;
    /** How quickly the echoes blur into a dense tail. */
    diffusion: number;
    /** Slow movement of the tail's delay lines, against metallic ringing. */
    modulation: number;
    /** Level of the early reflections, the distinct echoes off the nearest walls. */
    early: number;
    width: number;
    lowCutHz: number;
    highCutHz: number;
    /** Holds the tail forever and lets no new sound in. */
    freeze: boolean;
    mix: number;
}

/** One echo of the filter delay, with its own time, feedback, band-pass filter and position. */
export interface DelayTap {
    enabled: boolean;
    timeMs: number;
    feedback: number;
    /** Center of the band-pass filter that shapes every repeat. */
    frequency: number;
    /** Width of the band-pass filter, in octaves. */
    bandwidth: number;
    pan: number;
    levelDb: number;
    /** How much of the global drift this tap follows, on its own wobble. */
    drift: number;
    /** Its repeats bounce between the tap's position and its mirror image. */
    pingPong: boolean;
    /** The tap's own color as `#rrggbb`, replacing the one it gets by its place. */
    color?: string;
}

export const DELAY_TAPS = 3;

export interface DelayParams {
    /** Exactly {@link DELAY_TAPS} taps. */
    taps: DelayTap[];
    /** Tape-like drift of the delay times, scaled per tap by its `drift`. */
    modulation: number;
    mix: number;
}

export const CHORUS_VOICES = [1, 2, 3, 4] as const;

export interface ChorusParams {
    voices: (typeof CHORUS_VOICES)[number];
    rate: number;
    depth: number;
    delayMs: number;
    feedback: number;
    spread: number;
    highCutHz: number;
    mix: number;
}

export const PHASER_STAGES = [2, 4, 6, 8, 12] as const;

export interface PhaserParams {
    mode: 'phaser' | 'flanger';
    rate: number;
    /** How far the LFO sweeps: up to two octaves either way. */
    depth: number;
    feedback: number;
    /** LFO phase difference between the channels, in degrees. */
    stereo: number;
    /** Phaser: number of all-pass stages; half as many notches. */
    stages: (typeof PHASER_STAGES)[number];
    /** Phaser: center of the sweep. */
    frequency: number;
    /** Flanger: center delay of the sweep. */
    delayMs: number;
    lfoShape: 'sine' | 'triangle';
    mix: number;
}

export interface PitchParams {
    /**
     * `pitch` transposes, keeping harmonics in tune; `frequency` moves every partial by the same
     * number of hertz, which makes sounds inharmonic, metallic or, near zero, phasing.
     */
    mode: 'pitch' | 'frequency';
    semitones: number;
    cents: number;
    shiftHz: number;
    /** Length of the grains the pitch shifter crossfades; short for speech, long for chords. */
    windowMs: number;
    feedback: number;
    /** Pitch: detunes the channels apart; frequency: mirrors the right channel's shift. */
    spread: number;
    mix: number;
}

export type DistortionStyle = 'overdrive' | 'distortion' | 'fuzz' | 'crush';

export const DISTORTION_STYLES: DistortionStyle[] = ['overdrive', 'distortion', 'fuzz', 'crush'];

export interface DistortionParams {
    style: DistortionStyle;
    driveDb: number;
    /** Offsets the signal into the curve: asymmetric clipping and even harmonics. */
    bias: number;
    /** High cut after the curve, taming fizz. */
    toneHz: number;
    /** Low cut before the curve, keeping the lows from muddying it. */
    lowCutHz: number;
    /** Crush: bit depth. */
    bits: number;
    /** Crush: sample rate reduction factor. */
    downsample: number;
    oversampling: OversamplingFactor;
    mix: number;
    outputDb: number;
}

export interface VinylParams {
    mode: 'vinyl' | 'tape';
    /** Slow pitch drift, as from an off-center record or a stretched tape. */
    wow: number;
    /** How often the wow swings, in Hz: a record at 33⅓ rpm turns 0.56 times a second. */
    wowRate: number;
    /** Fast pitch wobble from the motor and the capstan. */
    flutter: number;
    flutterRate: number;
    /**
     * Deep pitch bends from a warped record, once per turn where the stylus rides over the
     * warp, or from a stretched, crinkled tape.
     */
    warp: number;
    /** How often the stylus rides over the warp, or how fast the stretched tape warbles, in Hz. */
    warpRate: number;
    saturation: number;
    /** Surface hiss and rumble, or tape hiss. */
    noise: number;
    /** Vinyl: clicks and pops; tape: how deep the dropouts go. */
    crackle: number;
    /** Tape: dropouts per second, on average. */
    dropoutRate: number;
    /** Narrows the bandwidth, as worn records and tapes lose highs and lows. */
    age: number;
    width: number;
    mix: number;
}

export interface EffectParamsMap {
    eq: EqParams;
    compressor: CompressorParams;
    limiter: LimiterParams;
    multiband: MultibandParams;
    saturator: SaturatorParams;
    gate: GateParams;
    transient: TransientParams;
    filter: FilterParams;
    deesser: DeesserParams;
    denoiser: DenoiserParams;
    leveler: LevelerParams;
    utility: UtilityParams;
    bassboost: BassBoostParams;
    spectrum: SpectrumParams;
    spectrogram: SpectrogramParams;
    stereo: StereoParams;
    loudness: LoudnessParams;
    reverb: ReverbParams;
    delay: DelayParams;
    chorus: ChorusParams;
    phaser: PhaserParams;
    pitch: PitchParams;
    distortion: DistortionParams;
    vinyl: VinylParams;
}

export type EffectOf<T extends EffectType> = {
    id: string;
    type: T;
    bypass: boolean;
    /** Accent color chosen by the user (`#rrggbb`); the type's own color when absent. */
    color?: string;
    /**
     * Whether its history displays run on without gaps, leaving out the time they did not see,
     * such as while the page was hidden; by default they leave a gap for it. Only for
     * {@link HISTORY_EFFECTS}.
     */
    continuous?: true;
    params: EffectParamsMap[T];
};

export type Effect = { [T in EffectType]: EffectOf<T> }[EffectType];

/** One signal path of a parallel group: a serial chain of effects with its own level. */
export interface ParallelBranch {
    id: string;
    gainDb: number;
    /** -100 (left) to 100 (right), constant power. */
    pan: number;
    mute: boolean;
    /** While any branch is soloed, only soloed branches are heard. */
    solo: boolean;
    /** Inverts the polarity of the branch. */
    invert: boolean;
    /** Stereo width of the branch's output in percent: 0 is mono, 100 unchanged. */
    width: number;
    /** An empty branch passes the dry signal. */
    effects: Effect[];
    /** The branch's own color as `#rrggbb`, replacing the one it gets by its place. */
    color?: string;
}

/** Splits the signal into branches that are processed side by side and summed. */
export interface ParallelGroup {
    id: string;
    type: 'parallel';
    bypass: boolean;
    /** Accent color chosen by the user (`#rrggbb`); the group's default when absent. */
    color?: string;
    branches: ParallelBranch[];
    /**
     * Present for a band split: ascending crossover frequencies, one fewer than the branches.
     * Each branch then receives its own band of the input, low to high, instead of all of it.
     */
    crossovers?: number[];
}

export type ChainItem = Effect | ParallelGroup;

export interface RackState {
    version: 2;
    bypass: boolean;
    inputDb: number;
    outputDb: number;
    chain: ChainItem[];
}

export function isParallelGroup(item: ChainItem): item is ParallelGroup {
    return item.type === 'parallel';
}

/** Whether the group splits its input into frequency bands, one per branch. */
export function isBandSplit(group: ParallelGroup): boolean {
    return group.crossovers !== undefined;
}

/** Numeric parameter metadata shared by knobs, validation and the DSP. */
export interface NumberSpec {
    min: number;
    max: number;
    default: number;
    unit: string;
    scale?: 'linear' | 'log';
    label: string;
    decimals?: number;
}

export const SPECS = {
    frequency: { label: 'Freq', min: 20, max: 20000, default: 1000, unit: 'Hz', scale: 'log' },
    gainDb: { label: 'Gain', min: -30, max: 30, default: 0, unit: 'dB', decimals: 1 },
    q: { label: 'Q', min: 0.1, max: 18, default: 1, unit: '', scale: 'log', decimals: 2 },
    outputDb: { label: 'Output', min: -24, max: 24, default: 0, unit: 'dB', decimals: 1 },
    thresholdDb: { label: 'Threshold', min: -60, max: 0, default: -18, unit: 'dB', decimals: 1 },
    ratio: { label: 'Ratio', min: 1, max: 20, default: 4, unit: ':1', scale: 'log', decimals: 1 },
    kneeDb: { label: 'Knee', min: 0, max: 24, default: 6, unit: 'dB', decimals: 1 },
    attackMs: {
        label: 'Attack',
        min: 0.1,
        max: 250,
        default: 10,
        unit: 'ms',
        scale: 'log',
        decimals: 1,
    },
    releaseMs: { label: 'Release', min: 5, max: 2500, default: 120, unit: 'ms', scale: 'log' },
    makeupDb: { label: 'Makeup', min: -12, max: 30, default: 0, unit: 'dB', decimals: 1 },
    mix: { label: 'Mix', min: 0, max: 100, default: 100, unit: '%' },
    sidechainHpHz: {
        label: 'SC HPF',
        min: 20,
        max: 500,
        default: 20,
        unit: 'Hz',
        scale: 'log',
    },
    inputDb: { label: 'Gain', min: -12, max: 24, default: 0, unit: 'dB', decimals: 1 },
    ceilingDb: { label: 'Ceiling', min: -12, max: 0, default: -1, unit: 'dB', decimals: 1 },
    limiterReleaseMs: {
        label: 'Release',
        min: 1,
        max: 1000,
        default: 80,
        unit: 'ms',
        scale: 'log',
    },
    lookaheadMs: {
        label: 'Lookahead',
        min: 0.5,
        max: 10,
        default: 3,
        unit: 'ms',
        decimals: 1,
    },
    crossover: { label: 'Crossover', min: 40, max: 16000, default: 1000, unit: 'Hz', scale: 'log' },
    cutoff: { label: 'Cutoff', min: 20, max: 20000, default: 2000, unit: 'Hz', scale: 'log' },
    filterQ: {
        label: 'Resonance',
        min: 0.3,
        max: 12,
        default: 0.71,
        unit: '',
        scale: 'log',
        decimals: 2,
    },
    driveDb: { label: 'Drive', min: 0, max: 24, default: 0, unit: 'dB', decimals: 1 },
    lfoRate: {
        label: 'LFO Rate',
        min: 0.05,
        max: 20,
        default: 0.5,
        unit: 'Hz',
        scale: 'log',
        decimals: 2,
    },
    lfoDepth: { label: 'LFO Depth', min: 0, max: 4, default: 0, unit: 'oct', decimals: 2 },
    deessFrequency: {
        label: 'Freq',
        min: 2000,
        max: 16000,
        default: 6500,
        unit: 'Hz',
        scale: 'log',
    },
    deessThresholdDb: {
        label: 'Threshold',
        min: -60,
        max: 0,
        default: -30,
        unit: 'dB',
        decimals: 1,
    },
    rangeDb: { label: 'Range', min: 0, max: 24, default: 10, unit: 'dB', decimals: 1 },
    deessReleaseMs: {
        label: 'Release',
        min: 10,
        max: 500,
        default: 60,
        unit: 'ms',
        scale: 'log',
    },
    levelerTargetLufs: {
        label: 'Target',
        min: -36,
        max: -10,
        default: -18,
        unit: 'LUFS',
        decimals: 1,
    },
    levelerResponse: {
        label: 'Response',
        min: 0.5,
        max: 30,
        default: 4,
        unit: 's',
        scale: 'log',
        decimals: 1,
    },
    levelerFastResponse: {
        label: 'Response',
        min: 5,
        max: 1000,
        default: 100,
        unit: 'ms',
        scale: 'log',
    },
    maxBoostDb: { label: 'Boost', min: 0, max: 24, default: 12, unit: 'dB', decimals: 1 },
    maxCutDb: { label: 'Cut', min: 0, max: 24, default: 12, unit: 'dB', decimals: 1 },
    levelerGateLufs: { label: 'Gate', min: -70, max: -30, default: -50, unit: 'LUFS' },
    utilityGainDb: { label: 'Gain', min: -60, max: 36, default: 0, unit: 'dB', decimals: 1 },
    pan: { label: 'Pan', min: -100, max: 100, default: 0, unit: '' },
    width: { label: 'Width', min: 0, max: 200, default: 100, unit: '%' },
    boostDb: { label: 'Boost', min: 0, max: 18, default: 6, unit: 'dB', decimals: 1 },
    bassFrequency: {
        label: 'Freq',
        min: 30,
        max: 250,
        default: 80,
        unit: 'Hz',
        scale: 'log',
    },
    harmonics: { label: 'Harmonics', min: 0, max: 100, default: 25, unit: '%' },
    /**
     * The rack's input and output gain: low enough to turn a loud tab right down, high enough to
     * bring a very quiet one up.
     */
    masterDb: { label: 'Gain', min: -60, max: 36, default: 0, unit: 'dB', decimals: 1 },
    branchGainDb: { label: 'Level', min: -48, max: 12, default: 0, unit: 'dB', decimals: 1 },
    branchWidth: { label: 'Width', min: 0, max: 200, default: 100, unit: '%' },
    tilt: { label: 'Tilt', min: 0, max: 6, default: 4.5, unit: 'dB/oct', decimals: 1 },
    smoothing: { label: 'Smoothing', min: 0, max: 100, default: 60, unit: '%' },
    analyzerRange: { label: 'Range', min: 48, max: 144, default: 96, unit: 'dB' },
    floorDb: { label: 'Floor', min: -140, max: -40, default: -100, unit: 'dB' },
    spectrogramCeilingDb: { label: 'Ceiling', min: -40, max: 0, default: -10, unit: 'dB' },
    persistence: { label: 'Persistence', min: 0, max: 100, default: 60, unit: '%' },
    gateThresholdDb: {
        label: 'Threshold',
        min: -80,
        max: 0,
        default: -45,
        unit: 'dB',
        decimals: 1,
    },
    gateRangeDb: { label: 'Range', min: 0, max: 80, default: 40, unit: 'dB', decimals: 1 },
    gateAttackMs: {
        label: 'Attack',
        min: 0.05,
        max: 50,
        default: 1,
        unit: 'ms',
        scale: 'log',
        decimals: 2,
    },
    holdMs: { label: 'Hold', min: 0, max: 500, default: 50, unit: 'ms' },
    transientAttack: { label: 'Attack', min: -100, max: 100, default: 40, unit: '%' },
    transientSustain: { label: 'Sustain', min: -100, max: 100, default: 0, unit: '%' },
    transientSpeedMs: {
        label: 'Speed',
        min: 1,
        max: 30,
        default: 10,
        unit: 'ms',
        scale: 'log',
        decimals: 1,
    },
    transientReleaseMs: {
        label: 'Length',
        min: 80,
        max: 2000,
        default: 250,
        unit: 'ms',
        scale: 'log',
    },
    transientFocusHz: { label: 'Focus', min: 20, max: 2000, default: 20, unit: 'Hz', scale: 'log' },
    gateReleaseMs: { label: 'Release', min: 5, max: 2000, default: 150, unit: 'ms', scale: 'log' },
    hysteresisDb: { label: 'Hysteresis', min: 0, max: 12, default: 4, unit: 'dB', decimals: 1 },
    denoiseReductionDb: {
        label: 'Reduction',
        min: 0,
        max: 40,
        default: 12,
        unit: 'dB',
        decimals: 1,
    },
    denoiseThresholdDb: {
        label: 'Threshold',
        min: 0,
        max: 20,
        default: 6,
        unit: 'dB',
        decimals: 1,
    },
    denoiseSmoothing: { label: 'Smoothing', min: 0, max: 100, default: 50, unit: '%' },
    satDriveDb: { label: 'Drive', min: 0, max: 36, default: 6, unit: 'dB', decimals: 1 },
    satDynamics: { label: 'Dynamics', min: -100, max: 100, default: 0, unit: '%' },
    satTone: { label: 'Tone', min: -12, max: 12, default: 0, unit: 'dB', decimals: 1 },
    targetLufs: { label: 'Target', min: -36, max: -6, default: -14, unit: 'LUFS', decimals: 1 },
    resets: { label: 'Resets', min: 0, max: 1e9, default: 0, unit: '' },
    reverbPredelayMs: { label: 'Predelay', min: 0, max: 250, default: 20, unit: 'ms' },
    reverbSize: { label: 'Size', min: 0, max: 100, default: 60, unit: '%' },
    reverbDecayS: {
        label: 'Decay',
        min: 0.2,
        max: 20,
        default: 2.5,
        unit: 's',
        scale: 'log',
        decimals: 2,
    },
    reverbDampingHz: {
        label: 'Damping',
        min: 1000,
        max: 20000,
        default: 6000,
        unit: 'Hz',
        scale: 'log',
    },
    reverbBass: {
        label: 'Bass',
        min: 0.5,
        max: 2,
        default: 1.2,
        unit: '×',
        scale: 'log',
        decimals: 2,
    },
    diffusion: { label: 'Diffusion', min: 0, max: 100, default: 80, unit: '%' },
    modulation: { label: 'Modulation', min: 0, max: 100, default: 25, unit: '%' },
    early: { label: 'Early', min: 0, max: 100, default: 50, unit: '%' },
    wetLowCut: { label: 'Low Cut', min: 20, max: 1000, default: 100, unit: 'Hz', scale: 'log' },
    wetHighCut: {
        label: 'High Cut',
        min: 1000,
        max: 20000,
        default: 12000,
        unit: 'Hz',
        scale: 'log',
    },
    /** Dry/wet of effects that add to the dry signal rather than replace it, such as a reverb. */
    wetMix: { label: 'Mix', min: 0, max: 100, default: 30, unit: '%' },
    /** Dry/wet of effects heard against the dry signal, such as a chorus. */
    blendMix: { label: 'Mix', min: 0, max: 100, default: 50, unit: '%' },
    delayTimeMs: {
        label: 'Time',
        min: 10,
        max: 2000,
        default: 375,
        unit: 'ms',
        scale: 'log',
    },
    feedback: { label: 'Feedback', min: 0, max: 100, default: 40, unit: '%' },
    bandwidth: { label: 'Width', min: 0.3, max: 8, default: 3, unit: 'oct', decimals: 1 },
    delayModulation: { label: 'Drift', min: 0, max: 100, default: 0, unit: '%' },
    tapDrift: { label: 'Drift', min: 0, max: 200, default: 100, unit: '%' },
    chorusRate: {
        label: 'Rate',
        min: 0.05,
        max: 10,
        default: 0.8,
        unit: 'Hz',
        scale: 'log',
        decimals: 2,
    },
    chorusDepth: { label: 'Depth', min: 0, max: 100, default: 40, unit: '%' },
    chorusDelayMs: {
        label: 'Delay',
        min: 1,
        max: 40,
        default: 12,
        unit: 'ms',
        scale: 'log',
        decimals: 1,
    },
    signedFeedback: { label: 'Feedback', min: -95, max: 95, default: 0, unit: '%' },
    spread: { label: 'Spread', min: 0, max: 100, default: 80, unit: '%' },
    phaserRate: {
        label: 'Rate',
        min: 0.02,
        max: 10,
        default: 0.3,
        unit: 'Hz',
        scale: 'log',
        decimals: 2,
    },
    sweepDepth: { label: 'Depth', min: 0, max: 100, default: 70, unit: '%' },
    phaserFeedback: { label: 'Feedback', min: -95, max: 95, default: 50, unit: '%' },
    stereoPhase: { label: 'Stereo', min: 0, max: 180, default: 90, unit: '°' },
    phaserFrequency: {
        label: 'Freq',
        min: 50,
        max: 10000,
        default: 800,
        unit: 'Hz',
        scale: 'log',
    },
    flangerDelayMs: {
        label: 'Delay',
        min: 0.1,
        max: 10,
        default: 1.5,
        unit: 'ms',
        scale: 'log',
        decimals: 2,
    },
    semitones: { label: 'Pitch', min: -24, max: 24, default: 12, unit: 'st' },
    cents: { label: 'Fine', min: -100, max: 100, default: 0, unit: 'ct' },
    shiftHz: { label: 'Shift', min: -2000, max: 2000, default: 100, unit: 'Hz', decimals: 1 },
    windowMs: { label: 'Window', min: 10, max: 100, default: 40, unit: 'ms', scale: 'log' },
    pitchFeedback: { label: 'Feedback', min: 0, max: 90, default: 0, unit: '%' },
    pitchSpread: { label: 'Spread', min: 0, max: 100, default: 0, unit: '%' },
    distDriveDb: { label: 'Drive', min: 0, max: 48, default: 18, unit: 'dB', decimals: 1 },
    bias: { label: 'Bias', min: -100, max: 100, default: 0, unit: '%' },
    distToneHz: { label: 'Tone', min: 500, max: 20000, default: 6000, unit: 'Hz', scale: 'log' },
    distLowCutHz: { label: 'Low Cut', min: 20, max: 1000, default: 60, unit: 'Hz', scale: 'log' },
    bits: { label: 'Bits', min: 1, max: 16, default: 8, unit: 'bit', decimals: 1 },
    downsample: {
        label: 'Downsample',
        min: 1,
        max: 32,
        default: 4,
        unit: '×',
        scale: 'log',
        decimals: 1,
    },
    wow: { label: 'Wow', min: 0, max: 100, default: 25, unit: '%' },
    flutter: { label: 'Flutter', min: 0, max: 100, default: 15, unit: '%' },
    warp: { label: 'Warp', min: 0, max: 100, default: 20, unit: '%' },
    wowRate: {
        label: 'Rate',
        min: 0.1,
        max: 5,
        default: 0.56,
        unit: 'Hz',
        scale: 'log',
        decimals: 2,
    },
    flutterRate: {
        label: 'Rate',
        min: 2,
        max: 25,
        default: 7.5,
        unit: 'Hz',
        scale: 'log',
        decimals: 1,
    },
    warpRate: {
        label: 'Rate',
        min: 0.1,
        max: 5,
        default: 0.56,
        unit: 'Hz',
        scale: 'log',
        decimals: 2,
    },
    dropoutRate: {
        label: 'Rate',
        min: 0.05,
        max: 5,
        default: 0.5,
        unit: '/s',
        scale: 'log',
        decimals: 2,
    },
    saturation: { label: 'Saturation', min: 0, max: 100, default: 30, unit: '%' },
    noise: { label: 'Noise', min: 0, max: 100, default: 10, unit: '%' },
    crackle: { label: 'Crackle', min: 0, max: 100, default: 10, unit: '%' },
    age: { label: 'Age', min: 0, max: 100, default: 30, unit: '%' },
} satisfies Record<string, NumberSpec>;

export type SpecKey = keyof typeof SPECS;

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
        description: 'Noise gate with hold, hysteresis and sidechain filter',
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

export const MAX_EQ_BANDS = 12;

export const MIN_BRANCHES = 2;
export const MAX_BRANCHES = 12;
/**
 * The most bands of a band split. Its crossovers keep the bands in phase by passing each band
 * through all-pass copies of the crossovers above it, which costs more with every band.
 */
export const MAX_SPLIT_BANDS = 6;
/** Smallest ratio between neighbouring crossovers. */
export const CROSSOVER_MIN_GAP = 1.25;

/** Crossovers that spread `bands` bands over the range where music has its energy. */
export function defaultCrossovers(bands: number): number[] {
    const presets: Record<number, number[]> = {
        2: [800],
        3: [200, 2500],
        4: [150, 1000, 5000],
        5: [120, 500, 2000, 6000],
        6: [100, 350, 1200, 3500, 9000],
    };
    return [...(presets[bands] ?? [])];
}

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

export function createId(): string {
    return Math.random().toString(36).slice(2, 10);
}

export function defaultEqBand(partial: Partial<EqBand> = {}): EqBand {
    return {
        id: createId(),
        enabled: true,
        type: 'bell',
        frequency: 1000,
        gainDb: 0,
        q: 1,
        slope: 24,
        ...partial,
    };
}

export function defaultMultibandBand(partial: Partial<MultibandBand> = {}): MultibandBand {
    return {
        thresholdDb: -24,
        ratio: 3,
        attackMs: 15,
        releaseMs: 150,
        makeupDb: 0,
        solo: false,
        bypass: false,
        mute: false,
        ...partial,
    };
}

export function defaultSaturatorBand(partial: Partial<SaturatorBand> = {}): SaturatorBand {
    return {
        style: 'tube',
        driveDb: 6,
        dynamics: 0,
        tone: 0,
        mix: 100,
        levelDb: 0,
        solo: false,
        mute: false,
        bypass: false,
        ...partial,
    };
}

export function defaultDelayTap(partial: Partial<DelayTap> = {}): DelayTap {
    return {
        enabled: true,
        timeMs: 375,
        feedback: 40,
        frequency: 1000,
        bandwidth: 3,
        pan: 0,
        levelDb: 0,
        drift: 100,
        pingPong: false,
        ...partial,
    };
}

export function defaultParams<T extends EffectType>(type: T): EffectParamsMap[T] {
    const defaults: EffectParamsMap = {
        eq: {
            // A new EQ starts with flat bells two octaves apart; racks and presets keep their own.
            bands: [
                defaultEqBand({ frequency: 100 }),
                defaultEqBand({ frequency: 400 }),
                defaultEqBand({ frequency: 1600 }),
                defaultEqBand({ frequency: 6400 }),
            ],
            outputDb: 0,
            listen: '',
        },
        compressor: {
            thresholdDb: -18,
            ratio: 4,
            kneeDb: 6,
            attackMs: 10,
            releaseMs: 120,
            makeupDb: 0,
            autoMakeup: true,
            mix: 100,
            detection: 'peak',
            sidechainHpHz: 20,
        },
        limiter: { inputDb: 0, ceilingDb: -1, releaseMs: 80, lookaheadMs: 3 },
        multiband: {
            crossovers: [150, 1500, 6000],
            bands: [
                defaultMultibandBand({ attackMs: 30, releaseMs: 250 }),
                defaultMultibandBand(),
                defaultMultibandBand({ attackMs: 8, releaseMs: 100 }),
                defaultMultibandBand({ attackMs: 3, releaseMs: 60 }),
            ],
            kneeDb: 6,
            outputDb: 0,
        },
        saturator: {
            crossovers: [],
            bands: [defaultSaturatorBand()],
            oversampling: 2,
            mix: 100,
            outputDb: 0,
        },
        gate: {
            thresholdDb: -45,
            rangeDb: 40,
            attackMs: 1,
            holdMs: 50,
            releaseMs: 150,
            hysteresisDb: 4,
            sidechainHpHz: 20,
        },
        transient: {
            attack: SPECS.transientAttack.default,
            sustain: SPECS.transientSustain.default,
            speedMs: SPECS.transientSpeedMs.default,
            releaseMs: SPECS.transientReleaseMs.default,
            focusHz: SPECS.transientFocusHz.default,
            outputDb: 0,
            mix: 100,
            clip: false,
        },
        filter: {
            mode: 'lowpass',
            cutoff: 2000,
            q: 0.71,
            slope: 24,
            driveDb: 0,
            lfoRate: 0.5,
            lfoDepth: 0,
            lfoShape: 'sine',
            mix: 100,
        },
        deesser: {
            frequency: 6500,
            thresholdDb: -30,
            rangeDb: 10,
            releaseMs: 60,
            mode: 'split',
            listen: false,
        },
        denoiser: {
            reductionDb: 12,
            thresholdDb: 6,
            smoothing: 50,
            mode: 'adaptive',
            freeze: false,
            listen: false,
            learning: false,
            profile: [],
        },
        leveler: {
            targetLufs: -18,
            fast: false,
            responseS: 4,
            fastResponseMs: 100,
            maxBoostDb: 12,
            maxCutDb: 12,
            gateLufs: -50,
        },
        utility: {
            gainDb: 0,
            pan: 0,
            width: 100,
            invertLeft: false,
            invertRight: false,
            mute: false,
        },
        bassboost: {
            boostDb: 6,
            frequency: 80,
            harmonics: 25,
            tighten: true,
            monoBass: false,
            outputDb: 0,
        },
        spectrum: {
            channel: 'mono',
            fftSize: 4096,
            tilt: 4.5,
            rangeDb: 96,
            smoothing: 60,
            peakHold: true,
            scale: 'log',
        },
        spectrogram: {
            channel: 'mono',
            fftSize: 4096,
            tilt: 3,
            floorDb: -100,
            ceilingDb: -10,
            palette: 'magma',
        },
        stereo: { display: 'dots', persistence: 60, autoGain: true },
        loudness: { targetLufs: -14, resets: 0 },
        reverb: {
            predelayMs: 20,
            size: 60,
            decayS: 2.5,
            dampingHz: 6000,
            bassRatio: 1.2,
            diffusion: 80,
            modulation: 25,
            early: 50,
            width: 100,
            lowCutHz: 100,
            highCutHz: 12000,
            freeze: false,
            mix: 30,
        },
        delay: {
            taps: [
                defaultDelayTap({ timeMs: 250, pan: -60, frequency: 1200 }),
                defaultDelayTap({ timeMs: 375, pan: 0, frequency: 800, enabled: false }),
                defaultDelayTap({ timeMs: 500, pan: 60, frequency: 2500 }),
            ],
            modulation: 0,
            mix: 30,
        },
        chorus: {
            voices: 2,
            rate: 0.8,
            depth: 40,
            delayMs: 12,
            feedback: 0,
            spread: 80,
            highCutHz: 12000,
            mix: 50,
        },
        phaser: {
            mode: 'phaser',
            rate: 0.3,
            depth: 70,
            feedback: 50,
            stereo: 90,
            stages: 6,
            frequency: 800,
            delayMs: 1.5,
            lfoShape: 'sine',
            mix: 50,
        },
        pitch: {
            mode: 'pitch',
            semitones: 12,
            cents: 0,
            shiftHz: 100,
            windowMs: 40,
            feedback: 0,
            spread: 0,
            mix: 50,
        },
        distortion: {
            style: 'overdrive',
            driveDb: 18,
            bias: 0,
            toneHz: 6000,
            lowCutHz: 60,
            bits: 8,
            downsample: 4,
            oversampling: 2,
            mix: 100,
            outputDb: 0,
        },
        vinyl: {
            mode: 'vinyl',
            wow: 25,
            wowRate: 0.56,
            flutter: 15,
            flutterRate: 7.5,
            warp: 20,
            warpRate: 0.56,
            saturation: 30,
            noise: 10,
            crackle: 10,
            dropoutRate: 0.5,
            age: 30,
            width: 100,
            mix: 100,
        },
    };
    return defaults[type];
}

export function createEffect<T extends EffectType>(type: T): EffectOf<T> {
    return { id: createId(), type, bypass: false, params: defaultParams(type) };
}

export function createBranch(effects: Effect[] = [], gainDb = 0): ParallelBranch {
    return {
        id: createId(),
        gainDb,
        pan: 0,
        mute: false,
        solo: false,
        invert: false,
        width: 100,
        effects,
    };
}

/** Branch level of a new two-branch group, so that it starts at unity gain. */
const EQUAL_MIX_DB = -6;

export function createParallelGroup(
    branches: ParallelBranch[] = [createBranch([], EQUAL_MIX_DB), createBranch([], EQUAL_MIX_DB)],
): ParallelGroup {
    return { id: createId(), type: 'parallel', bypass: false, branches };
}

/** A new band split of `bands` bands at unity gain, which sum back to the input. */
export function createBandSplit(bands = 3): ParallelGroup {
    return {
        ...createParallelGroup(Array.from({ length: bands }, () => createBranch())),
        crossovers: defaultCrossovers(bands),
    };
}

/**
 * `effect` with some of its parameters changed. The caller passes parameters of the effect's own
 * type; TypeScript cannot tie a spread to one member of the `Effect` union, hence the cast.
 */
export function withParams<T extends EffectType>(
    effect: EffectOf<T> | Effect,
    params: Partial<EffectParamsMap[T]>,
): Effect {
    return { ...effect, params: { ...effect.params, ...params } } as Effect;
}

/** A new effect of `type` with some of its parameters, and optionally its color, changed. */
function tunedEffect<T extends EffectType>(
    type: T,
    params: Partial<EffectParamsMap[T]>,
    color?: string,
): Effect {
    const effect = withParams(createEffect(type), params);
    return color === undefined ? effect : { ...effect, color };
}

/**
 * The rack a new install starts with, also the "Default" factory preset: bass boost, EQ and
 * compression into a limiter, followed by the analyzers.
 */
export function defaultRack(): RackState {
    return {
        version: 2,
        bypass: false,
        inputDb: 0,
        outputDb: 0,
        chain: [
            tunedEffect(
                'bassboost',
                { boostDb: 4.3, frequency: 130, harmonics: 60, monoBass: false, tighten: true },
                '#ed3535',
            ),
            tunedEffect('eq', {
                bands: [
                    defaultEqBand({ frequency: 30, q: 0.71 }),
                    defaultEqBand({ type: 'lowshelf', frequency: 120, q: 0.71 }),
                    defaultEqBand({ frequency: 1000 }),
                    defaultEqBand({ type: 'highshelf', frequency: 8000, q: 0.71 }),
                ],
            }),
            tunedEffect('compressor', { makeupDb: 3.2 }),
            tunedEffect('limiter', { ceilingDb: -1.5, lookaheadMs: 2 }, '#ffb347'),
            createEffect('utility'),
            tunedEffect(
                'spectrogram',
                { fftSize: 8192, tilt: 3.4, floorDb: -93, ceilingDb: -34 },
                '#9fe870',
            ),
            tunedEffect('stereo', {}, '#62f08a'),
            tunedEffect('loudness', {}, '#62f08a'),
        ],
    };
}
