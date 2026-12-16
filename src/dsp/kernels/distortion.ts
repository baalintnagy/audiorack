import type { DistortionParams, DistortionStyle } from '../../shared/effects';
import {
    BiquadCascade,
    BUTTERWORTH_Q,
    biquadCoefficients,
    type BiquadCoefficients,
} from '../biquad';
import { StereoDelay } from '../delay';
import { MAX_OVERSAMPLING_LATENCY, Oversampler } from '../oversampling';
import { Smoother, dbToGain, ensureCapacity, gainToDb } from '../util';
import type { Kernel } from './kernel';

/** Center and boost of the overdrive's mid hump before the curve, like a classic pedal's. */
const MID_HUMP_HZ = 720;
const MID_HUMP_DB = 6;
/** Typical program level; the makeup gain keeps a signal at this peak about as loud. */
const REFERENCE_LEVEL = 0.25;

/** The transfer curve of a style, for a driven input with the bias already added. */
function shape(style: DistortionStyle, x: number): number {
    switch (style) {
        case 'overdrive':
            // Softer on the negative side: asymmetric, with even harmonics.
            return x >= 0 ? Math.tanh(x) : Math.tanh(0.7 * x) / 0.7;
        case 'distortion':
            return x >= 1 ? 1 : x <= -1 ? -1 : 1.5 * x - 0.5 * x * x * x;
        case 'fuzz':
            return x >= 0 ? 1 - Math.exp(-3 * x) : -0.8 * (1 - Math.exp(2.5 * x));
        case 'crush':
            return Math.tanh(x);
    }
}

/**
 * The curve as heard: driven, offset by the bias and with the offset's own output taken away,
 * so silence stays silent. `x` is the input before the drive.
 */
export function distort(style: DistortionStyle, x: number, drive: number, bias: number): number {
    const offset = (bias / 100) * 0.5;
    return shape(style, x * drive + offset) - shape(style, offset);
}

/** Gain after the curve that keeps a signal at the reference level about as loud. */
export function distortionMakeup(drive: number): number {
    return REFERENCE_LEVEL / Math.tanh(drive * REFERENCE_LEVEL);
}

/** The filters before the curve: the low cut, and the overdrive's mid hump. */
export function preFilterCoefficients(
    p: Pick<DistortionParams, 'style' | 'lowCutHz'>,
    sampleRate: number,
): BiquadCoefficients[] {
    const lowCut = biquadCoefficients('highpass', p.lowCutHz, BUTTERWORTH_Q, 0, sampleRate);
    return p.style === 'overdrive'
        ? [lowCut, biquadCoefficients('peaking', MID_HUMP_HZ, 0.7, MID_HUMP_DB, sampleRate)]
        : [lowCut];
}

/** The tone filter after the curve. */
export function toneCoefficients(toneHz: number, sampleRate: number): BiquadCoefficients[] {
    return [biquadCoefficients('lowpass', toneHz, BUTTERWORTH_Q, 0, sampleRate)];
}

/**
 * Distortion: a low cut (and for overdrive a mid hump) into one of four curves, driven and
 * biased, then a tone filter. The curve runs oversampled against aliasing, except the bit
 * crusher, whose aliasing is the point: it holds samples and quantizes them at the base rate.
 * The latency is that of the highest oversampling, whatever is chosen, so changing it never
 * shifts the signal in time; the dry signal is delayed to match for the mix.
 */
export class DistortionKernel implements Kernel<DistortionParams> {
    readonly latency = MAX_OVERSAMPLING_LATENCY;
    private readonly oversampler = new Oversampler();
    private readonly pre = new BiquadCascade();
    private readonly tone = new BiquadCascade();
    private readonly alignment = new StereoDelay();
    private readonly dryDelay = new StereoDelay();
    private readonly drive: Smoother;
    private readonly makeup: Smoother;
    private readonly mix: Smoother;
    private readonly dcIn = [0, 0];
    private readonly dcOut = [0, 0];
    private readonly held = [0, 0];
    private dcCoefficient: number;
    private holdCounter = 0;
    private dryLeft = new Float32Array(128);
    private dryRight = new Float32Array(128);
    private params?: DistortionParams;
    private peak = 0;

    constructor(private readonly sampleRate: number) {
        this.drive = new Smoother(1, 20, sampleRate);
        this.makeup = new Smoother(1, 20, sampleRate);
        this.mix = new Smoother(1, 20, sampleRate);
        this.dcCoefficient = Math.exp((-2 * Math.PI * 10) / sampleRate);
        this.dryDelay.setDelay(this.latency);
    }

