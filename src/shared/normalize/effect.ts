/** Reads a stored effect back: its type, each of its parameters and its color. */

import {
    ANALYZER_CHANNELS,
    SPECTRUM_SCALES,
    CHORUS_VOICES,
    DELAY_TAPS,
    DISTORTION_STYLES,
    FFT_SIZES,
    HISTORY_EFFECTS,
    SPECTROGRAM_PALETTES,
    EQ_BAND_TYPES,
    FILTER_MODES,
    MAX_EQ_BANDS,
    MAX_SATURATOR_BANDS,
    NOISE_PROFILE_BANDS,
    OVERSAMPLING_FACTORS,
    PHASER_STAGES,
    SATURATION_STYLES,
    SLOPES,
    STEREOIZER_BANDS,
    STEREOIZER_MODES,
    isEffectType,
    defaultDelayTap,
    defaultEqBand,
    defaultMultibandBand,
    defaultParams,
    defaultSaturatorBand,
    type DelayTap,
    type Effect,
    type EffectParamsMap,
    type EffectType,
    type EqBand,
    type MultibandBand,
    type SaturatorBand,
} from '../effects';
import { isRecord } from '../guards';
import {
    accentColor,
    bool,
    choice,
    type Colorless,
    flag,
    id,
    type Loose,
    num,
    number,
    oneOf,
    readFields,
    whole,
} from './fields';

function normalizeBand(raw: unknown): EqBand {
    const band = isRecord(raw) ? raw : {};
    const base = defaultEqBand();
    return {
        ...readFields<Colorless<EqBand>>({
            id,
            enabled: flag(true),
            type: choice(EQ_BAND_TYPES, base.type),
            frequency: number('frequency'),
            gainDb: number('gainDb'),
            q: number('q'),
            slope: choice(SLOPES, 24),
        })(band),
        ...accentColor(band.color),
    };
}

function normalizeMultibandBand(raw: unknown): MultibandBand {
    const band = isRecord(raw) ? raw : {};
    const base = defaultMultibandBand();
    return {
        ...readFields<Colorless<MultibandBand>>({
            thresholdDb: number('thresholdDb', base.thresholdDb),
            ratio: number('ratio', base.ratio),
            attackMs: number('attackMs', base.attackMs),
            releaseMs: number('releaseMs', base.releaseMs),
            makeupDb: number('makeupDb', base.makeupDb),
            solo: flag(false),
            bypass: flag(false),
            mute: flag(false),
        })(band),
        ...accentColor(band.color),
    };
}

function normalizeSaturatorBand(raw: unknown): SaturatorBand {
    const band = isRecord(raw) ? raw : {};
    const base = defaultSaturatorBand();
    return {
        ...readFields<Colorless<SaturatorBand>>({
            style: choice(SATURATION_STYLES, base.style),
            driveDb: number('satDriveDb'),
            dynamics: number('satDynamics'),
            tone: number('satTone'),
            mix: number('mix'),
            levelDb: number('satLevelDb'),
            solo: flag(false),
            mute: flag(false),
            bypass: flag(false),
        })(band),
        ...accentColor(band.color),
    };
}

/**
 * A tap of the filter delay. `pingPong` is the delay's own switch from before each tap had one,
 * which a stored tap without its own takes over.
 */
function normalizeDelayTap(raw: unknown, fallback: DelayTap, pingPong: boolean): DelayTap {
    const tap = isRecord(raw) ? raw : {};
    return {
        ...readFields<Colorless<DelayTap>>({
            enabled: flag(fallback.enabled),
            timeMs: number('delayTimeMs', fallback.timeMs),
            feedback: number('feedback', fallback.feedback),
            frequency: number('frequency', fallback.frequency),
            bandwidth: number('bandwidth', fallback.bandwidth),
            pan: number('pan', fallback.pan),
            levelDb: number('branchGainDb', fallback.levelDb),
            drift: number('tapDrift', fallback.drift),
            pingPong: flag(pingPong),
        })(tap),
        ...accentColor(tap.color),
    };
}

/** A learned noise profile: exactly one finite level per band, or none at all. */
function noiseProfile(raw: unknown): number[] {
    if (
        !Array.isArray(raw) ||
        raw.length !== NOISE_PROFILE_BANDS ||
        !raw.every((value) => typeof value === 'number' && Number.isFinite(value))
    ) {
        return [];
    }
    return raw.map((value: number) => Math.round(Math.min(40, Math.max(-200, value)) * 10) / 10);
}

