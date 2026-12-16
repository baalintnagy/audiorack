import type { DelayParams, DelayTap } from '../../shared/effects';
import { Biquad, BUTTERWORTH_Q, biquadCoefficients, type BiquadCoefficients } from '../biquad';
import { DelayLine } from '../delay';
import { Phasor } from '../phasor';
import { Smoother, dbToGain, gainToDb, panGains } from '../util';
import type { Kernel } from './kernel';

const MAX_DELAY_MS = 2000;
/** Largest drift of the delay time at full modulation and tap drift, in ms. */
const DRIFT_MS = 3;
/** Largest tap drift, as a multiple of the global drift. */
const MAX_TAP_DRIFT = 2;
const DRIFT_RATE = 0.45;
const FLUTTER_RATE = 5.3;

/** Edges of a tap's band-pass filter: its center frequency, half the bandwidth either way. */
export function tapBand(tap: Pick<DelayTap, 'frequency' | 'bandwidth'>) {
    const half = Math.pow(2, tap.bandwidth / 2);
    return {
        low: Math.min(18000, Math.max(20, tap.frequency / half)),
        high: Math.min(20000, Math.max(40, tap.frequency * half)),
    };
}

/** The tap's band-pass filter: a high pass and a low pass, 12 dB per octave each. */
export function tapFilterCoefficients(
    tap: Pick<DelayTap, 'frequency' | 'bandwidth'>,
    sampleRate: number,
): BiquadCoefficients[] {
    const band = tapBand(tap);
    return [
        biquadCoefficients('highpass', band.low, BUTTERWORTH_Q, 0, sampleRate),
        biquadCoefficients('lowpass', band.high, BUTTERWORTH_Q, 0, sampleRate),
    ];
}

/** One tap: a line for the repeats on its side, and one for the mirror side in ping-pong. */
class Tap {
    readonly near: DelayLine;
    readonly far: DelayLine;
    readonly highPass = new Biquad();
    readonly lowPass = new Biquad();
    readonly time: Smoother;
    readonly feedback: Smoother;
    readonly level: Smoother;
    readonly panLeft: Smoother;
    readonly panRight: Smoother;
    readonly drift: Smoother;
    /** Whether the repeats bounce between the tap's position and its mirror image. */
    pingPong = false;
    peak = 0;

    /** The sine and cosine of the tap's offsets, which turn the shared wobble to its own phase. */
    readonly driftSin: number;
    readonly driftCos: number;
    readonly flutterSin: number;
    readonly flutterCos: number;

    /** The offsets, in cycles, start the tap's wobble on its own phase, so the taps drift apart. */
    constructor(maxDelay: number, sampleRate: number, driftOffset: number, flutterOffset: number) {
        this.driftSin = Math.sin(2 * Math.PI * driftOffset);
        this.driftCos = Math.cos(2 * Math.PI * driftOffset);
        this.flutterSin = Math.sin(2 * Math.PI * flutterOffset);
        this.flutterCos = Math.cos(2 * Math.PI * flutterOffset);
        this.near = new DelayLine(maxDelay);
        this.far = new DelayLine(maxDelay);
        // Time changes glide like a tape delay's, bending the pitch of the repeats.
        this.time = new Smoother(375, 120, sampleRate);
        this.feedback = new Smoother(0, 20, sampleRate);
        this.level = new Smoother(0, 20, sampleRate);
        this.panLeft = new Smoother(1, 20, sampleRate);
        this.panRight = new Smoother(1, 20, sampleRate);
        this.drift = new Smoother(1, 20, sampleRate);
    }

    reset() {
        this.near.reset();
        this.far.reset();
        this.highPass.reset();
        this.lowPass.reset();
        this.peak = 0;
    }
}

/**
 * Filter delay: three echoes of the input, each with its own time, feedback, band-pass filter in
 * the loop (every repeat is filtered again) and position in the stereo field. A tap in ping-pong
 * alternates its repeats between its position and its mirror image.
 */
export class DelayKernel implements Kernel<DelayParams> {
    private readonly taps: Tap[];
    private readonly mix: Smoother;
    private params?: DelayParams;
    private driftPhase = 0;
    private flutterPhase = 0;
    private readonly drift = new Phasor();
    private readonly flutter = new Phasor();

    constructor(private readonly sampleRate: number) {
        const maxDelay = ((MAX_DELAY_MS + DRIFT_MS * 2 * MAX_TAP_DRIFT) * sampleRate) / 1000;
        this.taps = [0, 1, 2].map(
            (index) => new Tap(maxDelay, sampleRate, index / 3, index * 0.37),
        );
        this.mix = new Smoother(0.3, 20, sampleRate);
    }

