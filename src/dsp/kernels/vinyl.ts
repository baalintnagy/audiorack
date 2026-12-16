import type { VinylParams } from '../../shared/effects';
import {
    BiquadCascade,
    BUTTERWORTH_Q,
    biquadCoefficients,
    type BiquadCoefficients,
} from '../biquad';
import { Phasor } from '../phasor';
import { DelayLine } from '../delay';
import { Smoother } from '../util';
import type { Kernel } from './kernel';

/** Center delay the wow and flutter swing around, in ms. */
const BASE_DELAY_MS = 8;
/** Pitch deviation at full wow and full flutter, as a share of the pitch. */
const WOW_DEVIATION = 0.008;
const FLUTTER_DEVIATION = 0.003;
/** A record at 33⅓ rpm turns this often per second; an off-center one wobbles at this rate. */
const RECORD_RATE = 33.333 / 60;
const TAPE_WOW_RATE = 0.9;
const FLUTTER_RATE = 7.5;
const HEAD_BUMP_HZ = 90;

/** Corners of the band-limiting filters at an age from 0 to 100. */
export function vinylBand(age: number) {
    const share = age / 100;
    return { low: 20 * Math.pow(12.5, share), high: 20000 * Math.pow(0.15, share) };
}

/** The tone of the medium: its worn bandwidth and, on tape, the head bump in the lows. */
export function vinylCoefficients(
    p: Pick<VinylParams, 'mode' | 'age' | 'saturation'>,
    sampleRate: number,
): BiquadCoefficients[] {
    const band = vinylBand(p.age);
    const sections = [
        biquadCoefficients('highpass', band.low, BUTTERWORTH_Q, 0, sampleRate),
        biquadCoefficients('lowpass', band.high, BUTTERWORTH_Q, 0, sampleRate),
    ];
    return p.mode === 'tape'
        ? [
              ...sections,
              biquadCoefficients(
                  'peaking',
                  HEAD_BUMP_HZ,
                  0.9,
                  (p.saturation / 100) * 4,
                  sampleRate,
              ),
          ]
        : sections;
}

/** Deterministic random numbers, so the noise and the crackle are cheap and repeatable. */
class Random {
    private state = 0x9e3779b9;

    /** Uniform in [0, 1). */
    next(): number {
        let x = this.state;
        x ^= x << 13;
        x ^= x >>> 17;
        x ^= x << 5;
        this.state = x >>> 0;
        return this.state / 4294967296;
    }

    /** Uniform in [-1, 1). */
    signed(): number {
        return this.next() * 2 - 1;
    }
}

/**
 * Smooth random movement from -1 to 1: a new random target every period, reached with a cosine
 * curve, so the movement never jerks and the pitch it bends never jumps.
 */
class Drift {
    private from = 0;
    private to = 0;
    private position = 1;

    constructor(private readonly random: Random) {}

    next(step: number): number {
        this.position += step;
        if (this.position >= 1) {
            this.position -= 1;
            this.from = this.to;
            this.to = this.random.signed();
        }
        const blend = 0.5 - 0.5 * Math.cos(Math.PI * this.position);
        return this.from + (this.to - this.from) * blend;
    }
}

/**
 * Vinyl and tape: wow and flutter bend the pitch through a moving delay, the signal saturates,
 * the band narrows with age, and the medium adds its noise: hiss and rumble with clicks and pops
 * on vinyl, hiss and dropouts on tape.
 */
export class VinylKernel implements Kernel<VinylParams> {
    private readonly lines: DelayLine[];
    private readonly tone = new BiquadCascade();
    private readonly hissFilter = new BiquadCascade();
    private readonly rumbleFilter = new BiquadCascade();
    private readonly random = new Random();
    private readonly wowDrift: Drift;
    private readonly flutterDrift: Drift;
    private readonly mix: Smoother;
    private readonly width: Smoother;
    private readonly dropout: Smoother;
    private readonly crackle = [0, 0];
    private params?: VinylParams;
    private wowPhase = 0;
    private flutterPhase = 0;
    private readonly wowLfo = new Phasor();
    private readonly flutterLfo = new Phasor();
    private dropoutLeft = 0;
    private popEnvelope = 0;
    /** Clicks and pops since the display last looked. */
    private clicks = 0;
    private pops = 0;
    private popSign = 1;
    private delay = 0;
    private cents = 0;