/** Sorted crossover frequencies, each within the crossover range. */
function crossoverList(raw: unknown[]): number[] {
    return raw.map((value) => num(value, 'crossover')).sort((a, b) => a - b);
}

const COMPRESSOR = defaultParams('compressor');

const readSpectrogram = readFields<EffectParamsMap['spectrogram']>({
    channel: choice(ANALYZER_CHANNELS, 'mono'),
    fftSize: choice(FFT_SIZES, 4096),
    tilt: number('tilt', 3),
    floorDb: number('floorDb'),
    ceilingDb: number('spectrogramCeilingDb'),
    palette: choice(SPECTROGRAM_PALETTES, 'magma'),
});

const normalizers: { [T in EffectType]: (raw: Loose) => EffectParamsMap[T] } = {
    eq: (raw) => {
        const bands = Array.isArray(raw.bands)
            ? raw.bands.slice(0, MAX_EQ_BANDS).map(normalizeBand)
            : [];
        return {
            bands,
            outputDb: num(raw.outputDb, 'outputDb'),
            // Only a band the EQ has can be listened to.
            listen: bands.find((band) => band.id === raw.listen)?.id ?? '',
        };
    },
    compressor: readFields({
        thresholdDb: number('thresholdDb', COMPRESSOR.thresholdDb),
        ratio: number('ratio', COMPRESSOR.ratio),
        kneeDb: number('kneeDb', COMPRESSOR.kneeDb),
        attackMs: number('attackMs', COMPRESSOR.attackMs),
        releaseMs: number('releaseMs', COMPRESSOR.releaseMs),
        makeupDb: number('makeupDb', COMPRESSOR.makeupDb),
        autoMakeup: flag(COMPRESSOR.autoMakeup),
        mix: number('mix'),
        detection: choice(['peak', 'rms'] as const, COMPRESSOR.detection),
        sidechainHpHz: number('sidechainHpHz'),
        sidechainLpHz: number('sidechainLpHz'),
        outputDb: number('outputDb'),
    }),
    limiter: readFields({
        inputDb: number('inputDb'),
        ceilingDb: number('ceilingDb'),
        releaseMs: number('limiterReleaseMs'),
        lookaheadMs: number('lookaheadMs'),
        outputDb: number('outputDb'),
    }),
    multiband: (raw) => {
        const base = defaultParams('multiband');
        const crossovers = crossoverList(
            Array.isArray(raw.crossovers) && raw.crossovers.length >= 1
                ? raw.crossovers.slice(0, 3)
                : base.crossovers,
        );
        const rawBands = Array.isArray(raw.bands) ? raw.bands : [];
        return {
            crossovers,
            bands: Array.from({ length: crossovers.length + 1 }, (_, index) =>
                normalizeMultibandBand(rawBands[index]),
            ),
            kneeDb: num(raw.kneeDb, 'kneeDb', base.kneeDb),
            outputDb: num(raw.outputDb, 'outputDb'),
        };
    },
    saturator: (raw) => {
        const crossovers = crossoverList(
            (Array.isArray(raw.crossovers) ? raw.crossovers : []).slice(0, MAX_SATURATOR_BANDS - 1),
        );
        const rawBands = Array.isArray(raw.bands) ? raw.bands : [];
        return {
            crossovers,
            bands: Array.from({ length: crossovers.length + 1 }, (_, index) =>
                normalizeSaturatorBand(rawBands[index]),
            ),
            oversampling: oneOf(raw.oversampling, OVERSAMPLING_FACTORS, 2),
            mix: num(raw.mix, 'mix'),
            outputDb: num(raw.outputDb, 'outputDb'),
        };
    },
    gate: readFields({
        thresholdDb: number('gateThresholdDb'),
        rangeDb: number('gateRangeDb'),
        attackMs: number('gateAttackMs'),
        holdMs: number('holdMs'),
        releaseMs: number('gateReleaseMs'),
        hysteresisDb: number('hysteresisDb'),
        sidechainHpHz: number('sidechainHpHz'),
        sidechainLpHz: number('sidechainLpHz'),
        outputDb: number('outputDb'),
    }),
    filter: readFields({
        mode: choice(FILTER_MODES, 'lowpass'),
        cutoff: number('cutoff'),
        q: number('filterQ'),
        slope: choice(SLOPES, 24),
        driveDb: number('driveDb'),
        lfoRate: number('lfoRate'),
        lfoDepth: number('lfoDepth'),
        lfoShape: choice(['sine', 'triangle'] as const, 'sine'),
        mix: number('mix'),
        outputDb: number('outputDb'),
    }),
    deesser: readFields({
        frequency: number('deessFrequency'),
        thresholdDb: number('deessThresholdDb'),
        rangeDb: number('rangeDb'),
        releaseMs: number('deessReleaseMs'),
        mode: choice(['split', 'wide'] as const, 'split'),
        listen: flag(false),
        outputDb: number('outputDb'),
    }),
    denoiser: readFields({
        reductionDb: number('denoiseReductionDb'),
        thresholdDb: number('denoiseThresholdDb'),
        smoothing: number('denoiseSmoothing'),
        mode: choice(['adaptive', 'profile'] as const, 'adaptive'),
        freeze: flag(false),
        listen: flag(false),
        learning: flag(false),
        profile: noiseProfile,
        outputDb: number('outputDb'),
    }),
    transient: readFields({
        attack: number('transientAttack'),
        sustain: number('transientSustain'),
        speedMs: number('transientSpeedMs'),
        releaseMs: number('transientReleaseMs'),
        focusHz: number('transientFocusHz'),
        outputDb: number('outputDb'),
        mix: number('mix'),
        clip: flag(false),
    }),
    leveler: readFields({
        targetLufs: number('levelerTargetLufs'),
        fast: flag(false),
        responseS: number('levelerResponse'),
        fastResponseMs: number('levelerFastResponse'),
        maxBoostDb: number('maxBoostDb'),
        maxCutDb: number('maxCutDb'),
        gateLufs: number('levelerGateLufs'),
        outputDb: number('outputDb'),
    }),
    utility: readFields({
        gainDb: number('utilityGainDb'),
        pan: number('pan'),
        width: number('width'),
        invertLeft: flag(false),
        invertRight: flag(false),
        mute: flag(false),
    }),
    bassboost: readFields({
        boostDb: number('boostDb'),
        frequency: number('bassFrequency'),
        harmonics: number('harmonics'),
        tighten: flag(true),
        monoBass: flag(false),
        outputDb: number('outputDb'),
    }),
    spectrum: readFields({
        channel: choice(ANALYZER_CHANNELS, 'mono'),
        fftSize: choice(FFT_SIZES, 4096),
        tilt: number('tilt'),
        rangeDb: number('analyzerRange'),
        smoothing: number('smoothing'),
        peakHold: flag(true),
        scale: choice(SPECTRUM_SCALES, 'log'),
    }),
    // The ceiling stays at least 12 dB above the floor.
    spectrogram: (raw) => {
        const params = readSpectrogram(raw);
        return { ...params, ceilingDb: Math.max(params.ceilingDb, params.floorDb + 12) };
    },
    stereo: readFields({
        display: choice(['lines', 'dots'] as const, 'dots'),
        persistence: number('persistence'),
        autoGain: flag(true),
    }),
    loudness: readFields({
        targetLufs: number('targetLufs'),
        resets: whole('resets'),
    }),
    reverb: readFields({
        predelayMs: number('reverbPredelayMs'),
        size: number('reverbSize'),
        decayS: number('reverbDecayS'),
        dampingHz: number('reverbDampingHz'),
        bassRatio: number('reverbBass'),
        diffusion: number('diffusion'),
        modulation: number('modulation'),
        early: number('early'),
        width: number('width'),
        lowCutHz: number('wetLowCut'),
        highCutHz: number('wetHighCut'),
        freeze: flag(false),
        mix: number('wetMix'),
        outputDb: number('outputDb'),
    }),
    delay: (raw) => {
        const base = defaultParams('delay');
        const taps = Array.isArray(raw.taps) ? raw.taps : [];
        return {
            taps: Array.from({ length: DELAY_TAPS }, (_, index) =>
                normalizeDelayTap(
                    taps[index],
                    base.taps[index] ?? defaultDelayTap(),
                    bool(raw.pingPong, false),
                ),
            ),
            modulation: num(raw.modulation, 'delayModulation'),
            mix: num(raw.mix, 'wetMix'),
            outputDb: num(raw.outputDb, 'outputDb'),
        };
    },
    chorus: readFields({
        voices: choice(CHORUS_VOICES, 2),
        rate: number('chorusRate'),
        depth: number('chorusDepth'),
        delayMs: number('chorusDelayMs'),
        feedback: number('signedFeedback'),
        spread: number('spread'),
        highCutHz: number('wetHighCut'),
        mix: number('blendMix'),
        outputDb: number('outputDb'),
    }),
    phaser: readFields({
        mode: choice(['phaser', 'flanger'] as const, 'phaser'),
        rate: number('phaserRate'),
        depth: number('sweepDepth'),
        feedback: number('phaserFeedback'),
        stereo: number('stereoPhase'),
        stages: choice(PHASER_STAGES, 6),
        frequency: number('phaserFrequency'),
        delayMs: number('flangerDelayMs'),
        lfoShape: choice(['sine', 'triangle'] as const, 'sine'),
        mix: number('blendMix'),
        outputDb: number('outputDb'),
    }),
    stereoizer: readFields({
        mode: choice(STEREOIZER_MODES, 'diffuse'),
        amount: number('stereoizerAmount'),
        diffusion: number('diffusion'),
        delayMs: number('stereoizerDelayMs'),
        bands: choice(STEREOIZER_BANDS, 8),
        motion: number('stereoizerMotion'),
        motionRate: number('stereoizerMotionRate'),
        lowCutHz: number('stereoizerLowCut'),
        highCutHz: number('wetHighCut'),
        outputDb: number('outputDb'),
    }),
    pitch: readFields({
        mode: choice(['pitch', 'frequency'] as const, 'pitch'),
        semitones: whole('semitones'),
        cents: whole('cents'),
        shiftHz: number('shiftHz'),
        windowMs: number('windowMs'),
        feedback: number('pitchFeedback'),
        spread: number('pitchSpread'),
        mix: number('blendMix'),
        outputDb: number('outputDb'),
    }),
    distortion: readFields({
        style: choice(DISTORTION_STYLES, 'overdrive'),
        driveDb: number('distDriveDb'),
        bias: number('bias'),
        toneHz: number('distToneHz'),
        lowCutHz: number('distLowCutHz'),
        bits: number('bits'),
        downsample: number('downsample'),
        oversampling: choice(OVERSAMPLING_FACTORS, 2),
        mix: number('mix'),
        outputDb: number('outputDb'),
    }),
    vinyl: readFields({
        mode: choice(['vinyl', 'tape'] as const, 'vinyl'),
        wow: number('wow'),
        wowRate: number('wowRate'),
        flutter: number('flutter'),
        flutterRate: number('flutterRate'),
        warp: number('warp'),
        warpRate: number('warpRate'),
        saturation: number('saturation'),
        noise: number('noise'),
        crackle: number('crackle'),
        dropoutRate: number('dropoutRate'),
        age: number('age'),
        width: number('width'),
        mix: number('mix'),
        outputDb: number('outputDb'),
    }),
};