    setParams(p: DistortionParams) {
        const factor = p.style === 'crush' ? 1 : p.oversampling;
        this.oversampler.setFactor(factor);
        this.alignment.setDelay(this.latency - this.oversampler.latency);
        this.pre.setCoefficients(preFilterCoefficients(p, this.sampleRate));
        this.tone.setCoefficients(toneCoefficients(p.toneHz, this.sampleRate));
        const drive = dbToGain(p.driveDb);
        this.drive.set(drive);
        this.makeup.set(distortionMakeup(drive) * dbToGain(p.outputDb));
        this.mix.set(p.mix / 100);
        this.params = p;
    }

    process(left: Float32Array, right: Float32Array, frames: number) {
        const p = this.params;
        if (!p) {
            return;
        }
        this.dryLeft = ensureCapacity(this.dryLeft, frames);
        this.dryRight = ensureCapacity(this.dryRight, frames);
        this.dryLeft.set(left.subarray(0, frames));
        this.dryRight.set(right.subarray(0, frames));
        this.dryDelay.process(this.dryLeft, this.dryRight, frames);
        this.pre.process(left, frames, 0);
        this.pre.process(right, frames, 1);
        const factor = this.oversampler.factor;
        // The drive is ramped at the base rate and held across a sample's oversampled values.
        const driveStart = this.drive.value;
        for (let i = 0; i < frames; i++) {
            this.drive.next();
        }
        const driveEnd = this.drive.value;
        const style = p.style;
        const offset = (p.bias / 100) * 0.5;
        const rest = shape(style, offset);
        const count = frames * factor;
        let peak = this.peak;
        for (let channel = 0; channel < 2; channel++) {
            const buffer = channel === 0 ? left : right;
            const high = this.oversampler.up(buffer, frames, channel);
            for (let i = 0; i < count; i++) {
                const drive = driveStart + ((driveEnd - driveStart) * i) / count;
                const driven = high[i] * drive;
                peak = Math.max(peak, Math.abs(driven));
                high[i] = shape(style, driven + offset) - rest;
            }
            this.oversampler.down(high, buffer, frames, channel);
        }
        this.peak = peak;
        if (style === 'crush') {
            this.crush(left, right, frames, p);
        }
        this.alignment.process(left, right, frames);
        this.tone.process(left, frames, 0);
        this.tone.process(right, frames, 1);
        const dc = this.dcCoefficient;
        for (let i = 0; i < frames; i++) {
            const makeup = this.makeup.next();
            const mix = this.mix.next();
            // One-pole DC blocker: the bias leaves an offset that would eat headroom.
            const l = left[i];
            const r = right[i];
            this.dcOut[0] = l - this.dcIn[0] + dc * this.dcOut[0];
            this.dcOut[1] = r - this.dcIn[1] + dc * this.dcOut[1];
            this.dcIn[0] = l;
            this.dcIn[1] = r;
            left[i] = this.dryLeft[i] + mix * (this.dcOut[0] * makeup - this.dryLeft[i]);
            right[i] = this.dryRight[i] + mix * (this.dcOut[1] * makeup - this.dryRight[i]);
        }
        for (let channel = 0; channel < 2; channel++) {
            const value = this.dcOut[channel];
            if (!Number.isFinite(value) || Math.abs(value) < 1e-20) {
                this.dcOut[channel] = 0;
            }
        }
    }

    /** Sample-and-hold at a fraction of the rate, then quantization to the bit depth. */
    private crush(left: Float32Array, right: Float32Array, frames: number, p: DistortionParams) {
        const levels = Math.pow(2, p.bits - 1);
        let counter = this.holdCounter;
        for (let i = 0; i < frames; i++) {
            counter += 1;
            if (counter >= p.downsample) {
                counter -= p.downsample;
                this.held[0] = Math.round(left[i] * levels) / levels;
                this.held[1] = Math.round(right[i] * levels) / levels;
            }
            left[i] = this.held[0];
            right[i] = this.held[1];
        }
        this.holdCounter = counter;
    }

    reset() {
        this.oversampler.reset();
        this.pre.reset();
        this.tone.reset();
        this.alignment.reset();
        this.dryDelay.reset();
        this.dcIn.fill(0);
        this.dcOut.fill(0);
        this.held.fill(0);
        this.peak = 0;
    }

    /** Peak level driven into the curve in dB, for the display. */
    takeMeters() {
        const peak = gainToDb(this.peak);
        this.peak = 0;
        return [Math.round(peak * 10) / 10];
    }
}
