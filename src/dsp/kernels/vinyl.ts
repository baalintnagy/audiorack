import type { VinylParams } from '../../shared/effects';
import {
    BiquadCascade,
    BUTTERWORTH_Q,
    biquadCoefficients,
    type BiquadCoefficients,
} from '../biquad';
import { Phasor } from '../phasor';
import { DelayLine } from '../delay';
import { roundTo, Smoother } from '../util';
import type { Kernel } from './kernel';

/** Center delay the wow, flutter and warp swing around, in ms. */
const BASE_DELAY_MS = 36;
/**
 * Pitch deviation at full wow, flutter, warp and stretch, as a share of the pitch. Slow motion
 * can bend less where the delay line runs out (see `VinylKernel.process`).
 */
const WOW_DEVIATION = 0.04;
const FLUTTER_DEVIATION = 0.015;
const WARP_DEVIATION = 0.15;
const STRETCH_DEVIATION = 0.085;
/** How much slower than its warble a stretched tape's depth changes. */
const STRETCH_SWELL = 0.23;
/** Where the record's second, smaller warp sits, in turns after the first. */
const SECOND_WARP = 0.4;
/** The delay line's length as a multiple of the center delay, and the room kept at its ends. */
const LINE_LENGTH = 2.6;
const LINE_MARGIN = 4;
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

/**
 * How high the stylus rides over a warped record at a point of the turn given by the cosine and
 * sine of its angle: a ridge and a lower one {@link SECOND_WARP} of a turn later, each a raised
 * cosine sharpened by a power, so the stylus rests flat between them.
 */
export function warpHeight(cos: number, sin: number): number {
    const first = 0.5 + 0.5 * cos;
    const second =
        0.5 +
        0.5 *
            (cos * Math.cos(2 * Math.PI * SECOND_WARP) + sin * Math.sin(2 * Math.PI * SECOND_WARP));
    const firstCubed = first * first * first;
    const secondSquared = second * second;
    const secondFourth = secondSquared * secondSquared;
    return firstCubed * firstCubed + 0.45 * secondFourth * secondFourth;
}

/** The steepest slope of {@link warpHeight} per turn, which sets how deep the bends go. */
const WARP_SLOPE = (() => {
    const steps = 4096;
    const heights = Array.from({ length: steps + 1 }, (_, index) => {
        const angle = (2 * Math.PI * index) / steps;
        return warpHeight(Math.cos(angle), Math.sin(angle));
    });
    return heights
        .slice(1)
        .reduce(
            (steepest, height, index) =>
                Math.max(steepest, Math.abs(height - heights[index]) * steps),
            0,
        );
})();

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

/** Where each reading sits in the kernel's meters, in the order `takeMeters` returns them. */
export const VINYL_FIELDS = { cents: 0, dropout: 1, clicks: 2, pops: 3 };

/**
 * Vinyl and tape: wow, flutter and warp bend the pitch through a moving delay, the signal saturates,
 * the band narrows with age, and the medium adds its noise: hiss and rumble with clicks and pops
 * on vinyl, hiss and dropouts on tape.
 */
