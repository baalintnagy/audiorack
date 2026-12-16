import type { ReverbParams } from '../../shared/effects';
import { Biquad, BUTTERWORTH_Q, biquadCoefficients } from '../biquad';
import { DelayLine } from '../delay';
import { Phasor } from '../phasor';
import { Smoother, gainToDb } from '../util';
import type { Kernel } from './kernel';

/** Lengths of the tail's delay lines at full scale, in ms: mutually prime-ish, no common echo. */
const LINE_MS = [29.7, 37.1, 41.1, 43.7, 53.3, 59.9, 67.7, 73.1];
/** Rates of the slow LFOs that move each line, in Hz. */
const LINE_RATES = [0.31, 0.37, 0.43, 0.53, 0.59, 0.67, 0.73, 0.83];
/** Signs with which the lines add up into the left and the right output. */
const LEFT_SIGNS = [1, -1, 1, -1, 1, 1, -1, -1];
const RIGHT_SIGNS = [1, 1, -1, -1, -1, 1, 1, -1];
/** Largest movement of a line at full modulation, in ms. */
const MODULATION_MS = 0.6;

/** Early reflections at full scale: time in ms, gain, and the side they arrive from. */
export const EARLY_REFLECTIONS: readonly (readonly [number, number, number])[] = [
    [7.3, 0.82, -0.7],
    [11.9, 0.71, 0.8],
    [17.1, 0.63, -0.4],
    [23.3, 0.55, 0.6],
    [29.9, 0.46, -0.9],
    [37.7, 0.38, 0.4],
    [44.3, 0.33, -0.3],
    [53.9, 0.27, 1],
    [61.1, 0.22, -0.6],
    [71.3, 0.18, 0.5],
];

/** How much of each early reflection reaches the left and the right output. */
const EARLY_GAINS_LEFT = EARLY_REFLECTIONS.map(([, gain, side]) => gain * (1 - side) * 0.5);
const EARLY_GAINS_RIGHT = EARLY_REFLECTIONS.map(([, gain, side]) => gain * (1 + side) * 0.5);

/** Series all-passes that smear the input before it enters the tail, in ms at full scale. */
const DIFFUSER_MS = [4.77, 3.59, 12.73, 9.31];

/** Below this frequency the tail decays at the bass ratio. */
export const BASS_CROSSOVER_HZ = 250;
/** Highs above the damping frequency ring this share of the decay time. */
export const HIGH_DECAY_RATIO = 0.25;

const MAX_SCALE = 1.6;

/** Where the reverb's readings sit: the peak of its output and of its lows, mids and highs. */
export const REVERB_READINGS = { peak: 0, low: 1, mid: 2, high: 3 } as const;
const MAX_PREDELAY_MS = 250;

/** How much the room's size scales its reflections and lines: 0.35 to 1.6. */
export function reverbScale(size: number): number {
    return 0.35 + (MAX_SCALE - 0.35) * (size / 100);
}

/** Decay times of the tail in the lows, mids and highs, in seconds. */
export function reverbDecays(p: Pick<ReverbParams, 'decayS' | 'bassRatio'>) {
    return { low: p.decayS * p.bassRatio, mid: p.decayS, high: p.decayS * HIGH_DECAY_RATIO };
}

/** Per-pass gain of a loop `seconds` long for a 60 dB decay over `decay` seconds. */
function loopGain(seconds: number, decay: number): number {
    return Math.pow(10, (-3 * seconds) / decay);
}

function onePoleCoefficient(frequency: number, sampleRate: number): number {
    return 1 - Math.exp((-2 * Math.PI * frequency) / sampleRate);
}

/** Complex response of the one-pole low pass y += c (x - y) at angular frequency `w`. */
function onePoleResponse(c: number, w: number): [number, number] {
    // c / (1 - (1 - c) e^-jw)
    const re = 1 - (1 - c) * Math.cos(w);
    const im = (1 - c) * Math.sin(w);
    const magnitude = re * re + im * im;
    return [(c * re) / magnitude, (-c * im) / magnitude];
}

/**
 * The tail's decay time in seconds at a frequency, from the loop filter of a line of typical
 * length: what the display draws. Infinite while frozen.
 */
