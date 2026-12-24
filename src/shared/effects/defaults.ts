/** New effects, groups and racks with their default settings. */

import type {
    DelayTap,
    Effect,
    EffectOf,
    EffectParamsMap,
    EffectType,
    EqBand,
    MultibandBand,
    SaturatorBand,
} from './params';
import type { ParallelBranch, ParallelGroup, RackState } from './rack';
import { SPECS } from './specs';
import { defaultCrossovers } from './limits';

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
            sidechainLpHz: 20000,
            outputDb: 0,
        },
        limiter: { inputDb: 0, ceilingDb: -1, releaseMs: 80, lookaheadMs: 3, outputDb: 0 },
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
            sidechainLpHz: 20000,
            outputDb: 0,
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
            outputDb: 0,
        },
        deesser: {
            frequency: 6500,
            thresholdDb: -30,
            rangeDb: 10,
            releaseMs: 60,
            mode: 'split',
            listen: false,
            outputDb: 0,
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
            outputDb: 0,
        },
        leveler: {
            targetLufs: -18,
            fast: false,
            responseS: 4,
            fastResponseMs: 100,
            maxBoostDb: 12,
            maxCutDb: 12,
            gateLufs: -50,
            outputDb: 0,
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
            outputDb: 0,
        },
        delay: {
            taps: [
                defaultDelayTap({ timeMs: 250, pan: -60, frequency: 1200 }),
                defaultDelayTap({ timeMs: 375, pan: 0, frequency: 800, enabled: false }),
                defaultDelayTap({ timeMs: 500, pan: 60, frequency: 2500 }),
            ],
            modulation: 0,
            mix: 30,
            outputDb: 0,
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
            outputDb: 0,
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
            outputDb: 0,
        },
        stereoizer: {
            mode: 'diffuse',
            amount: 50,
            diffusion: 80,
            delayMs: 12,
            bands: 8,
            motion: 0,
            motionRate: 0.15,
            lowCutHz: 150,
            highCutHz: 12000,
            outputDb: 0,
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
            outputDb: 0,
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
            outputDb: 0,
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
                { boostDb: 4, frequency: 130, harmonics: 50, monoBass: false, tighten: true },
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
            tunedEffect('compressor', { detection: 'rms', makeupDb: 2.4 }),
            tunedEffect('limiter', { ceilingDb: -1.5, lookaheadMs: 2 }, '#ffb347'),
            createEffect('utility'),
            tunedEffect('stereo', {}, '#62f08a'),
            tunedEffect(
                'spectrogram',
                { fftSize: 8192, tilt: 2.1, floorDb: -85, ceilingDb: -25 },
                '#9fe870',
            ),
            tunedEffect('loudness', {}, '#62f08a'),
        ],
    };
}
