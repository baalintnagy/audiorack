import type { StereoizerParams } from '../../shared/effects';
import {
    Biquad,
    BUTTERWORTH_Q,
    BiquadCascade,
    type BiquadCoefficients,
    biquadCoefficients,
    biquadResponse,
} from '../biquad';
import { DelayLine } from '../delay';
import { Diffuser } from '../diffuser';
import { ensureCapacity, roundTo, Smoother } from '../util';
import { STEREO_BANDS, STEREO_BAND_FIELDS, STEREO_FIELDS, StereoKernel } from './analyzers';
import type { Kernel } from './kernel';

const MAX_DELAY_MS = 35;
/**
 * Delay before the all-passes. Their first output is a scaled copy of the input, which would
 * pull the image to one side if it arrived together with the input.
 */
const DIFFUSE_PREDELAY_MS = 2;
/** Delays of the all-passes, without common factors so their echoes do not pile up. */
const DIFFUSE_DELAYS_MS = [1.3, 2.9, 5.3, 8.9];
/** All-pass coefficient at full diffusion; higher ones would ring like a small room. */
const MAX_DIFFUSION = 0.7;
/** Centers of the lowest and the highest band. */
const BANDS_FROM_HZ = 150;
const BANDS_TO_HZ = 10000;
/** The furthest the movement carries a delay either way: a full turn of the phase at 1 kHz. */
const MOVE_MS = 1;
/** The same for the bands, as a share of the distance from one band to the next. */
const MOVE_BANDS = 0.75;
/** Samples between retunings of the bands while they move. */
const RETUNE_SAMPLES = 64;
/** The reading after those of the stereo image: where the movement is, from -1 to 1. */
export const STEREOIZER_MOVEMENT = STEREO_FIELDS.bands + STEREO_BANDS * STEREO_BAND_FIELDS.size;
/** How long the generated side takes to fade out, and in again, around a change of its source. */
const SWAP_MS = 10;
/** How long a new source runs unheard first: its delays start empty, and would click in. */
const SETTLE_MS = MAX_DELAY_MS + MOVE_MS + 5;

function milliseconds(ms: number, sampleRate: number): number {
    return Math.round((ms * sampleRate) / 1000);
}

function diffusionCoefficient(diffusion: number): number {
    return (diffusion / 100) * MAX_DIFFUSION;
}

/**
 * The LFO, from -1 to 1, after a number of cycles: two sines whose rates have no common period,
 * so the image wanders without a cycle the ear could follow.
 */
export function stereoizerDrift(cycles: number): number {
    const slower = (Math.sqrt(5) - 1) / 2;
    return 0.6 * Math.sin(2 * Math.PI * cycles) + 0.4 * Math.sin(2 * Math.PI * cycles * slower);
}

/** How many samples full movement carries a delay either way; short delays move less. */
function delayTravel(delay: number, sampleRate: number): number {
    return Math.min((MOVE_MS * sampleRate) / 1000, delay / 2);
}

/** Centers of the bands, which lean left and right in turn from the lowest up. */
export function stereoizerBandCenters(bands: number): number[] {
    const ratio = Math.pow(BANDS_TO_HZ / BANDS_FROM_HZ, 1 / (bands - 1));
    return Array.from({ length: bands }, (_, index) => BANDS_FROM_HZ * Math.pow(ratio, index));
}

/**
 * Band passes that cross their neighbors at -3 dB. `movement`, from -1 to 1, moves them all up
 * or down together.
 */
function bandCoefficients(bands: number, sampleRate: number, movement = 0): BiquadCoefficients[] {
    const centers = stereoizerBandCenters(bands);
    const ratio = centers[1] / centers[0];
    const q = Math.sqrt(ratio) / (ratio - 1);
    const shift = Math.pow(ratio, movement * MOVE_BANDS);
    return centers.map((center) =>
        biquadCoefficients('bandpass', center * shift, q, 0, sampleRate),
    );
}

/** The low and high cut of the generated side. */
function cutCoefficients(
    p: Pick<StereoizerParams, 'lowCutHz' | 'highCutHz'>,
    sampleRate: number,
): BiquadCoefficients[] {
    return [
        biquadCoefficients('highpass', p.lowCutHz, BUTTERWORTH_Q, 0, sampleRate),
        biquadCoefficients('lowpass', p.highCutHz, BUTTERWORTH_Q, 0, sampleRate),
    ];
}

type Complex = [re: number, im: number];

function multiply([a, b]: Complex, [c, d]: Complex): Complex {
    return [a * c - b * d, a * d + b * c];
}

/** The response of a delay of `samples` at angular frequency `w`. */
function delayResponse(samples: number, w: number): Complex {
    return [Math.cos(w * samples), -Math.sin(w * samples)];
}

