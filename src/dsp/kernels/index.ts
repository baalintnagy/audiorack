import type { EffectParamsMap, EffectType } from '../../shared/effects';
import { SpectrogramKernel, SpectrumKernel, StereoKernel } from './analyzers';
import { BassBoostKernel } from './bassboost';
import { ChorusKernel } from './chorus';
import { CompressorKernel } from './compressor';
import { DeesserKernel } from './deesser';
import { DelayKernel } from './delay';
import { DenoiserKernel } from './denoiser';
import { DistortionKernel } from './distortion';
import { EqKernel } from './eq';
import { FilterKernel } from './filter';
import { GateKernel } from './gate';
import type { Kernel } from './kernel';
import { LevelerKernel } from './leveler';
import { LimiterKernel } from './limiter';
import { LoudnessKernel } from './loudness';
import { MultibandKernel } from './multiband';
import { PhaserKernel } from './phaser';
import { PitchKernel } from './pitch';
import { ReverbKernel } from './reverb';
import { SaturatorKernel } from './saturator';
import { StereoizerKernel } from './stereoizer';
import { TransientKernel } from './transient';
import { UtilityKernel } from './utility';
import { VinylKernel } from './vinyl';

type KernelFactories = {
    [T in EffectType]: new (sampleRate: number) => Kernel<EffectParamsMap[T]>;
};

const KERNELS: KernelFactories = {
    eq: EqKernel,
    compressor: CompressorKernel,
    limiter: LimiterKernel,
    leveler: LevelerKernel,
    multiband: MultibandKernel,
    saturator: SaturatorKernel,
    gate: GateKernel,
    transient: TransientKernel,
    filter: FilterKernel,
    deesser: DeesserKernel,
    denoiser: DenoiserKernel,
    utility: UtilityKernel,
    bassboost: BassBoostKernel,
    spectrum: SpectrumKernel,
    spectrogram: SpectrogramKernel,
    stereo: StereoKernel,
    loudness: LoudnessKernel,
    reverb: ReverbKernel,
    delay: DelayKernel,
    chorus: ChorusKernel,
    phaser: PhaserKernel,
    stereoizer: StereoizerKernel,
    pitch: PitchKernel,
    distortion: DistortionKernel,
    vinyl: VinylKernel,
};

export function createKernel<T extends EffectType>(type: T, sampleRate: number): Kernel<unknown> {
    const Factory = KERNELS[type] as new (sampleRate: number) => Kernel<unknown>;
    return new Factory(sampleRate);
}

export type { Kernel } from './kernel';