export function reverbDecayAt(
    p: Pick<ReverbParams, 'decayS' | 'bassRatio' | 'dampingHz' | 'size' | 'freeze'>,
    frequency: number,
    sampleRate: number,
): number {
    if (p.freeze) {
        return Infinity;
    }
    const seconds = (50 * reverbScale(p.size)) / 1000;
    const decays = reverbDecays(p);
    const low = loopGain(seconds, decays.low);
    const mid = loopGain(seconds, decays.mid);
    const high = loopGain(seconds, decays.high);
    const w = (2 * Math.PI * frequency) / sampleRate;
    const [lowRe, lowIm] = onePoleResponse(onePoleCoefficient(BASS_CROSSOVER_HZ, sampleRate), w);
    const [highRe, highIm] = onePoleResponse(onePoleCoefficient(p.dampingHz, sampleRate), w);
    const re = high + (mid - high) * highRe + (low - mid) * lowRe;
    const im = (mid - high) * highIm + (low - mid) * lowIm;
    const gain = Math.min(0.999999, Math.hypot(re, im));
    return (-3 * seconds) / Math.log10(gain);
}

/** Schroeder all-pass with an integer delay. */
class Diffuser {
    private readonly line: DelayLine;
    delay = 1;

    constructor(maxDelay: number) {
        this.line = new DelayLine(maxDelay);
    }

    tick(x: number, g: number): number {
        const delayed = this.line.readInteger(this.delay);
        const w = x + g * delayed;
        this.line.write(w);
        return delayed - g * w;
    }

    reset() {
        this.line.reset();
    }
}

/**
 * Algorithmic reverb: a predelay, early reflections, and a tail from an eight-line feedback
 * delay network with a Householder matrix. Each line has a three-band loop filter, so the lows,
 * mids and highs decay over their own times, and moves slowly against metallic ringing.
 */
/**
 * How loud the reverb's lows (below the crossover), mids and highs (above the damping) ring, for
 * its display: two one-pole splits of its output.
 */
class BandWatch {
    readonly peaks = new Float64Array(3);
    private lowCoefficient = 0;
    private highCoefficient = 0;
    private lowState = 0;
    private highState = 0;

    constructor(private readonly sampleRate: number) {}

    setBands(dampingHz: number) {
        this.lowCoefficient = onePoleCoefficient(BASS_CROSSOVER_HZ, this.sampleRate);
        this.highCoefficient = onePoleCoefficient(Math.max(dampingHz, 400), this.sampleRate);
    }

    tick(wet: number) {
        this.lowState += this.lowCoefficient * (wet - this.lowState);
        this.highState += this.highCoefficient * (wet - this.highState);
        const peaks = this.peaks;
        peaks[0] = Math.max(peaks[0], Math.abs(this.lowState));
        peaks[1] = Math.max(peaks[1], Math.abs(this.highState - this.lowState));
        peaks[2] = Math.max(peaks[2], Math.abs(wet - this.highState));
    }

    reset() {
        this.peaks.fill(0);
        this.lowState = 0;
        this.highState = 0;
    }
}

export class ReverbKernel implements Kernel<ReverbParams> {
    private readonly predelayLeft: DelayLine;
    private readonly predelayRight: DelayLine;
    private readonly lines: DelayLine[];
    private readonly diffusers: Diffuser[][];
    private readonly lowState = new Float64Array(LINE_MS.length);
    private readonly highState = new Float64Array(LINE_MS.length);
    private readonly phases = new Float64Array(LINE_MS.length);
    private readonly lfos = LINE_MS.map(() => new Phasor());
    private readonly lineLengths = new Float64Array(LINE_MS.length);
    private readonly gainsLow = new Float64Array(LINE_MS.length);
    private readonly gainsMid = new Float64Array(LINE_MS.length);
    private readonly gainsHigh = new Float64Array(LINE_MS.length);
    private readonly reads = new Float64Array(LINE_MS.length);
    private readonly earlyDelays = new Int32Array(EARLY_REFLECTIONS.length);
    private readonly lowCut = new Biquad();
    private readonly highCut = new Biquad();
    private readonly mix: Smoother;
    private readonly scale: Smoother;
    private readonly input: Smoother;
    private params?: ReverbParams;
    private lowCoefficient = 0;
    private highCoefficient = 0;
    private tailGain = 0.3;
    private wetPeak = 0;
    private readonly bands: BandWatch;

