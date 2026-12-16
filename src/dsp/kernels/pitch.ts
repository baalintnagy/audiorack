import type { PitchParams } from '../../shared/effects';
import { DelayLine, MIN_FRACTIONAL_DELAY } from '../delay';
import { Phasor } from '../phasor';
import { Smoother } from '../util';
import type { Kernel } from './kernel';

const MAX_WINDOW_MS = 100;
/** Detune between the channels at full spread, in cents either way. */
const SPREAD_CENTS = 25;

/**
 * Coefficients of Olli Niemitalo's Hilbert transformer: two chains of all-passes in z^-2 whose
 * outputs, the second delayed by a sample, stay 90° apart from about 15 Hz to 20 kHz at 44.1 kHz.
 */
const HILBERT_A = [0.6923878, 0.9360654322959, 0.988229522686, 0.9987488452737].map((c) => c * c);
const HILBERT_B = [0.4021921162426, 0.856171088242, 0.9722909545651, 0.9952884791278].map(
    (c) => c * c,
);

/** Transposition of the pitch shifter as a frequency ratio. */
export function pitchRatio(p: Pick<PitchParams, 'semitones' | 'cents'>): number {
    return Math.pow(2, (p.semitones + p.cents / 100) / 12);
}

/** Where a partial at `frequency` ends up, for the display (the left channel's shift). */
export function shiftedFrequency(p: PitchParams, frequency: number): number {
    return p.mode === 'pitch' ? frequency * pitchRatio(p) : frequency + p.shiftHz;
}

/** One chain of the Hilbert transformer: four all-passes y = c (x + y[n-2]) - x[n-2]. */
class AllpassChain {
    private readonly state = new Float64Array(16);

    constructor(private readonly coefficients: number[]) {}

    tick(input: number): number {
        const state = this.state;
        let x = input;
        for (let s = 0; s < 4; s++) {
            const base = s * 4;
            const y = this.coefficients[s] * (x + state[base + 3]) - state[base + 1];
            state[base + 1] = state[base];
            state[base] = x;
            state[base + 3] = state[base + 2];
            state[base + 2] = y;
            x = y;
        }
        return x;
    }

    reset() {
        this.state.fill(0);
    }

    /** Recovers from anything non-finite and flushes denormals; called once per block. */
    flush() {
        const state = this.state;
        for (let index = 0; index < state.length; index++) {
            if (!Number.isFinite(state[index]) || Math.abs(state[index]) < 1e-20) {
                state[index] = 0;
            }
        }
    }
}

/** A frequency shifter for one channel: single-sideband modulation of the analytic signal. */
class FrequencyShifter {
    private readonly inPhase = new AllpassChain(HILBERT_A);
    private readonly quadrature = new AllpassChain(HILBERT_B);
    private delayed = 0;
    private readonly carrier = new Phasor();
    private phase = 0;

    /** Sets the shift for the coming block, of `frames` samples, in cycles per sample. */
    start(step: number, frames: number) {
        this.carrier.start(this.phase, step);
        const phase = this.phase + step * frames;
        this.phase = phase - Math.floor(phase);
    }

    tick(x: number): number {
        const i = this.inPhase.tick(x);
        const q = this.delayed;
        this.delayed = this.quadrature.tick(x);
        const carrier = this.carrier;
        carrier.advance();
        return i * carrier.cos + q * carrier.sin;
    }

    reset() {
        this.inPhase.reset();
        this.quadrature.reset();
        this.delayed = 0;
    }

    flush() {
        this.inPhase.flush();
        this.quadrature.flush();
    }
}

/**
 * A granular pitch shifter for one channel: two read heads sweep a delay line at the rate that
 * transposes, half a window apart, each faded in and out with a sine-squared window so their
 * sum stays constant while one of them jumps back.
 */
class GrainShifter {
    readonly line: DelayLine;
    private phase = 0;