/** The response of a {@link Diffuser}: (z⁻ᵈ - g) / (1 - g z⁻ᵈ). */
function diffuserResponse(delay: number, g: number, w: number): Complex {
    const [re, im] = delayResponse(delay, w);
    const denominatorRe = 1 - g * re;
    const denominatorIm = -g * im;
    const power = denominatorRe * denominatorRe + denominatorIm * denominatorIm;
    return multiply([re - g, im], [denominatorRe / power, -denominatorIm / power]);
}

/** A response at one frequency, by the movement from -1 to 1. */
type MovingResponse = (movement: number) => Complex;

/** The response from the mid to the unfiltered side, at full amount, of the mode. */
function sourceResponse(p: StereoizerParams, sampleRate: number): (w: number) => MovingResponse {
    const movingDelay = (delay: number) => {
        const travel = delayTravel(delay, sampleRate);
        return (w: number, movement: number) => delayResponse(delay + movement * travel, w);
    };
    switch (p.mode) {
        case 'diffuse': {
            const g = diffusionCoefficient(p.diffusion);
            const delays = DIFFUSE_DELAYS_MS.map((ms) => milliseconds(ms, sampleRate));
            const predelay = movingDelay(milliseconds(DIFFUSE_PREDELAY_MS, sampleRate));
            return (w) => {
                const smear = delays.reduce<Complex>(
                    (response, delay) => multiply(response, diffuserResponse(delay, g, w)),
                    [1, 0],
                );
                return (movement) => multiply(smear, predelay(w, movement));
            };
        }
        case 'delay': {
            const delay = movingDelay((p.delayMs * sampleRate) / 1000);
            return (w) => (movement) => delay(w, movement);
        }
        case 'bands': {
            // Tuned once for each movement, for all the frequencies read at it.
            let tunedTo = 0;
            let bands = bandCoefficients(p.bands, sampleRate);
            return (w) => {
                const cos = Math.cos(w);
                const sin = Math.sin(w);
                return (movement) => {
                    if (movement !== tunedTo) {
                        tunedTo = movement;
                        bands = bandCoefficients(p.bands, sampleRate, movement);
                    }
                    let re = 0;
                    let im = 0;
                    for (let band = 0; band < bands.length; band++) {
                        const [bandRe, bandIm] = biquadResponse(bands[band], cos, sin);
                        re += band % 2 === 0 ? bandRe : -bandRe;
                        im += band % 2 === 0 ? bandIm : -bandIm;
                    }
                    return [re, im];
                };
            };
        }
    }
}

/**
 * The complex response from the mid to the generated side, by frequency and then by movement,
 * so what the movement leaves alone is worked out only once.
 */
export function stereoizerSide(
    p: StereoizerParams,
    sampleRate: number,
): (frequency: number) => MovingResponse {
    const sourceAt = sourceResponse(p, sampleRate);
    const cuts = cutCoefficients(p, sampleRate);
    return (frequency) => {
        const w = (2 * Math.PI * frequency) / sampleRate;
        const cos = Math.cos(w);
        const sin = Math.sin(w);
        const source = sourceAt(w);
        const level = cuts.reduce<Complex>(
            (response, cut) => multiply(response, biquadResponse(cut, cos, sin)),
            [p.amount / 100, 0],
        );
        return (movement) => multiply(source(movement), level);
    };
}

/** Width of the smoothing of {@link stereoizerCurves} to either side, in octaves. */
const SMOOTHING_OCTAVES = 1 / 8;
/** The delays comb the highs densely; the bands are smooth, so a few points do. */
const SMOOTHING_POINTS = { diffuse: 48, delay: 48, bands: 8 };

/** Levels in dB at each frequency of the display; see {@link stereoizerCurves}. */
export interface StereoizerCurves {
    left: Float32Array;
    right: Float32Array;
    side: Float32Array;
}

/**
 * What each channel gains from a mono input at `frequencies`, and how loud the generated side is
 * against it, in dB, for the display; by movement, so they can be drawn moving. They are smoothed
 * over a fraction of an octave, as hearing does, so the dense combs of the highs show as the even
 * level they sound like.
 */