    constructor(private readonly sampleRate: number) {
        const ms = sampleRate / 1000;
        const earlyMax = EARLY_REFLECTIONS[EARLY_REFLECTIONS.length - 1][0] * MAX_SCALE;
        this.predelayLeft = new DelayLine((MAX_PREDELAY_MS + earlyMax) * ms);
        this.predelayRight = new DelayLine((MAX_PREDELAY_MS + earlyMax) * ms);
        this.lines = LINE_MS.map(
            (length) => new DelayLine((length * MAX_SCALE + MODULATION_MS * 2) * ms),
        );
        this.diffusers = [0, 1].map(() =>
            DIFFUSER_MS.map((length) => new Diffuser(length * MAX_SCALE * ms)),
        );
        this.phases.forEach((_, index) => (this.phases[index] = index / LINE_MS.length));
        this.mix = new Smoother(0.3, 20, sampleRate);
        this.scale = new Smoother(1, 80, sampleRate);
        this.input = new Smoother(1, 30, sampleRate);
        this.bands = new BandWatch(sampleRate);
    }

    setParams(p: ReverbParams) {
        this.params = p;
        this.mix.set(p.mix / 100);
        this.scale.set(reverbScale(p.size));
        this.input.set(p.freeze ? 0 : 1);
        this.lowCoefficient = onePoleCoefficient(BASS_CROSSOVER_HZ, this.sampleRate);
        this.highCoefficient = onePoleCoefficient(p.dampingHz, this.sampleRate);
        this.lowCut.setCoefficients(
            biquadCoefficients('highpass', p.lowCutHz, BUTTERWORTH_Q, 0, this.sampleRate),
        );
        this.highCut.setCoefficients(
            biquadCoefficients('lowpass', p.highCutHz, BUTTERWORTH_Q, 0, this.sampleRate),
        );
        this.updateGains(reverbScale(p.size));
        this.bands.setBands(p.dampingHz);
    }

    private updateGains(scale: number) {
        const p = this.params;
        if (!p) {
            return;
        }
        const decays = reverbDecays(p);
        LINE_MS.forEach((length, index) => {
            const seconds = (length * scale) / 1000;
            this.lineLengths[index] = seconds * this.sampleRate;
            this.gainsLow[index] = p.freeze ? 1 : loopGain(seconds, decays.low);
            this.gainsMid[index] = p.freeze ? 1 : loopGain(seconds, decays.mid);
            this.gainsHigh[index] = p.freeze ? 1 : loopGain(seconds, decays.high);
        });
        // Keep the tail's loudness about the same over the decay range: a long tail builds up
        // more energy, so it is turned down by the share each pass keeps.
        const meanGain = loopGain((50 * scale) / 1000, decays.mid);
        if (!p.freeze) {
            this.tailGain = 0.9 * Math.sqrt(1 - meanGain * meanGain);
        }
    }

