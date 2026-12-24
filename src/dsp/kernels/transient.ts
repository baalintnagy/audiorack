import type { TransientParams } from '../../shared/effects';
import { BUTTERWORTH_Q, Biquad, biquadCoefficients } from '../biquad';
import { Smoother, dbToGain, roundTo, timeCoefficient } from '../util';
import type { Kernel } from './kernel';

/** Attack time of the fast envelopes, which follow the start of a hit at once. */
const FAST_ATTACK_MS = 0.2;
/** Release of the attack detector's envelopes, so the next hit registers again. */
const ATTACK_RELEASE_MS = 50;
/** Release of the sustain detector's fast envelope; the slow one releases over the length. */
const SUSTAIN_FAST_RELEASE_MS = 40;
/** The detectors' difference between their envelopes is capped here, in dB. */
const MAX_DIFFERENCE_DB = 24;
/** At ±100 % a setting moves the gain by this share of its detector's difference. */
const DEPTH = 0.75;
/** The total gain stays within this range, in dB. */
const MAX_GAIN_DB = 24;
/**
 * Envelopes never fall below this (-60 dBFS), so quiet noise, or what the focus filter leaves of
 * a low hit, does not count as a hit.
 */
const ENVELOPE_FLOOR = 1e-3;
/** The soft clipper passes levels up to this and bends what lies above towards full scale. */
const CLIP_KNEE = 0.8;

/** Layout of the readings produced by {@link TransientKernel}. */
export const TRANSIENT_FIELDS = { input: 0, output: 1, attack: 2, sustain: 3 };

/** One pole envelope follower with separate attack and release. */
function follow(envelope: number, level: number, attack: number, release: number): number {
    return level + (envelope - level) * (level > envelope ? attack : release);
}

/** Leaves levels up to the knee alone and bends louder ones smoothly below full scale. */
function softClip(x: number): number {
    const level = Math.abs(x);
    if (level <= CLIP_KNEE) {
        return x;
    }
    const bent = CLIP_KNEE + (1 - CLIP_KNEE) * Math.tanh((level - CLIP_KNEE) / (1 - CLIP_KNEE));
    return x < 0 ? -bent : bent;
}

/**
 * The detector of a transient shaper: two pairs of envelope followers of the stereo-linked
 * level. The attack pair tells how far a fast envelope runs ahead of one that rises over the
 * speed, which is only while a hit begins; the sustain pair tells how far an envelope that
 * releases over the length stays above one that falls quickly, which is while a hit fades. Each
 * amount scales its difference into a gain, so the effect follows the material's dynamics
 * rather than a threshold. The slow envelope of each pair follows the fast one rather than the
 * signal, so the ripple of a steady tone reaches both alike and does not read as a hit.
 */
export class TransientDetector {
    private readonly fastAttack: number;
    private readonly attackRelease: number;
    private readonly sustainFastRelease: number;
    private slowAttack = 0;
    private sustainRelease = 0;
    private attackFast = ENVELOPE_FLOOR;
    private attackSlow = ENVELOPE_FLOOR;
    private sustainFast = ENVELOPE_FLOOR;
    private sustainSlow = ENVELOPE_FLOOR;
    private attackDepth = 0;
    private sustainDepth = 0;
    /** The gains in dB the last sample got from each setting. */
    attackDb = 0;
    sustainDb = 0;

    constructor(private readonly sampleRate: number) {
        this.fastAttack = timeCoefficient(FAST_ATTACK_MS, sampleRate);
        this.attackRelease = timeCoefficient(ATTACK_RELEASE_MS, sampleRate);
        this.sustainFastRelease = timeCoefficient(SUSTAIN_FAST_RELEASE_MS, sampleRate);
    }

    setParams(p: TransientParams) {
        this.slowAttack = timeCoefficient(p.speedMs, this.sampleRate);
        this.sustainRelease = timeCoefficient(p.releaseMs, this.sampleRate);
        this.attackDepth = (p.attack / 100) * DEPTH;
        this.sustainDepth = (p.sustain / 100) * DEPTH;
    }