export function stereoizerCurves(
    p: StereoizerParams,
    frequencies: Float32Array,
    sampleRate: number,
): (movement: number) => StereoizerCurves {
    const response = stereoizerSide(p, sampleRate);
    const points = Array.from({ length: SMOOTHING_POINTS[p.mode] }, (_, point) => {
        const at = ((point + 0.5) / SMOOTHING_POINTS[p.mode]) * 2 - 1;
        return { ratio: Math.pow(2, at * SMOOTHING_OCTAVES), weight: 1 + Math.cos(Math.PI * at) };
    });
    const total = points.reduce((sum, { weight }) => sum + weight, 0);
    const responses = Array.from(frequencies, (frequency) =>
        points.map(({ ratio }) => response(frequency * ratio)),
    );
    const toDb = (power: number) => 10 * Math.log10(Math.max(power / total, 1e-6));
    const curvesAt = (movement: number): StereoizerCurves => {
        const left = new Float32Array(frequencies.length);
        const right = new Float32Array(frequencies.length);
        const side = new Float32Array(frequencies.length);
        responses.forEach((around, index) => {
            let leftPower = 0;
            let rightPower = 0;
            let sidePower = 0;
            around.forEach((responseAt, point) => {
                const [re, im] = responseAt(movement);
                const { weight } = points[point];
                leftPower += weight * ((1 + re) * (1 + re) + im * im);
                rightPower += weight * ((1 - re) * (1 - re) + im * im);
                sidePower += weight * (re * re + im * im);
            });
            left[index] = toDb(leftPower);
            right[index] = toDb(rightPower);
            side[index] = toDb(sidePower);
        });
        return { left, right, side };
    };
    let latest: { movement: number; curves: StereoizerCurves } | undefined;
    return (movement) => {
        if (latest?.movement !== movement) {
            latest = { movement, curves: curvesAt(movement) };
        }
        return latest.curves;
    };
}

/** What the side is made with: a change of it cannot be smoothed, only faded around. */
type Source = Pick<StereoizerParams, 'mode' | 'bands'>;

function sameSource(a: Source, b: Source): boolean {
    return a.mode === b.mode && (a.mode !== 'bands' || a.bands === b.bands);
}

/**
 * Invents stereo for mono sound: makes a side signal from the mid, adds it to the left channel
 * and subtracts it from the right. The two cancel in the mono sum, which therefore stays exactly
 * as it was, and the stereo already in the input is kept.
 *
 * The side is the mid through all-passes that smear its phase (`diffuse`), delayed (`delay`), or
 * split into bands of alternating sign that lean left and right in turn (`bands`). A slow LFO can
 * move the delays or the bands, so the image drifts.
 */
export class StereoizerKernel implements Kernel<StereoizerParams> {
    private readonly predelay: DelayLine;
    private readonly diffusers: Diffuser[];
    private readonly line: DelayLine;
    private readonly bandFilters: Biquad[] = [];
    private readonly cuts = new BiquadCascade();
    private readonly amount: Smoother;
    private readonly diffusion: Smoother;
    private readonly delay: Smoother;
    private readonly motion: Smoother;
    /** How far the LFO has come, in cycles, and its value there. */
    private cycles = 0;
    private drift = 0;
    /** The movement the bands are tuned to. */
    private tunedTo = 0;
    /** Measures the output for the image by frequency. */
    private readonly image: StereoKernel;
    private readonly fadeStep: number;
    private side = new Float32Array(128);
    private params?: StereoizerParams;
    /** The source playing, until the fade reaches silence and the one in `params` takes over. */
    private source?: Source;
    private fade = 0;
    /** Samples left until a new source has settled and may fade in. */
    private settling = 0;

    constructor(private readonly sampleRate: number) {
        this.predelay = new DelayLine(milliseconds(DIFFUSE_PREDELAY_MS + MOVE_MS, sampleRate));
        this.diffusers = DIFFUSE_DELAYS_MS.map((ms) => {
            const delay = milliseconds(ms, sampleRate);
            const diffuser = new Diffuser(delay);
            diffuser.delay = delay;
            return diffuser;
        });
        this.line = new DelayLine(((MAX_DELAY_MS + MOVE_MS) * sampleRate) / 1000);
        this.amount = new Smoother(0.5, 20, sampleRate);
        this.diffusion = new Smoother(0.5, 20, sampleRate);
        this.delay = new Smoother(12, 60, sampleRate);
        this.motion = new Smoother(0, 60, sampleRate);
        this.image = new StereoKernel(sampleRate);
        this.fadeStep = 1000 / (SWAP_MS * sampleRate);
    }

    setParams(p: StereoizerParams) {
        this.params = p;
        this.amount.set(p.amount / 100);
        this.diffusion.set(diffusionCoefficient(p.diffusion));
        this.delay.set((p.delayMs * this.sampleRate) / 1000);
        this.motion.set(p.motion / 100);
        this.cuts.setCoefficients(cutCoefficients(p, this.sampleRate));
        if (!this.source) {
            this.startSource(p);
        }
    }

