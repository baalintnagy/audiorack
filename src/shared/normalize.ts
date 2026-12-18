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

/** Reads one stored field, whatever it holds, as a valid value. */
type Reader<V> = (value: unknown) => V;

/** A number within `spec`'s range; `fallback`, or the spec's default, when it is not one. */
function number(spec: SpecKey, fallback?: number): Reader<number> {
    return (value) => num(value, spec, fallback);
}

/** A whole number within `spec`'s range. */
function whole(spec: SpecKey): Reader<number> {
    return (value) => Math.round(num(value, spec));
}

function flag(fallback: boolean): Reader<boolean> {
    return (value) => bool(value, fallback);
}

function choice<T extends string | number>(options: readonly T[], fallback: T): Reader<T> {
    return (value) => oneOf(value, options, fallback);
}

/** How each field of `P` is read: every field, in the order the result lists them. */
type Schema<P> = { [K in keyof P]-?: Reader<P[K]> };

/** Reads the fields of `schema` from a stored object, each with its own reader. */
function readFields<P>(schema: Schema<P>): (raw: Loose) => P {
    const readers = Object.entries(schema) as [string, Reader<unknown>][];
    return (raw) => Object.fromEntries(readers.map(([key, read]) => [key, read(raw[key])])) as P;
}

/** The fields of an object with an optional accent color, apart from the color. */
type Colorless<T> = Omit<T, 'color'>;

function normalizeBand(raw: unknown): EqBand {
    const band = isObject(raw) ? raw : {};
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
    const band = isObject(raw) ? raw : {};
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
    const band = isObject(raw) ? raw : {};
    const base = defaultSaturatorBand();
    return {
        ...readFields<Colorless<SaturatorBand>>({
            style: choice(SATURATION_STYLES, base.style),
            driveDb: number('satDriveDb'),
            dynamics: number('satDynamics'),
            tone: number('satTone'),
            mix: number('mix'),
            levelDb: number('outputDb'),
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
    const tap = isObject(raw) ? raw : {};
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
    }),
    limiter: readFields({
        inputDb: number('inputDb'),
        ceilingDb: number('ceilingDb'),
        releaseMs: number('limiterReleaseMs'),
        lookaheadMs: number('lookaheadMs'),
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
    }),
    deesser: readFields({
        frequency: number('deessFrequency'),
        thresholdDb: number('deessThresholdDb'),
        rangeDb: number('rangeDb'),
        releaseMs: number('deessReleaseMs'),
        mode: choice(['split', 'wide'] as const, 'split'),
        listen: flag(false),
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
    chorus: readFields({
        voices: choice(CHORUS_VOICES, 2),
        rate: number('chorusRate'),
        depth: number('chorusDepth'),
        delayMs: number('chorusDelayMs'),
        feedback: number('signedFeedback'),
        spread: number('spread'),
        highCutHz: number('wetHighCut'),
        mix: number('blendMix'),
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