export class VinylKernel implements Kernel<VinylParams> {
    /** The center delay in whole samples: the chain compensates it around bypass and branches. */
    readonly latency: number;
    private readonly lines: DelayLine[];
    private readonly tone = new BiquadCascade();
    private readonly hissFilter = new BiquadCascade();
    private readonly rumbleFilter = new BiquadCascade();
    private readonly random = new Random();
    private readonly wowDrift: Drift;
    private readonly flutterDrift: Drift;
    private readonly stretchDrift: Drift;
    private readonly swellDrift: Drift;
    private readonly mix: Smoother;
    private readonly width: Smoother;
    private readonly dropout: Smoother;
    private readonly crackle = [0, 0];
    private params?: VinylParams;
    private wowPhase = 0;
    private flutterPhase = 0;
    private warpPhase = 0;
    private readonly warpLfo = new Phasor();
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
        this.latency = Math.round((BASE_DELAY_MS * sampleRate) / 1000);
        const maxDelay = this.latency * LINE_LENGTH;
        this.lines = [0, 1].map(() => new DelayLine(maxDelay));
        this.wowDrift = new Drift(this.random);
        this.flutterDrift = new Drift(this.random);
        this.stretchDrift = new Drift(this.random);
        this.swellDrift = new Drift(this.random);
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
        this.delay = this.latency;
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
        const base = this.latency;
        const { wowRate, flutterRate, warpRate } = p;
        // Delay swing that bends the pitch by the deviation: A = deviation / (2π f) for a sine.
        // A warped record bends by the ridge's slope as it turns; a stretched tape warbles at
        // random, shallow for a while and deep now and then, by its drift's steepest slope, π f.
        const swings = {
            wow: (((p.wow / 100) * WOW_DEVIATION) / (2 * Math.PI * wowRate)) * sampleRate,
            flutter:
                (((p.flutter / 100) * FLUTTER_DEVIATION) / (2 * Math.PI * flutterRate)) *
                sampleRate,
            warp: tape
                ? (((p.warp / 100) * STRETCH_DEVIATION) / (Math.PI * warpRate)) * sampleRate
                : (((p.warp / 100) * WARP_DEVIATION) / (warpRate * WARP_SLOPE)) * sampleRate,
        };
        // How far the delay can move below and above its center, so slow, deep motion bends less
        // rather than running off the line. The record's warp rides mostly above the center.
        const below = 1.3 * swings.wow + swings.flutter + (tape ? 1 : 0.2) * swings.warp;
        const above = 1.3 * swings.wow + swings.flutter + (tape ? 1 : 0.85) * swings.warp;
        const fit = Math.min(
            1,
            (base - LINE_MARGIN) / Math.max(1e-9, below),
            (base * (LINE_LENGTH - 1) - LINE_MARGIN) / Math.max(1e-9, above),
        );
        const wowSwing = swings.wow * fit;
        const flutterSwing = swings.flutter * fit;
        const warpSwing = swings.warp * fit;
        const stretchStep = warpRate / sampleRate;
        const swellStep = (warpRate * STRETCH_SWELL) / sampleRate;
        const drive = 0.5 + (p.saturation / 100) * 3.5;
        const noiseLevel = p.noise > 0 ? Math.pow(10, (-80 + (p.noise / 100) * 42) / 20) : 0;
        const clickRate = tape ? 0 : ((p.crackle / 100) * 30) / sampleRate;
        const popRate = tape ? 0 : ((p.crackle / 100) * 1.2) / sampleRate;
        const dropoutRate = tape && p.crackle > 0 ? p.dropoutRate / sampleRate : 0;
        const dropoutDepth = p.crackle / 100;
        const clickDecay = Math.exp(-1 / (0.00025 * sampleRate));
        const popDecay = Math.exp(-1 / (0.0025 * sampleRate));
        const startDelay = this.delay;
        const wowLfo = this.wowLfo;
        const flutterLfo = this.flutterLfo;
        const warpLfo = this.warpLfo;
        wowLfo.start(this.wowPhase, wowRate / sampleRate);
        flutterLfo.start(this.flutterPhase, flutterRate / sampleRate);
        warpLfo.start(this.warpPhase, warpRate / sampleRate);
        this.wowPhase = (this.wowPhase + (wowRate / sampleRate) * frames) % 1;
        this.flutterPhase = (this.flutterPhase + (flutterRate / sampleRate) * frames) % 1;
        this.warpPhase = (this.warpPhase + (warpRate / sampleRate) * frames) % 1;
        for (let i = 0; i < frames; i++) {
            wowLfo.advance();
            flutterLfo.advance();
            warpLfo.advance();
            // An off-center record adds its second harmonic: sin 2θ = 2 sin θ cos θ.
            const wow = tape
                ? 0.6 * this.wowDrift.next(wowRate / sampleRate) + 0.4 * wowLfo.sin
                : wowLfo.sin + 0.3 * wowLfo.sin * wowLfo.cos;
            const flutter =
                0.7 * flutterLfo.sin +
                0.3 * this.flutterDrift.next((flutterRate * 1.7) / sampleRate);
            let warp = 0;
            if (warpSwing > 0) {
                if (tape) {
                    const swell = Math.abs(this.swellDrift.next(swellStep));
                    warp = this.stretchDrift.next(stretchStep) * (0.5 + 0.5 * swell);
                } else {
                    // Centered on the stylus' average height, so the delay stays near its base.
                    warp = warpHeight(warpLfo.cos, warpLfo.sin) - 0.2;
                }
            }
            const delay = base + wowSwing * wow + flutterSwing * flutter + warpSwing * warp;
            this.delay = delay;

            // Tape dropouts: the level dips for a moment where the coating is worn.
            if (dropoutRate > 0 && random.next() < dropoutRate) {
                this.dropoutLeft = Math.round((0.04 + random.next() * 0.12) * sampleRate);
                this.dropout.set(1 - dropoutDepth * (0.4 + 0.6 * random.next()));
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
            if (mix === 1) {
                left[i] = wetLeft;
                right[i] = wetRight;
            } else {
                left[i] = this.lines[0].read(base) * (1 - mix) + wetLeft * mix;
                right[i] = this.lines[1].read(base) * (1 - mix) + wetRight * mix;
            }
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
     * and pops since it last looked; see {@link VINYL_FIELDS}.
     */
    takeMeters() {
        const readings = [
            roundTo(this.cents, 2),
            roundTo(this.dropout.value, 2),
            this.clicks,
            this.pops,
        ];
        this.clicks = 0;
        this.pops = 0;
        return readings;
    }
}