    process(left: Float32Array, right: Float32Array, frames: number) {
        const p = this.params;
        if (!p || !this.source) {
            return;
        }
        if (this.fade === 0 && !sameSource(this.source, p)) {
            this.startSource(p);
        }

        this.side = ensureCapacity(this.side, frames);
        const side = this.side;
        for (let i = 0; i < frames; i++) {
            side[i] = (left[i] + right[i]) * 0.5;
        }
        const driftFrom = this.drift;
        this.cycles += (p.motionRate * frames) / this.sampleRate;
        this.drift = stereoizerDrift(this.cycles);
        this.generate(this.source, side, frames, driftFrom, (this.drift - driftFrom) / frames);
        this.cuts.process(side, frames, 0);

        const step = sameSource(this.source, p) ? this.fadeStep : -this.fadeStep;
        const settled = this.settling;
        let fade = this.fade;
        for (let i = 0; i < frames; i++) {
            if (i >= settled) {
                fade = Math.min(1, Math.max(0, fade + step));
            }
            const value = side[i] * this.amount.next() * fade;
            left[i] += value;
            right[i] -= value;
        }
        this.fade = fade;
        this.settling = Math.max(0, settled - frames);
        this.image.process(left, right, frames);
    }

    /**
     * Turns the mid in `buffer` into the side, in place, while the LFO runs on from `drift` by
     * `step` a sample.
     */
    private generate(
        { mode, bands }: Source,
        buffer: Float32Array,
        frames: number,
        drift: number,
        step: number,
    ) {
        switch (mode) {
            case 'diffuse':
                this.diffuse(buffer, frames, drift, step);
                break;
            case 'delay':
                for (let i = 0; i < frames; i++) {
                    const delay = this.delay.next();
                    const movement = this.motion.next() * (drift + step * i);
                    const x = buffer[i];
                    buffer[i] = this.line.read(
                        delay + movement * delayTravel(delay, this.sampleRate),
                    );
                    this.line.write(x);
                }
                break;
            case 'bands':
                this.alternateBands(bands, buffer, frames, drift, step);
                break;
        }
    }

    private diffuse(buffer: Float32Array, frames: number, drift: number, step: number) {
        const predelay = milliseconds(DIFFUSE_PREDELAY_MS, this.sampleRate);
        const travel = delayTravel(predelay, this.sampleRate);
        const [first, second, third, fourth] = this.diffusers;
        for (let i = 0; i < frames; i++) {
            const g = this.diffusion.next();
            const movement = this.motion.next() * (drift + step * i);
            const x = this.predelay.read(predelay + movement * travel);
            this.predelay.write(buffer[i]);
            buffer[i] = fourth.tick(third.tick(second.tick(first.tick(x, g), g), g), g);
        }
    }

    private alternateBands(
        bands: number,
        buffer: Float32Array,
        frames: number,
        drift: number,
        step: number,
    ) {
        const filters = this.bandFilters;
        for (let i = 0; i < frames; i++) {
            const movement = this.motion.next() * (drift + step * i);
            if (i % RETUNE_SAMPLES === 0 && movement !== this.tunedTo) {
                this.tuneBands(bands, movement);
            }
            const x = buffer[i];
            let sum = 0;
            for (let band = 0; band < filters.length; band++) {
                const y = filters[band].tick(x, 0);
                sum += band % 2 === 0 ? y : -y;
            }
            buffer[i] = sum;
        }
    }

    private tuneBands(bands: number, movement: number) {
        this.tunedTo = movement;
        bandCoefficients(bands, this.sampleRate, movement).forEach((coefficients, index) =>
            this.bandFilters[index].setCoefficients(coefficients),
        );
    }

    private startSource({ mode, bands }: Source) {
        this.source = { mode, bands };
        this.fade = 0;
        this.settling = milliseconds(SETTLE_MS, this.sampleRate);
        this.resetSource();
        this.bandFilters.length = 0;
        if (mode === 'bands') {
            for (let band = 0; band < bands; band++) {
                this.bandFilters.push(new Biquad());
            }
            this.tuneBands(bands, this.motion.value * this.drift);
        }
    }

    private resetSource() {
        this.predelay.reset();
        this.diffusers.forEach((diffuser) => diffuser.reset());
        this.line.reset();
        this.bandFilters.forEach((filter) => filter.reset());
        this.cuts.reset();
    }

    reset() {
        this.resetSource();
        this.image.reset();
    }

    /**
     * The stereo statistics of the output, laid out as `STEREO_FIELDS`, and the movement; see
     * {@link STEREOIZER_MOVEMENT}.
     */
    takeMeters() {
        return [...this.image.takeMeters(), roundTo(this.motion.value * this.drift, 4)];
    }
}