    process(left: Float32Array, right: Float32Array, frames: number) {
        const p = this.params;
        if (!p) {
            return;
        }
        const ms = this.sampleRate / 1000;
        const lines = this.lines;
        const count = lines.length;
        const reads = this.reads;
        const lowState = this.lowState;
        const highState = this.highState;
        const lowCoefficient = this.lowCoefficient;
        const highCoefficient = p.freeze ? 1 : this.highCoefficient;
        const diffusion = 0.45 + 0.3 * (p.diffusion / 100);
        const earlyLevel = p.early / 100;
        const width = p.width / 100;
        const modulationDepth = (p.modulation / 100) * MODULATION_MS * ms;
        const householder = 2 / count;
        const phaseStep = 1 / this.sampleRate;
        if (!this.scale.settled) {
            this.updateGains(this.scale.value);
        }
        const scale = this.scale.value;
        const predelay = Math.max(2, p.predelayMs * ms);
        for (let d = 0; d < DIFFUSER_MS.length; d++) {
            const delay = Math.max(1, Math.round(DIFFUSER_MS[d] * scale * ms));
            this.diffusers[0][d].delay = delay;
            this.diffusers[1][d].delay = delay;
        }
        const reflections = EARLY_REFLECTIONS.length;
        const earlyDelays = this.earlyDelays;
        for (let r = 0; r < reflections; r++) {
            earlyDelays[r] = Math.round(predelay + EARLY_REFLECTIONS[r][0] * scale * ms);
        }
        const lfos = this.lfos;
        for (let k = 0; k < count; k++) {
            lfos[k].start(this.phases[k], LINE_RATES[k] * phaseStep);
        }
        let wetPeak = this.wetPeak;
        for (let i = 0; i < frames; i++) {
            const dryLeft = left[i];
            const dryRight = right[i];
            const gate = this.input.next();
            this.predelayLeft.write(dryLeft * gate);
            this.predelayRight.write(dryRight * gate);
            const delayedLeft = this.predelayLeft.read(predelay);
            const delayedRight = this.predelayRight.read(predelay);

            let earlyLeft = 0;
            let earlyRight = 0;
            if (earlyLevel > 0) {
                for (let r = 0; r < reflections; r++) {
                    const source =
                        EARLY_GAINS_LEFT[r] > EARLY_GAINS_RIGHT[r]
                            ? this.predelayLeft.readInteger(earlyDelays[r])
                            : this.predelayRight.readInteger(earlyDelays[r]);
                    earlyLeft += source * EARLY_GAINS_LEFT[r];
                    earlyRight += source * EARLY_GAINS_RIGHT[r];
                }
            }

            let diffusedLeft = delayedLeft;
            let diffusedRight = delayedRight;
            for (let d = 0; d < DIFFUSER_MS.length; d++) {
                diffusedLeft = this.diffusers[0][d].tick(diffusedLeft, diffusion);
                diffusedRight = this.diffusers[1][d].tick(diffusedRight, diffusion);
            }

            let tailLeft = 0;
            let tailRight = 0;
            let sum = 0;
            for (let k = 0; k < count; k++) {
                const lfo = lfos[k];
                lfo.advance();
                const delayed = lines[k].read(
                    this.lineLengths[k] + modulationDepth * (1 + lfo.sin),
                );
                tailLeft += delayed * LEFT_SIGNS[k];
                tailRight += delayed * RIGHT_SIGNS[k];
                // Three-band loop filter: highs, mids and lows each lose their own share.
                const low = lowState[k] + lowCoefficient * (delayed - lowState[k]);
                const high = highState[k] + highCoefficient * (delayed - highState[k]);
                lowState[k] = low;
                highState[k] = high;
                const filtered =
                    this.gainsHigh[k] * delayed +
                    (this.gainsMid[k] - this.gainsHigh[k]) * high +
                    (this.gainsLow[k] - this.gainsMid[k]) * low;
                reads[k] = filtered;
                sum += filtered;
            }
            const reflected = sum * householder;
            for (let k = 0; k < count; k++) {
                const injected = k < count / 2 ? diffusedLeft : diffusedRight;
                lines[k].write(reads[k] - reflected + injected * 0.5);
            }

            const tail = this.tailGain;
            let wetLeft = earlyLeft * earlyLevel * 0.6 + tailLeft * tail;
            let wetRight = earlyRight * earlyLevel * 0.6 + tailRight * tail;
            const mid = (wetLeft + wetRight) * 0.5;
            const side = (wetLeft - wetRight) * 0.5 * width;
            wetLeft = this.highCut.tick(this.lowCut.tick(mid + side, 0), 0);
            wetRight = this.highCut.tick(this.lowCut.tick(mid - side, 1), 1);
            wetPeak = Math.max(wetPeak, Math.abs(wetLeft), Math.abs(wetRight));
            this.bands.tick((wetLeft + wetRight) * 0.5);
            const mix = this.mix.next();
            left[i] = dryLeft * (1 - mix) + wetLeft * mix;
            right[i] = dryRight * (1 - mix) + wetRight * mix;
        }
        this.wetPeak = wetPeak;
        for (let k = 0; k < count; k++) {
            const phase = this.phases[k] + LINE_RATES[k] * phaseStep * frames;
            this.phases[k] = phase - Math.floor(phase);
        }
        // Flush denormals in the loop filters once per block.
        for (let k = 0; k < count; k++) {
            if (Math.abs(lowState[k]) < 1e-20) {
                lowState[k] = 0;
            }
            if (Math.abs(highState[k]) < 1e-20) {
                highState[k] = 0;
            }
        }
    }

    reset() {
        this.predelayLeft.reset();
        this.predelayRight.reset();
        this.lines.forEach((line) => line.reset());
        this.diffusers.forEach((chain) => chain.forEach((diffuser) => diffuser.reset()));
        this.lowState.fill(0);
        this.highState.fill(0);
        this.lowCut.reset();
        this.highCut.reset();
        this.wetPeak = 0;
        this.bands.reset();
    }

    /** The reverb's own readings for its display, laid out as {@link REVERB_READINGS} says. */
    takeMeters() {
        const round = (db: number) => Math.round(db * 10) / 10;
        const readings = [this.wetPeak, ...this.bands.peaks].map((peak) => round(gainToDb(peak)));
        this.wetPeak = 0;
        this.bands.peaks.fill(0);
        return readings;
    }
}
