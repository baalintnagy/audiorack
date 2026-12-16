import type { FilterParams } from '../../shared/effects';
import {
    BUTTERWORTH_Q,
    Biquad,
    BiquadCascade,
    biquadCoefficients,
    cutFilterCoefficients,
    type BiquadCoefficients,
} from '../biquad';
import { Smoother, dbToGain, ensureCapacity } from '../util';
import type { Kernel } from './kernel';

const UPDATE_INTERVAL = 32;
/** Width of the band around the cutoff whose level the display glows with. */
const WATCH_Q = 4;

/** Layout of the readings produced by {@link FilterKernel}. */
export const FILTER_READINGS = { cutoff: 0, phase: 1, atCutoff: 2 };

export function filterCoefficients(
    p: Pick<FilterParams, 'mode' | 'q' | 'slope'>,
    cutoff: number,
    sampleRate: number,
): BiquadCoefficients[] {
    switch (p.mode) {
        case 'lowpass':
        case 'highpass':
            return cutFilterCoefficients(p.mode, cutoff, p.slope, p.q / BUTTERWORTH_Q, sampleRate);
        case 'bandpass':
        case 'notch': {
            const c = biquadCoefficients(p.mode, cutoff, p.q, 0, sampleRate);
            return Array.from({ length: Math.max(1, Math.round(p.slope / 24)) }, () => c);
        }
    }
}

export function lfoValue(shape: FilterParams['lfoShape'], phase: number): number {
    return shape === 'sine'
        ? Math.sin(2 * Math.PI * phase)
        : 1 - 4 * Math.abs(phase - Math.floor(phase + 0.5));
}

export class FilterKernel implements Kernel<FilterParams> {
    private readonly filter = new BiquadCascade();
    private params?: FilterParams;
    private phase = 0;
    private readonly mix: Smoother;
    private readonly cutoff: Smoother;
    private dryLeft = new Float32Array(128);
    private dryRight = new Float32Array(128);
    private currentCutoff = 1000;
    /** A band-pass at the cutoff on the output, for the level the filter leaves there. */
    private readonly watch = new Biquad();
    private watchEnergy = 0;
    private watchFrames = 0;
    /** Whether the coefficients must be designed again even if the cutoff holds still. */
    private stale = true;

    constructor(private readonly sampleRate: number) {
        this.mix = new Smoother(1, 20, sampleRate);
        this.cutoff = new Smoother(Math.log2(2000), 30, sampleRate / UPDATE_INTERVAL);
    }

    setParams(p: FilterParams) {
        if (!this.params) {
            this.cutoff.jump(Math.log2(p.cutoff));
        }
        this.params = p;
        this.stale = true;
        this.cutoff.set(Math.log2(p.cutoff));
        this.mix.set(p.mix / 100);
    }

    /** Designs the filter for the current cutoff, unless it is already designed for it. */
    private update(p: FilterParams) {
        const modulation = p.lfoDepth > 0 ? lfoValue(p.lfoShape, this.phase) * p.lfoDepth : 0;
        const cutoff = Math.min(Math.max(Math.pow(2, this.cutoff.next() + modulation), 20), 20000);
        if (!this.stale && cutoff === this.currentCutoff) {
            return;
        }
        this.stale = false;
        this.currentCutoff = cutoff;
        this.filter.setCoefficients(filterCoefficients(p, cutoff, this.sampleRate));
        this.watch.setCoefficients(
            biquadCoefficients('bandpass', cutoff, WATCH_Q, 0, this.sampleRate),
        );
    }

    /** Adds the output's energy around the cutoff, from `start` up to `end` (exclusive). */
    private watchOutput(left: Float32Array, right: Float32Array, start: number, end: number) {
        let energy = 0;
        for (let i = start; i < end; i++) {
            const band = this.watch.tick((left[i] + right[i]) * 0.5, 0);
            energy += band * band;
        }
        this.watchEnergy += energy;
        this.watchFrames += end - start;
    }

    process(left: Float32Array, right: Float32Array, frames: number) {
        const p = this.params;
        if (!p) {
            return;
        }
        // Fully wet, the dry signal is not needed.
        const wet = this.mix.settled && this.mix.value === 1;
        if (!wet) {
            this.dryLeft = ensureCapacity(this.dryLeft, frames);
            this.dryRight = ensureCapacity(this.dryRight, frames);
            this.dryLeft.set(left.subarray(0, frames));
            this.dryRight.set(right.subarray(0, frames));
        }
        if (p.driveDb > 0) {
            const drive = dbToGain(p.driveDb);
            const driveMakeup = 1 / Math.sqrt(drive);
            for (let i = 0; i < frames; i++) {
                left[i] = Math.tanh(left[i] * drive) * driveMakeup;
                right[i] = Math.tanh(right[i] * drive) * driveMakeup;
            }
        }
        const increment = p.lfoRate / this.sampleRate;
        for (let start = 0; start < frames; start += UPDATE_INTERVAL) {
            const end = Math.min(frames, start + UPDATE_INTERVAL);
            this.update(p);
            this.phase = (this.phase + increment * (end - start)) % 1;
            this.filter.process(left, end, 0, start);
            this.filter.process(right, end, 1, start);
        }
        if (!wet) {
            for (let i = 0; i < frames; i++) {
                const mix = this.mix.next();
                left[i] = left[i] * mix + this.dryLeft[i] * (1 - mix);
                right[i] = right[i] * mix + this.dryRight[i] * (1 - mix);
            }
        }
        this.watchOutput(left, right, 0, frames);
    }

    reset() {
        this.filter.reset();
        this.watch.reset();
        this.watchEnergy = 0;
        this.watchFrames = 0;
    }

    /**
     * The current modulated cutoff, the LFO's phase (0 to 1) and the output's RMS level around
     * the cutoff since the previous call, for the editor display; see {@link FILTER_READINGS}.
     */
    takeMeters() {
        const atCutoff = this.watchFrames > 0 ? Math.sqrt(this.watchEnergy / this.watchFrames) : 0;
        this.watchEnergy = 0;
        this.watchFrames = 0;
        return [this.currentCutoff, this.phase, Math.round(atCutoff * 10000) / 10000];
    }
}