    setParams(p: DelayParams) {
        this.params = p;
        this.mix.set(p.mix / 100);
        p.taps.forEach((settings, index) => {
            const tap = this.taps[index];
            if (!tap) {
                return;
            }
            const [highPass, lowPass] = tapFilterCoefficients(settings, this.sampleRate);
            tap.highPass.setCoefficients(highPass);
            tap.lowPass.setCoefficients(lowPass);
            tap.time.set((settings.timeMs * this.sampleRate) / 1000);
            tap.feedback.set(settings.feedback / 100);
            tap.level.set(settings.enabled ? dbToGain(settings.levelDb) : 0);
            const pan = panGains(settings.pan);
            tap.panLeft.set(pan.left);
            tap.panRight.set(pan.right);
            tap.drift.set(settings.drift / 100);
            if (settings.pingPong && !tap.pingPong) {
                // The far line sat idle; start it empty rather than with old repeats.
                tap.far.reset();
            }
            tap.pingPong = settings.pingPong;
        });
    }

    process(left: Float32Array, right: Float32Array, frames: number) {
        const p = this.params;
        if (!p) {
            return;
        }
        const driftDepth = ((p.modulation / 100) * DRIFT_MS * this.sampleRate) / 1000;
        const driftStep = DRIFT_RATE / this.sampleRate;
        const flutterStep = FLUTTER_RATE / this.sampleRate;
        const drifting = driftDepth > 0;
        const drift = this.drift;
        const flutter = this.flutter;
        if (drifting) {
            drift.start(this.driftPhase, driftStep);
            flutter.start(this.flutterPhase, flutterStep);
            this.driftPhase = (this.driftPhase + driftStep * frames) % 1;
            this.flutterPhase = (this.flutterPhase + flutterStep * frames) % 1;
        }
        for (let i = 0; i < frames; i++) {
            const dryLeft = left[i];
            const dryRight = right[i];
            const input = (dryLeft + dryRight) * 0.5;
            if (drifting) {
                drift.advance();
                flutter.advance();
            }
            let wetLeft = 0;
            let wetRight = 0;
            for (let t = 0; t < this.taps.length; t++) {
                const tap = this.taps[t];
                const tapDrift = tap.drift.next();
                let time = tap.time.next();
                if (drifting && tapDrift > 0) {
                    // Each tap wobbles on its own phase, by its share of the global drift.
                    const slow = drift.sin * tap.driftCos + drift.cos * tap.driftSin;
                    const fast = flutter.sin * tap.flutterCos + flutter.cos * tap.flutterSin;
                    time += driftDepth * tapDrift * (1 + 0.8 * slow + 0.2 * fast);
                }
                const feedback = tap.feedback.next();
                const level = tap.level.next();
                const panLeft = tap.panLeft.next();
                const panRight = tap.panRight.next();
                // Filter the repeat on its way out and around the loop.
                const near = tap.lowPass.tick(tap.highPass.tick(tap.near.read(time), 0), 0);
                // Soft saturation keeps high feedback from running away.
                if (tap.pingPong) {
                    const far = tap.lowPass.tick(tap.highPass.tick(tap.far.read(time), 1), 1);
                    tap.near.write(input + Math.tanh(far * feedback));
                    tap.far.write(Math.tanh(near * feedback));
                    wetLeft += (near * panLeft + far * panRight) * level;
                    wetRight += (near * panRight + far * panLeft) * level;
                    tap.peak = Math.max(tap.peak, Math.abs(near), Math.abs(far));
                } else {
                    tap.near.write(input + Math.tanh(near * feedback));
                    wetLeft += near * panLeft * level;
                    wetRight += near * panRight * level;
                    tap.peak = Math.max(tap.peak, Math.abs(near));
                }
            }
            const mix = this.mix.next();
            left[i] = dryLeft * (1 - mix) + wetLeft * mix;
            right[i] = dryRight * (1 - mix) + wetRight * mix;
        }
    }

    reset() {
        this.taps.forEach((tap) => tap.reset());
    }

    /** Peak level of each tap's repeats in dB, for the display. */
    takeMeters() {
        return this.taps.map((tap) => {
            const peak = gainToDb(tap.peak);
            tap.peak = 0;
            return Math.round(peak * 10) / 10;
        });
    }
}