    constructor(private readonly sampleRate: number) {
        const maxDelay = (BASE_DELAY_MS * 3 * sampleRate) / 1000;
        this.lines = [0, 1].map(() => new DelayLine(maxDelay));
        this.wowDrift = new Drift(this.random);
        this.flutterDrift = new Drift(this.random);
        this.mix = new Smoother(1, 20, sampleRate);
        this.width = new Smoother(1, 20, sampleRate);
        this.dropout = new Smoother(1, 25, sampleRate);
        this.hissFilter.setCoefficients([
            biquadCoefficients('highpass', 1500, BUTTERWORTH_Q, 0, sampleRate),
            biquadCoefficients('lowpass', 12000, BUTTERWORTH_Q, 0, sampleRate),
        ]);
        this.rumbleFilter.setCoefficients([
            biquadCoefficients('lowpass', 40, BUTTERWORTH_Q, 0, sampleRate),
        ]);
        this.delay = (BASE_DELAY_MS * sampleRate) / 1000;
    }

    setParams(p: VinylParams) {
        this.params = p;
        this.mix.set(p.mix / 100);
        this.width.set(p.width / 100);
        this.tone.setCoefficients(vinylCoefficients(p, this.sampleRate));
    }

    process(left: Float32Array, right: Float32Array, frames: number) {
        const p = this.params;
        if (!p) {
            return;
        }
        const sampleRate = this.sampleRate;
        const random = this.random;
        const tape = p.mode === 'tape';
        const base = (BASE_DELAY_MS * sampleRate) / 1000;
        const wowRate = tape ? TAPE_WOW_RATE : RECORD_RATE;
        const flutterRate = tape ? FLUTTER_RATE * 1.4 : FLUTTER_RATE;
        // Delay swing that bends the pitch by the deviation: A = deviation / (2π f).
        const wowSwing = (((p.wow / 100) * WOW_DEVIATION) / (2 * Math.PI * wowRate)) * sampleRate;
        const flutterSwing =
            (((p.flutter / 100) * FLUTTER_DEVIATION) / (2 * Math.PI * flutterRate)) * sampleRate;
        const drive = 0.5 + (p.saturation / 100) * 3.5;
        const noiseLevel = p.noise > 0 ? Math.pow(10, (-80 + (p.noise / 100) * 42) / 20) : 0;
        const clickRate = tape ? 0 : ((p.crackle / 100) * 30) / sampleRate;
        const popRate = tape ? 0 : ((p.crackle / 100) * 1.2) / sampleRate;
        const dropoutRate = tape ? ((p.crackle / 100) * 0.5) / sampleRate : 0;
        const clickDecay = Math.exp(-1 / (0.00025 * sampleRate));
        const popDecay = Math.exp(-1 / (0.0025 * sampleRate));
        const startDelay = this.delay;
        const wowLfo = this.wowLfo;
        const flutterLfo = this.flutterLfo;
        wowLfo.start(this.wowPhase, wowRate / sampleRate);
        flutterLfo.start(this.flutterPhase, flutterRate / sampleRate);
        this.wowPhase = (this.wowPhase + (wowRate / sampleRate) * frames) % 1;
        this.flutterPhase = (this.flutterPhase + (flutterRate / sampleRate) * frames) % 1;
        for (let i = 0; i < frames; i++) {
            wowLfo.advance();
            flutterLfo.advance();
            // The record's second harmonic: sin 2θ = 2 sin θ cos θ.
            const wow = tape
                ? 0.6 * this.wowDrift.next(wowRate / sampleRate) + 0.4 * wowLfo.sin
                : wowLfo.sin + 0.3 * wowLfo.sin * wowLfo.cos;
            const flutter =
                0.7 * flutterLfo.sin +
                0.3 * this.flutterDrift.next((flutterRate * 1.7) / sampleRate);
            const delay = base + wowSwing * wow + flutterSwing * flutter;
            this.delay = delay;

            // Tape dropouts: the level dips for a moment where the coating is worn.
            if (dropoutRate > 0 && random.next() < dropoutRate) {
                this.dropoutLeft = Math.round((0.04 + random.next() * 0.12) * sampleRate);
                this.dropout.set(0.25 + random.next() * 0.45);
            }
            if (this.dropoutLeft > 0) {
                this.dropoutLeft--;
                if (this.dropoutLeft === 0) {
                    this.dropout.set(1);
                }
            }
            const level = this.dropout.next();

            const dryLeft = left[i];
            const dryRight = right[i];
            this.lines[0].write(dryLeft);
            this.lines[1].write(dryRight);
            let wetLeft = Math.tanh(this.lines[0].read(delay) * drive) / drive;
            let wetRight = Math.tanh(this.lines[1].read(delay) * drive) / drive;
            const alignedLeft = this.lines[0].read(base);
            const alignedRight = this.lines[1].read(base);

            const width = this.width.next();
            const mid = (wetLeft + wetRight) * 0.5;
            const side = (wetLeft - wetRight) * 0.5 * width;
            wetLeft = this.tone.tick(mid + side, 0) * level;
            wetRight = this.tone.tick(mid - side, 1) * level;

            if (noiseLevel > 0) {
                const hissLeft = this.hissFilter.tick(random.signed(), 0);
                const hissRight = this.hissFilter.tick(random.signed(), 1);
                const hiss = tape ? 1 : 0.5;
                wetLeft += hissLeft * noiseLevel * hiss;
                wetRight += hissRight * noiseLevel * hiss;
                if (!tape) {
                    const rumble = this.rumbleFilter.tick(random.signed(), 0) * noiseLevel * 6;
                    wetLeft += rumble;
                    wetRight += rumble;
                }
            }
            if (clickRate > 0) {
                // Dust: short clicks, each landing more on one side than the other.
                if (random.next() < clickRate) {
                    const amplitude = 0.02 + 0.3 * Math.pow(random.next(), 3);
                    const balance = random.next();
                    this.crackle[0] += amplitude * (1 - balance);
                    this.crackle[1] += amplitude * balance;
                    this.clicks++;
                }
                // Scratches: rarer, louder, duller pops.
                if (random.next() < popRate) {
                    this.popEnvelope = 0.15 + 0.35 * random.next();
                    this.popSign = random.next() < 0.5 ? -1 : 1;
                    this.pops++;
                }
                const pop = this.popEnvelope * this.popSign;
                this.popEnvelope *= popDecay;
                wetLeft += this.crackle[0] * random.signed() + pop;
                wetRight += this.crackle[1] * random.signed() + pop;
                this.crackle[0] *= clickDecay;
                this.crackle[1] *= clickDecay;
            }

            const mix = this.mix.next();
            left[i] = alignedLeft * (1 - mix) + wetLeft * mix;
            right[i] = alignedRight * (1 - mix) + wetRight * mix;
        }
        // The pitch now, from how fast the delay moved over the block: shrinking raises it.
        const ratio = 1 - (this.delay - startDelay) / Math.max(1, frames);
        this.cents = 1200 * Math.log2(Math.max(0.5, ratio));
    }

    reset() {
        this.lines.forEach((line) => line.reset());
        this.tone.reset();
        this.hissFilter.reset();
        this.rumbleFilter.reset();
        this.crackle.fill(0);
        this.popEnvelope = 0;
        this.clicks = 0;
        this.pops = 0;
        this.dropoutLeft = 0;
        this.dropout.jump(1);
    }

    /**
     * For the display: the pitch deviation in cents, the level of the dropouts, and the clicks
     * and pops since it last looked.
     */
    takeMeters() {
        const readings = [
            Math.round(this.cents * 100) / 100,
            Math.round(this.dropout.value * 100) / 100,
            this.clicks,
            this.pops,
        ];
        this.clicks = 0;
        this.pops = 0;
        return readings;
    }
}