    /** The gain in dB for a sample at detector `level` (linear, not negative). */
    gainDb(level: number): number {
        const input = Math.max(level, ENVELOPE_FLOOR);
        this.attackFast = follow(this.attackFast, input, this.fastAttack, this.attackRelease);
        this.attackSlow = follow(
            this.attackSlow,
            this.attackFast,
            this.slowAttack,
            this.attackRelease,
        );
        this.sustainFast = follow(
            this.sustainFast,
            input,
            this.fastAttack,
            this.sustainFastRelease,
        );
        this.sustainSlow = follow(this.sustainSlow, this.sustainFast, 0, this.sustainRelease);
        const rise = Math.min(
            MAX_DIFFERENCE_DB,
            20 * Math.log10(this.attackFast / this.attackSlow),
        );
        const fall = Math.min(
            MAX_DIFFERENCE_DB,
            20 * Math.log10(this.sustainSlow / this.sustainFast),
        );
        this.attackDb = rise > 0 ? rise * this.attackDepth : 0;
        this.sustainDb = fall > 0 ? fall * this.sustainDepth : 0;
        return Math.max(-MAX_GAIN_DB, Math.min(MAX_GAIN_DB, this.attackDb + this.sustainDb));
    }

    reset() {
        this.attackFast = ENVELOPE_FLOOR;
        this.attackSlow = ENVELOPE_FLOOR;
        this.sustainFast = ENVELOPE_FLOOR;
        this.sustainSlow = ENVELOPE_FLOOR;
        this.attackDb = 0;
        this.sustainDb = 0;
    }
}

/**
 * Transient shaper: raises or softens the start and the tail of every hit, whatever its level,
 * from the gain of a {@link TransientDetector}. The focus high-passes the detector only, so a
 * kick can pass untouched while the snare above it is shaped. The mix blends in the dry signal;
 * the output gain and the soft clipper act on the blend.
 */
export class TransientKernel implements Kernel<TransientParams> {
    private readonly detector: TransientDetector;
    private readonly focus = new Biquad();
    private focusEnabled = false;
    private mix = 1;
    private readonly output: Smoother;
    private clip = false;
    private peakInput = 0;
    private peakOutput = 0;
    /** The gains in dB furthest from zero since the previous reading, with their sign. */
    private extremeAttack = 0;
    private extremeSustain = 0;

    constructor(private readonly sampleRate: number) {
        this.detector = new TransientDetector(sampleRate);
        this.output = new Smoother(1, 20, sampleRate);
    }

    setParams(p: TransientParams) {
        this.detector.setParams(p);
        this.focusEnabled = p.focusHz > 20.5;
        this.focus.setCoefficients(
            biquadCoefficients('highpass', p.focusHz, BUTTERWORTH_Q, 0, this.sampleRate),
        );
        this.mix = p.mix / 100;
        this.output.set(dbToGain(p.outputDb));
        this.clip = p.clip;
    }

    process(left: Float32Array, right: Float32Array, frames: number) {
        const detector = this.detector;
        const mix = this.mix;
        for (let i = 0; i < frames; i++) {
            const l = left[i];
            const r = right[i];
            const level = this.focusEnabled
                ? Math.max(Math.abs(this.focus.tick(l, 0)), Math.abs(this.focus.tick(r, 1)))
                : Math.max(Math.abs(l), Math.abs(r));
            const gain = 1 + (dbToGain(detector.gainDb(level)) - 1) * mix;
            const output = this.output.next();
            let outL = l * gain * output;
            let outR = r * gain * output;
            if (this.clip) {
                outL = softClip(outL);
                outR = softClip(outR);
            }
            left[i] = outL;
            right[i] = outR;
            const input = Math.max(Math.abs(l), Math.abs(r));
            const shaped = Math.max(Math.abs(outL), Math.abs(outR));
            if (input > this.peakInput) {
                this.peakInput = input;
            }
            if (shaped > this.peakOutput) {
                this.peakOutput = shaped;
            }
            if (Math.abs(detector.attackDb) > Math.abs(this.extremeAttack)) {
                this.extremeAttack = detector.attackDb;
            }
            if (Math.abs(detector.sustainDb) > Math.abs(this.extremeSustain)) {
                this.extremeSustain = detector.sustainDb;
            }
        }
    }

    reset() {
        this.detector.reset();
        this.focus.reset();
    }

    /**
     * Peak input and output levels (linear), and the attack and sustain gains in dB furthest from
     * zero, since the previous call; see {@link TRANSIENT_FIELDS}.
     */
    takeMeters() {
        const readings = [this.peakInput, this.peakOutput, this.extremeAttack, this.extremeSustain];
        this.peakInput = 0;
        this.peakOutput = 0;
        this.extremeAttack = 0;
        this.extremeSustain = 0;
        return readings.map((value) => roundTo(value, 4));
    }
}
