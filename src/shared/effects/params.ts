/** The effect types and the parameters of each, with the choices their switches offer. */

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
    | 'stereoizer'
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

/** What every effect has that changes the sound, but for the Utility, which is a gain itself. */
export interface OutputParams {
    /** Level of what comes out of the effect, dry sound included. */
    outputDb: number;
}

export interface EqParams extends OutputParams {
    bands: EqBand[];
    /** The band being listened to on its own, by id; empty for the whole EQ. */
    listen: string;
}

export interface CompressorParams extends OutputParams {
    thresholdDb: number;
    ratio: number;
    kneeDb: number;
    attackMs: number;
    releaseMs: number;
    makeupDb: number;
    autoMakeup: boolean;
    mix: number;
    detection: 'peak' | 'rms';
    /** Low cut on the detector only; off at the bottom of its range. */
    sidechainHpHz: number;
    /** High cut on the detector only; off at the top of its range. */
    sidechainLpHz: number;
}

export interface LimiterParams extends OutputParams {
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

export interface MultibandParams extends OutputParams {
    crossovers: number[];
    bands: MultibandBand[];
    kneeDb: number;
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

export interface SaturatorParams extends OutputParams {
    /** Zero to three ascending crossover frequencies, for one to four bands. */
    crossovers: number[];
    bands: SaturatorBand[];
    oversampling: OversamplingFactor;
    mix: number;
}

export interface GateParams extends OutputParams {
    thresholdDb: number;
    /** How far the closed gate attenuates. */
    rangeDb: number;
    attackMs: number;
    holdMs: number;
    releaseMs: number;
    /** The gate closes this far below the threshold, so it does not chatter. */
    hysteresisDb: number;
    /** Low cut on the detector only; off at the bottom of its range. */
    sidechainHpHz: number;
    /** High cut on the detector only; off at the top of its range. */
    sidechainLpHz: number;
}

/** Boosts or tames the start and the tail of each hit; see the transient kernel. */
export interface TransientParams extends OutputParams {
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
    mix: number;
    /** Soft-clips the output, so boosted attacks do not overshoot full scale. */
    clip: boolean;
}

export type FilterMode = 'lowpass' | 'highpass' | 'bandpass' | 'notch';

export const FILTER_MODES: FilterMode[] = ['lowpass', 'highpass', 'bandpass', 'notch'];

export interface FilterParams extends OutputParams {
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

export interface DeesserParams extends OutputParams {
    frequency: number;
    thresholdDb: number;
    rangeDb: number;
    releaseMs: number;
    mode: 'split' | 'wide';
    listen: boolean;
}

/** Number of log-spaced bands in a learned noise profile. */
export const NOISE_PROFILE_BANDS = 128;

export interface DenoiserParams extends OutputParams {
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
export interface LevelerParams extends OutputParams {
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

export interface BassBoostParams extends OutputParams {
    boostDb: number;
    frequency: number;
    harmonics: number;
    tighten: boolean;
    monoBass: boolean;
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

export interface ReverbParams extends OutputParams {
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

export interface DelayParams extends OutputParams {
    /** Exactly {@link DELAY_TAPS} taps. */
    taps: DelayTap[];
    /** Tape-like drift of the delay times, scaled per tap by its `drift`. */
    modulation: number;
    mix: number;
}

export const CHORUS_VOICES = [1, 2, 3, 4] as const;

export interface ChorusParams extends OutputParams {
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

export interface PhaserParams extends OutputParams {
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

export const STEREOIZER_MODES = ['diffuse', 'delay', 'bands'] as const;
export const STEREOIZER_BANDS = [4, 6, 8, 12] as const;

export interface StereoizerParams extends OutputParams {
    /**
     * What the side signal is made of: the mid with its phase smeared, the mid delayed, or bands
     * of the mid that lean left and right in turn.
     */
    mode: (typeof STEREOIZER_MODES)[number];
    /** Level of the generated side against the mid. */
    amount: number;
    /** Diffuse: how densely the all-passes smear the phase. */
    diffusion: number;
    /** Delay: how far the side lags behind the mid. */
    delayMs: number;
    /** Bands: how many bands take turns. */
    bands: (typeof STEREOIZER_BANDS)[number];
    /** How far a slow LFO moves the delays or the bands, so the image drifts. */
    motion: number;
    motionRate: number;
    /** Low cut of the generated side, keeping the bass in the center. */
    lowCutHz: number;
    highCutHz: number;
}

export interface PitchParams extends OutputParams {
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

export interface DistortionParams extends OutputParams {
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
}

export interface VinylParams extends OutputParams {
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
    stereoizer: StereoizerParams;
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
