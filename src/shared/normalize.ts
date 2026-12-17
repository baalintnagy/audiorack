import {
    ACCENT_COLOR_PATTERN,
    ANALYZER_CHANNELS,
    SPECTRUM_SCALES,
    CHORUS_VOICES,
    DELAY_TAPS,
    DISTORTION_STYLES,
    EFFECT_TYPES,
    FFT_SIZES,
    HISTORY_EFFECTS,
    SPECTROGRAM_PALETTES,
    EQ_BAND_TYPES,
    FILTER_MODES,
    CROSSOVER_MIN_GAP,
    MAX_BRANCHES,
    MAX_SPLIT_BANDS,
    MAX_EQ_BANDS,
    MAX_SATURATOR_BANDS,
    MIN_BRANCHES,
    NOISE_PROFILE_BANDS,
    OVERSAMPLING_FACTORS,
    PHASER_STAGES,
    SATURATION_STYLES,
    SLOPES,
    SPECS,
    createBranch,
    createId,
    defaultCrossovers,
    defaultDelayTap,
    defaultEqBand,
    defaultMultibandBand,
    defaultParams,
    defaultRack,
    defaultSaturatorBand,
    isParallelGroup,
    type ChainItem,
    type DelayTap,
    type Effect,
    type EffectParamsMap,
    type EffectType,
    type EqBand,
    type MultibandBand,
    type ParallelBranch,
    type ParallelGroup,
    type RackState,
    type SaturatorBand,
    type SpecKey,
} from './effects';

type Loose = Record<string, unknown>;