    constructor(maxDelay: number) {
        this.line = new DelayLine(maxDelay);
    }

    read(ratio: number, window: number): number {
        this.phase += (1 - ratio) / window;
        this.phase -= Math.floor(this.phase);
        const second = (this.phase + 0.5) % 1;
        // Half a window apart, the second head's sin² window is the first's cos²: 1 − sin².
        const sine = Math.sin(Math.PI * this.phase);
        const fade = sine * sine;
        return (
            this.line.read(MIN_FRACTIONAL_DELAY + this.phase * window) * fade +
            this.line.read(MIN_FRACTIONAL_DELAY + second * window) * (1 - fade)
        );
    }

    reset() {
        this.line.reset();
        this.phase = 0;
    }
}

/**
 * Pitch and frequency shifter. Pitch mode transposes with two crossfaded grains per channel;
 * frequency mode moves every partial by the same number of hertz with a Hilbert transformer.
 * Spread detunes the channels apart, or mirrors the right channel's shift. Feedback sends the
 * shifted signal around again, for rising or falling spirals.
 */
export class PitchKernel implements Kernel<PitchParams> {
    private readonly grains: GrainShifter[];
    private readonly shifters = [new FrequencyShifter(), new FrequencyShifter()];
    private readonly last = [0, 0];
    private readonly mix: Smoother;
    private readonly window: Smoother;
    private params?: PitchParams;

    constructor(private readonly sampleRate: number) {
        const maxDelay = (MAX_WINDOW_MS * sampleRate) / 1000 + 8;
        this.grains = [0, 1].map(() => new GrainShifter(maxDelay));
        this.mix = new Smoother(0.5, 20, sampleRate);
        this.window = new Smoother(40, 50, sampleRate);
    }

    setParams(p: PitchParams) {
        if (this.params && this.params.mode !== p.mode) {
            this.reset();
        }
        this.params = p;
        this.mix.set(p.mix / 100);
        this.window.set(p.windowMs);
    }

    process(left: Float32Array, right: Float32Array, frames: number) {
        const p = this.params;
        if (!p) {
            return;
        }
        const feedback = p.feedback / 100;
        const ms = this.sampleRate / 1000;
        if (p.mode === 'pitch') {
            const ratio = pitchRatio(p);
            const detune = Math.pow(2, ((p.spread / 100) * SPREAD_CENTS) / 1200);
            const ratioLeft = ratio / detune;
            const ratioRight = ratio * detune;
            for (let i = 0; i < frames; i++) {
                const mix = this.mix.next();
                const window = this.window.next() * ms;
                for (let channel = 0; channel < 2; channel++) {
                    const buffer = channel === 0 ? left : right;
                    const dry = buffer[i];
                    const grains = this.grains[channel];
                    const wet = grains.read(channel === 0 ? ratioLeft : ratioRight, window);
                    grains.line.write(dry + Math.tanh(wet * feedback));
                    buffer[i] = dry * (1 - mix) + wet * mix;
                }
            }
            return;
        }
        const step = p.shiftHz / this.sampleRate;
        const stepRight = step * (1 - (2 * p.spread) / 100);
        this.shifters[0].start(step, frames);
        this.shifters[1].start(stepRight, frames);
        for (let i = 0; i < frames; i++) {
            const mix = this.mix.next();
            for (let channel = 0; channel < 2; channel++) {
                const buffer = channel === 0 ? left : right;
                const dry = buffer[i];
                const input = dry + Math.tanh(this.last[channel] * feedback);
                const wet = this.shifters[channel].tick(input);
                this.last[channel] = wet;
                buffer[i] = dry * (1 - mix) + wet * mix;
            }
        }
        this.shifters[0].flush();
        this.shifters[1].flush();
    }

    reset() {
        this.grains.forEach((grains) => grains.reset());
        this.shifters.forEach((shifter) => shifter.reset());
        this.last.fill(0);
    }
}
