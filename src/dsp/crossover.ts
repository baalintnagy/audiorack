import { BUTTERWORTH_Q, BiquadCascade, biquadCoefficients } from './biquad';

/**
 * Fourth-order Linkwitz-Riley crossover. The low and high outputs sum to an allpass
 * response, so splitting and recombining keeps a flat magnitude.
 */
export class LinkwitzRiley {
    private readonly low = new BiquadCascade();
    private readonly high = new BiquadCascade();

    setFrequency(frequency: number, sampleRate: number) {
        const lp = biquadCoefficients('lowpass', frequency, BUTTERWORTH_Q, 0, sampleRate);
        const hp = biquadCoefficients('highpass', frequency, BUTTERWORTH_Q, 0, sampleRate);
        this.low.setCoefficients([lp, lp]);
        this.high.setCoefficients([hp, hp]);
    }

    reset() {
        this.low.reset();
        this.high.reset();
    }

    /** Splits `input` into `low` and `high`; `input` may alias `high`. */
    split(input: Float32Array, low: Float32Array, high: Float32Array, frames: number, ch: number) {
        low.set(input.subarray(0, frames));
        if (high !== input) {
            high.set(input.subarray(0, frames));
        }
        this.low.process(low, frames, ch);
        this.high.process(high, frames, ch);
    }
}

/**
 * The allpass that a {@link LinkwitzRiley} crossover's low and high outputs sum to. With
 * Butterworth halves the sum (1 + s⁴) / (s² + √2 s + 1)² reduces to this single section, a
 * quarter of the work of splitting and adding.
 *
 * It keeps its past inputs and outputs (direct form I) rather than the state of a
 * `Biquad`, which depends on the coefficients: moving the frequency then does not make
 * low notes jump.
 */
class CrossoverPhase {
    private a1 = 0;
    private a2 = 0;
    private readonly x1 = new Float64Array(2);
    private readonly x2 = new Float64Array(2);
    private readonly y1 = new Float64Array(2);
    private readonly y2 = new Float64Array(2);

    setFrequency(frequency: number, sampleRate: number) {
        const { a1, a2 } = biquadCoefficients('allpass', frequency, BUTTERWORTH_Q, 0, sampleRate);
        this.a1 = a1;
        this.a2 = a2;
    }

    reset() {
        [this.x1, this.x2, this.y1, this.y2].forEach((state) => state.fill(0));
    }

    /** Filters `buffer` in place. */
    process(buffer: Float32Array, frames: number, ch: number) {
        const { a1, a2 } = this;
        let x1 = this.x1[ch];
        let x2 = this.x2[ch];
        let y1 = this.y1[ch];
        let y2 = this.y2[ch];
        for (let i = 0; i < frames; i++) {
            const x = buffer[i];
            // An allpass has its feedback coefficients mirrored in front: b = [a2, a1, 1].
            const y = a2 * (x - y2) + a1 * (x1 - y1) + x2;
            x2 = x1;
            x1 = x;
            y2 = y1;
            y1 = y;
            buffer[i] = y;
        }
        this.x1[ch] = flushed(x1);
        this.x2[ch] = flushed(x2);
        this.y1[ch] = flushed(y1);
        this.y2[ch] = flushed(y2);
    }
}

/** `value`, or zero for a denormal or a value that is not finite. */
function flushed(value: number): number {
    return Number.isFinite(value) && Math.abs(value) > 1e-20 ? value : 0;
}

/**
 * Splits a signal into `crossovers.length + 1` phase-aligned bands. Lower bands pass
 * through the allpass phase of the higher crossovers so that the band sum stays flat.
 */
export class MultibandSplitter {
    private splits: LinkwitzRiley[] = [];
    /** For each band, the phase of every crossover above its own; see {@link CrossoverPhase}. */
    private compensation: CrossoverPhase[][] = [];
    private frequencies: number[] = [];

    setCrossovers(frequencies: number[], sampleRate: number) {
        const changedCount = frequencies.length !== this.frequencies.length;
        if (changedCount) {
            this.splits = frequencies.map(() => new LinkwitzRiley());
            this.compensation = frequencies.map((_, band) =>
                frequencies.slice(band + 1).map(() => new CrossoverPhase()),
            );
        }
        frequencies.forEach((frequency, index) => {
            this.splits[index].setFrequency(frequency, sampleRate);
            for (let band = 0; band < index; band++) {
                this.compensation[band][index - band - 1].setFrequency(frequency, sampleRate);
            }
        });
        this.frequencies = [...frequencies];
    }

    get bandCount() {
        return this.frequencies.length + 1;
    }

    reset() {
        this.splits.forEach((split) => split.reset());
        this.compensation.flat().forEach((filter) => filter.reset());
    }

    /** `bands[0]` receives the input; afterwards bands are ordered from low to high. */
    split(bands: Float32Array[], frames: number, ch: number) {
        const count = this.bandCount;
        // Peel off the lowest band first; the remainder moves upwards.
        const rest = bands[count - 1];
        if (rest !== bands[0]) {
            rest.set(bands[0].subarray(0, frames));
        }
        for (let index = 0; index < count - 1; index++) {
            this.splits[index].split(rest, bands[index], rest, frames, ch);
            this.compensation[index].forEach((filter) => filter.process(bands[index], frames, ch));
        }
    }
}