function isObject(value: unknown): value is Loose {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function num(value: unknown, spec: SpecKey, fallback?: number): number {
    const { min, max, default: initial } = SPECS[spec];
    if (typeof value !== 'number' || !Number.isFinite(value)) {
        return fallback ?? initial;
    }
    return Math.min(max, Math.max(min, value));
}

function bool(value: unknown, fallback: boolean): boolean {
    return typeof value === 'boolean' ? value : fallback;
}

function oneOf<T extends string | number>(value: unknown, options: readonly T[], fallback: T): T {
    return options.includes(value as T) ? (value as T) : fallback;
}

function id(value: unknown): string {
    return typeof value === 'string' && /^[A-Za-z0-9_-]{1,32}$/.test(value) ? value : createId();
}

function normalizeBand(raw: unknown): EqBand {
    const band = isObject(raw) ? raw : {};
    const base = defaultEqBand();
    return {
        id: id(band.id),
        enabled: bool(band.enabled, true),
        type: oneOf(band.type, EQ_BAND_TYPES, base.type),
        frequency: num(band.frequency, 'frequency'),
        gainDb: num(band.gainDb, 'gainDb'),
        q: num(band.q, 'q'),
        slope: oneOf(band.slope, SLOPES, 24),
        ...accentColor(band.color),
    };
}

function normalizeMultibandBand(raw: unknown): MultibandBand {
    const band = isObject(raw) ? raw : {};
    const base = defaultMultibandBand();
    return {
        thresholdDb: num(band.thresholdDb, 'thresholdDb', base.thresholdDb),
        ratio: num(band.ratio, 'ratio', base.ratio),
        attackMs: num(band.attackMs, 'attackMs', base.attackMs),
        releaseMs: num(band.releaseMs, 'releaseMs', base.releaseMs),
        makeupDb: num(band.makeupDb, 'makeupDb', base.makeupDb),
        solo: bool(band.solo, false),
        bypass: bool(band.bypass, false),
        mute: bool(band.mute, false),
        ...accentColor(band.color),
    };
}

function normalizeSaturatorBand(raw: unknown): SaturatorBand {
    const band = isObject(raw) ? raw : {};
    const base = defaultSaturatorBand();
    return {
        style: oneOf(band.style, SATURATION_STYLES, base.style),
        driveDb: num(band.driveDb, 'satDriveDb'),
        dynamics: num(band.dynamics, 'satDynamics'),
        tone: num(band.tone, 'satTone'),
        mix: num(band.mix, 'mix'),
        levelDb: num(band.levelDb, 'outputDb'),
        solo: bool(band.solo, false),
        mute: bool(band.mute, false),
        bypass: bool(band.bypass, false),
        ...accentColor(band.color),
    };
}

/**
 * A tap of the filter delay. `pingPong` is the delay's own switch from before each tap had one,
 * which a stored tap without its own takes over.
 */
function normalizeDelayTap(raw: unknown, fallback: DelayTap, pingPong: boolean): DelayTap {
    const tap = isObject(raw) ? raw : {};
    return {
        enabled: bool(tap.enabled, fallback.enabled),
        timeMs: num(tap.timeMs, 'delayTimeMs', fallback.timeMs),
        feedback: num(tap.feedback, 'feedback', fallback.feedback),
        frequency: num(tap.frequency, 'frequency', fallback.frequency),
        bandwidth: num(tap.bandwidth, 'bandwidth', fallback.bandwidth),
        pan: num(tap.pan, 'pan', fallback.pan),
        levelDb: num(tap.levelDb, 'branchGainDb', fallback.levelDb),
        drift: num(tap.drift, 'tapDrift', fallback.drift),
        pingPong: bool(tap.pingPong, pingPong),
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
    compressor: (raw) => {
        const base = defaultParams('compressor');
        return {
            thresholdDb: num(raw.thresholdDb, 'thresholdDb', base.thresholdDb),
            ratio: num(raw.ratio, 'ratio', base.ratio),
            kneeDb: num(raw.kneeDb, 'kneeDb', base.kneeDb),
            attackMs: num(raw.attackMs, 'attackMs', base.attackMs),
            releaseMs: num(raw.releaseMs, 'releaseMs', base.releaseMs),
            makeupDb: num(raw.makeupDb, 'makeupDb', base.makeupDb),
            autoMakeup: bool(raw.autoMakeup, base.autoMakeup),
            mix: num(raw.mix, 'mix'),
            detection: oneOf(raw.detection, ['peak', 'rms'] as const, base.detection),
            sidechainHpHz: num(raw.sidechainHpHz, 'sidechainHpHz'),
        };
    },
    limiter: (raw) => ({
        inputDb: num(raw.inputDb, 'inputDb'),
        ceilingDb: num(raw.ceilingDb, 'ceilingDb'),
        releaseMs: num(raw.releaseMs, 'limiterReleaseMs'),
        lookaheadMs: num(raw.lookaheadMs, 'lookaheadMs'),
    }),
    multiband: (raw) => {
        const base = defaultParams('multiband');
        const crossovers = (
            Array.isArray(raw.crossovers) && raw.crossovers.length >= 1
                ? raw.crossovers.slice(0, 3)
                : base.crossovers
        )
            .map((value) => num(value, 'crossover'))
            .sort((a, b) => a - b);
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
        const crossovers = (Array.isArray(raw.crossovers) ? raw.crossovers : [])
            .slice(0, MAX_SATURATOR_BANDS - 1)
            .map((value) => num(value, 'crossover'))
            .sort((a, b) => a - b);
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
    gate: (raw) => ({
        thresholdDb: num(raw.thresholdDb, 'gateThresholdDb'),
        rangeDb: num(raw.rangeDb, 'gateRangeDb'),
        attackMs: num(raw.attackMs, 'gateAttackMs'),
        holdMs: num(raw.holdMs, 'holdMs'),
        releaseMs: num(raw.releaseMs, 'gateReleaseMs'),
        hysteresisDb: num(raw.hysteresisDb, 'hysteresisDb'),
        sidechainHpHz: num(raw.sidechainHpHz, 'sidechainHpHz'),
    }),
    filter: (raw) => ({
        mode: oneOf(raw.mode, FILTER_MODES, 'lowpass'),
        cutoff: num(raw.cutoff, 'cutoff'),
        q: num(raw.q, 'filterQ'),
        slope: oneOf(raw.slope, SLOPES, 24),
        driveDb: num(raw.driveDb, 'driveDb'),
        lfoRate: num(raw.lfoRate, 'lfoRate'),
        lfoDepth: num(raw.lfoDepth, 'lfoDepth'),
        lfoShape: oneOf(raw.lfoShape, ['sine', 'triangle'] as const, 'sine'),
        mix: num(raw.mix, 'mix'),
    }),
    deesser: (raw) => ({
        frequency: num(raw.frequency, 'deessFrequency'),
        thresholdDb: num(raw.thresholdDb, 'deessThresholdDb'),
        rangeDb: num(raw.rangeDb, 'rangeDb'),
        releaseMs: num(raw.releaseMs, 'deessReleaseMs'),
        mode: oneOf(raw.mode, ['split', 'wide'] as const, 'split'),
        listen: bool(raw.listen, false),
    }),
    denoiser: (raw) => ({
        reductionDb: num(raw.reductionDb, 'denoiseReductionDb'),
        thresholdDb: num(raw.thresholdDb, 'denoiseThresholdDb'),
        smoothing: num(raw.smoothing, 'denoiseSmoothing'),
        mode: oneOf(raw.mode, ['adaptive', 'profile'] as const, 'adaptive'),
        freeze: bool(raw.freeze, false),
        listen: bool(raw.listen, false),
        learning: bool(raw.learning, false),
        profile: noiseProfile(raw.profile),
    }),
    transient: (raw) => ({
        attack: num(raw.attack, 'transientAttack'),
        sustain: num(raw.sustain, 'transientSustain'),
        speedMs: num(raw.speedMs, 'transientSpeedMs'),
        releaseMs: num(raw.releaseMs, 'transientReleaseMs'),
        focusHz: num(raw.focusHz, 'transientFocusHz'),
        outputDb: num(raw.outputDb, 'outputDb'),
        mix: num(raw.mix, 'mix'),
        clip: bool(raw.clip, false),
    }),
    leveler: (raw) => ({
        targetLufs: num(raw.targetLufs, 'levelerTargetLufs'),
        fast: bool(raw.fast, false),
        responseS: num(raw.responseS, 'levelerResponse'),
        fastResponseMs: num(raw.fastResponseMs, 'levelerFastResponse'),
        maxBoostDb: num(raw.maxBoostDb, 'maxBoostDb'),
        maxCutDb: num(raw.maxCutDb, 'maxCutDb'),
        gateLufs: num(raw.gateLufs, 'levelerGateLufs'),
    }),
    utility: (raw) => ({
        gainDb: num(raw.gainDb, 'utilityGainDb'),
        pan: num(raw.pan, 'pan'),
        width: num(raw.width, 'width'),
        invertLeft: bool(raw.invertLeft, false),
        invertRight: bool(raw.invertRight, false),
        mute: bool(raw.mute, false),
    }),
    bassboost: (raw) => ({
        boostDb: num(raw.boostDb, 'boostDb'),
        frequency: num(raw.frequency, 'bassFrequency'),
        harmonics: num(raw.harmonics, 'harmonics'),
        tighten: bool(raw.tighten, true),
        monoBass: bool(raw.monoBass, false),
        outputDb: num(raw.outputDb, 'outputDb'),
    }),
    spectrum: (raw) => ({
        channel: oneOf(raw.channel, ANALYZER_CHANNELS, 'mono'),
        fftSize: oneOf(raw.fftSize, FFT_SIZES, 4096),
        tilt: num(raw.tilt, 'tilt'),
        rangeDb: num(raw.rangeDb, 'analyzerRange'),
        smoothing: num(raw.smoothing, 'smoothing'),
        peakHold: bool(raw.peakHold, true),
        scale: oneOf(raw.scale, SPECTRUM_SCALES, 'log'),
    }),
    spectrogram: (raw) => {
        const floorDb = num(raw.floorDb, 'floorDb');
        return {
            channel: oneOf(raw.channel, ANALYZER_CHANNELS, 'mono'),
            fftSize: oneOf(raw.fftSize, FFT_SIZES, 4096),
            tilt: num(raw.tilt, 'tilt', 3),
            floorDb,
            ceilingDb: Math.max(num(raw.ceilingDb, 'spectrogramCeilingDb'), floorDb + 12),
            palette: oneOf(raw.palette, SPECTROGRAM_PALETTES, 'magma'),
        };
    },
    stereo: (raw) => ({
        display: oneOf(raw.display, ['lines', 'dots'] as const, 'dots'),
        persistence: num(raw.persistence, 'persistence'),
        autoGain: bool(raw.autoGain, true),
    }),
    loudness: (raw) => ({
        targetLufs: num(raw.targetLufs, 'targetLufs'),
        resets: Math.round(num(raw.resets, 'resets')),
    }),
    reverb: (raw) => ({
        predelayMs: num(raw.predelayMs, 'reverbPredelayMs'),
        size: num(raw.size, 'reverbSize'),
        decayS: num(raw.decayS, 'reverbDecayS'),
        dampingHz: num(raw.dampingHz, 'reverbDampingHz'),
        bassRatio: num(raw.bassRatio, 'reverbBass'),
        diffusion: num(raw.diffusion, 'diffusion'),
        modulation: num(raw.modulation, 'modulation'),
        early: num(raw.early, 'early'),
        width: num(raw.width, 'width'),
        lowCutHz: num(raw.lowCutHz, 'wetLowCut'),
        highCutHz: num(raw.highCutHz, 'wetHighCut'),
        freeze: bool(raw.freeze, false),
        mix: num(raw.mix, 'wetMix'),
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
        };
    },
    chorus: (raw) => ({
        voices: oneOf(raw.voices, CHORUS_VOICES, 2),
        rate: num(raw.rate, 'chorusRate'),
        depth: num(raw.depth, 'chorusDepth'),
        delayMs: num(raw.delayMs, 'chorusDelayMs'),
        feedback: num(raw.feedback, 'signedFeedback'),
        spread: num(raw.spread, 'spread'),
        highCutHz: num(raw.highCutHz, 'wetHighCut'),
        mix: num(raw.mix, 'blendMix'),
    }),
    phaser: (raw) => ({
        mode: oneOf(raw.mode, ['phaser', 'flanger'] as const, 'phaser'),
        rate: num(raw.rate, 'phaserRate'),
        depth: num(raw.depth, 'sweepDepth'),
        feedback: num(raw.feedback, 'phaserFeedback'),
        stereo: num(raw.stereo, 'stereoPhase'),
        stages: oneOf(raw.stages, PHASER_STAGES, 6),
        frequency: num(raw.frequency, 'phaserFrequency'),
        delayMs: num(raw.delayMs, 'flangerDelayMs'),
        lfoShape: oneOf(raw.lfoShape, ['sine', 'triangle'] as const, 'sine'),
        mix: num(raw.mix, 'blendMix'),
    }),
    pitch: (raw) => ({
        mode: oneOf(raw.mode, ['pitch', 'frequency'] as const, 'pitch'),
        semitones: Math.round(num(raw.semitones, 'semitones')),
        cents: Math.round(num(raw.cents, 'cents')),
        shiftHz: num(raw.shiftHz, 'shiftHz'),
        windowMs: num(raw.windowMs, 'windowMs'),
        feedback: num(raw.feedback, 'pitchFeedback'),
        spread: num(raw.spread, 'pitchSpread'),
        mix: num(raw.mix, 'blendMix'),
    }),
    distortion: (raw) => ({
        style: oneOf(raw.style, DISTORTION_STYLES, 'overdrive'),
        driveDb: num(raw.driveDb, 'distDriveDb'),
        bias: num(raw.bias, 'bias'),
        toneHz: num(raw.toneHz, 'distToneHz'),
        lowCutHz: num(raw.lowCutHz, 'distLowCutHz'),
        bits: num(raw.bits, 'bits'),
        downsample: num(raw.downsample, 'downsample'),
        oversampling: oneOf(raw.oversampling, OVERSAMPLING_FACTORS, 2),
        mix: num(raw.mix, 'mix'),
        outputDb: num(raw.outputDb, 'outputDb'),
    }),
    vinyl: (raw) => ({
        mode: oneOf(raw.mode, ['vinyl', 'tape'] as const, 'vinyl'),
        wow: num(raw.wow, 'wow'),
        wowRate: num(raw.wowRate, 'wowRate'),
        flutter: num(raw.flutter, 'flutter'),
        flutterRate: num(raw.flutterRate, 'flutterRate'),
        warp: num(raw.warp, 'warp'),
        warpRate: num(raw.warpRate, 'warpRate'),
        saturation: num(raw.saturation, 'saturation'),
        noise: num(raw.noise, 'noise'),
        crackle: num(raw.crackle, 'crackle'),
        dropoutRate: num(raw.dropoutRate, 'dropoutRate'),
        age: num(raw.age, 'age'),
        width: num(raw.width, 'width'),
        mix: num(raw.mix, 'mix'),
    }),
};

/** A valid `#rrggbb` color as an optional `color` field; anything else is dropped. */
function accentColor(raw: unknown): { color?: string } {
    if (typeof raw !== 'string') {
        return {};
    }
    const color = raw.trim().toLowerCase();
    return ACCENT_COLOR_PATTERN.test(color) ? { color } : {};
}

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
    return EFFECT_TYPES.includes(type as EffectType) ? (type as EffectType) : undefined;
}

export function normalizeEffect(raw: unknown): Effect | undefined {
    const type = isObject(raw) ? effectType(raw.type) : undefined;
    if (!isObject(raw) || type === undefined) {
        return undefined;
    }
    const params = normalizers[type](isObject(raw.params) ? raw.params : {});
    return {
        id: id(raw.id),
        type,
        bypass: bool(raw.bypass, false),
        ...accentColor(raw.color),
        ...(raw.continuous === true && HISTORY_EFFECTS.has(type) ? { continuous: true } : {}),
        params,
    } as Effect;
}

/** Maximum number of effects in the rack, counting those inside parallel branches. */
export const MAX_CHAIN_LENGTH = 16;
export const MAX_PARALLEL_GROUPS = 4;

/** Tracks how many effects and groups may still be added while normalizing a rack. */
class Budget {
    constructor(
        private effects: number,
        private groups: number,
    ) {}

    takeEffects(effects: Effect[]): Effect[] {
        const kept = effects.slice(0, this.effects);
        this.effects -= kept.length;
        return kept;
    }

    takeGroup(): boolean {
        if (this.groups === 0) {
            return false;
        }
        this.groups--;
        return true;
    }
}

function normalizeEffects(raw: unknown): Effect[] {
    return (Array.isArray(raw) ? raw : [])
        .slice(0, MAX_CHAIN_LENGTH)
        .map(normalizeEffect)
        .filter((effect): effect is Effect => effect !== undefined);
}

function normalizeBranch(raw: unknown, budget: Budget): ParallelBranch {
    const branch = isObject(raw) ? raw : {};
    return {
        id: id(branch.id),
        gainDb: num(branch.gainDb, 'branchGainDb'),
        pan: num(branch.pan, 'pan'),
        mute: bool(branch.mute, false),
        solo: bool(branch.solo, false),
        invert: bool(branch.invert, false),
        width: num(branch.width, 'branchWidth'),
        effects: budget.takeEffects(normalizeEffects(branch.effects)),
        ...accentColor(branch.color),
    };
}

/**
 * A band split's crossovers: one fewer than its bands, ascending and at least
 * {@link CROSSOVER_MIN_GAP} apart, or the defaults for that many bands.
 */
function normalizeCrossovers(raw: unknown, bands: number): number[] {
    const values = (Array.isArray(raw) ? raw : [])
        .map((value) => num(value, 'crossover'))
        .sort((a, b) => a - b);
    const spaced = values.every(
        (value, index) => index === 0 || value >= values[index - 1] * CROSSOVER_MIN_GAP,
    );
    return values.length === bands - 1 && spaced ? values : defaultCrossovers(bands);
}

function normalizeGroup(raw: Loose, budget: Budget): ParallelGroup | undefined {
    if (!budget.takeGroup()) {
        return undefined;
    }
    const split = Array.isArray(raw.crossovers);
    const branches = (Array.isArray(raw.branches) ? raw.branches : [])
        .slice(0, split ? MAX_SPLIT_BANDS : MAX_BRANCHES)
        .map((branch) => normalizeBranch(branch, budget));
    const padding = Array.from({ length: Math.max(0, MIN_BRANCHES - branches.length) }, () =>
        createBranch(),
    );
    const all = [...branches, ...padding];
    return {
        id: id(raw.id),
        type: 'parallel',
        bypass: bool(raw.bypass, false),
        ...accentColor(raw.color),
        branches: all,
        ...(split ? { crossovers: normalizeCrossovers(raw.crossovers, all.length) } : {}),
    };
}

function normalizeItem(raw: unknown, budget: Budget): ChainItem | undefined {
    if (isObject(raw) && raw.type === 'parallel') {
        return normalizeGroup(raw, budget);
    }
    const effect = normalizeEffect(raw);
    return effect ? budget.takeEffects([effect])[0] : undefined;
}

/** Gives every effect, group and branch an id that is unique within the rack. */
function withUniqueIds(chain: ChainItem[]): ChainItem[] {
    const seen = new Set<string>();
    const unique = <T extends { id: string }>(item: T): T => {
        const result = seen.has(item.id) ? { ...item, id: createId() } : item;
        seen.add(result.id);
        return result;
    };
    return chain.map((item) =>
        isParallelGroup(item)
            ? unique({
                  ...item,
                  branches: item.branches.map((branch) =>
                      unique({ ...branch, effects: branch.effects.map(unique) }),
                  ),
              })
            : unique(item),
    );
}

/** Validates untrusted rack state from storage, presets or imported files. */
export function normalizeRack(raw: unknown): RackState {
    if (!isObject(raw)) {
        return defaultRack();
    }
    const budget = new Budget(MAX_CHAIN_LENGTH, MAX_PARALLEL_GROUPS);
    const chain = (Array.isArray(raw.chain) ? raw.chain : [])
        .map((item) => normalizeItem(item, budget))
        .filter((item): item is ChainItem => item !== undefined);
    return {
        version: 2,
        bypass: bool(raw.bypass, false),
        inputDb: num(raw.inputDb, 'masterDb'),
        outputDb: num(raw.outputDb, 'masterDb'),
        chain: withUniqueIds(chain),
    };
}