/**
 * Effect types under the names earlier versions stored, and the type each is now. Racks in
 * storage, saved presets and exported files keep the old name until they are saved again, and a
 * file may never be, so the old names stay readable for good; a rack is always written back
 * under the current ones.
 *
 * - `volume`: the Utility effect, stored under this name up to 0.8.4.
 */
const LEGACY_EFFECT_TYPES: Readonly<Record<string, EffectType>> = { volume: 'utility' };

/** The current type of an effect stored under `raw`, if it is one at all. */
function effectType(raw: unknown): EffectType | undefined {
    if (typeof raw !== 'string') {
        return undefined;
    }
    const type = Object.hasOwn(LEGACY_EFFECT_TYPES, raw) ? LEGACY_EFFECT_TYPES[raw] : raw;
    return isEffectType(type) ? type : undefined;
}

export function normalizeEffect(raw: unknown): Effect | undefined {
    const type = isRecord(raw) ? effectType(raw.type) : undefined;
    if (!isRecord(raw) || type === undefined) {
        return undefined;
    }
    const params = normalizers[type](isRecord(raw.params) ? raw.params : {});
    // `params` comes from the normalizer of `type`, but TypeScript cannot tie the two together.
    return {
        id: id(raw.id),
        type,
        bypass: bool(raw.bypass, false),
        ...accentColor(raw.color),
        ...(raw.continuous === true && HISTORY_EFFECTS.has(type) ? { continuous: true } : {}),
        params,
    } as Effect;
}
