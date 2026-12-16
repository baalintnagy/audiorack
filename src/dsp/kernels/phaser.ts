import type { PhaserParams } from '../../shared/effects';
import { DelayLine } from '../delay';
import { Smoother } from '../util';
import { lfoValue } from './filter';
import type { Kernel } from './kernel';

const UPDATE_INTERVAL = 16;
/** Octaves the sweep reaches either way at full depth. */
const SWEEP_OCTAVES = 2;
const MAX_STAGES = 12;
const MIN_FLANGER_MS = 0.05;

/**
 * Where the sweep is for an LFO value from -1 to 1: the phaser's all-pass frequency in Hz, or
 * the flanger's delay in ms. The flanger's delay falls as the LFO rises, so its notches rise.
 */
export function phaserSweep(
    p: Pick<PhaserParams, 'mode' | 'depth' | 'frequency' | 'delayMs'>,
    lfo: number,
): number {
    const octaves = lfo * (p.depth / 100) * SWEEP_OCTAVES;
    return p.mode === 'phaser'
        ? Math.min(20000, p.frequency * Math.pow(2, octaves))
        : Math.max(MIN_FLANGER_MS, p.delayMs * Math.pow(2, -octaves));
}

/** Coefficient of a first-order all-pass whose phase shift reaches 90° at `frequency`. */
function allpassCoefficient(frequency: number, sampleRate: number): number {
    const t = Math.tan((Math.PI * Math.min(frequency, sampleRate * 0.49)) / sampleRate);
    return (t - 1) / (t + 1);
}

/**
 * Magnitude of the whole effect, dry and wet mixed, at `frequency` for an LFO value: what the
 * display draws. The feedback goes around one sample later, as in the kernel.
 */
export function phaserMagnitude(
    p: PhaserParams,
    lfo: number,
    frequency: number,
    sampleRate: number,
): number {
    const w = (2 * Math.PI * frequency) / sampleRate;
    const fb = p.feedback / 100;
    const mix = p.mix / 100;
    // Wet path transfer A, as a complex number.
    let re: number;
    let im: number;
    let loopRe: number;
    let loopIm: number;
    if (p.mode === 'phaser') {
        const a = allpassCoefficient(phaserSweep(p, lfo), sampleRate);
        // H = (a + e^-jw) / (1 + a e^-jw), raised to the number of stages.
        const numRe = a + Math.cos(w);
        const numIm = -Math.sin(w);
        const denRe = 1 + a * Math.cos(w);
        const denIm = -a * Math.sin(w);
        const den = denRe * denRe + denIm * denIm;
        const hRe = (numRe * denRe + numIm * denIm) / den;
        const hIm = (numIm * denRe - numRe * denIm) / den;
        const angle = Math.atan2(hIm, hRe) * p.stages;
        re = Math.cos(angle);
        im = Math.sin(angle);
        // Around the loop it is delayed one more sample.
        loopRe = re * Math.cos(w) + im * Math.sin(w);
        loopIm = im * Math.cos(w) - re * Math.sin(w);
    } else {
        const delay = (phaserSweep(p, lfo) * sampleRate) / 1000;
        re = Math.cos(w * delay);
        im = -Math.sin(w * delay);
        loopRe = re;
        loopIm = im;
    }
    // Wet = A / (1 - fb * loop).
    const dRe = 1 - fb * loopRe;
    const dIm = -fb * loopIm;
    const d = dRe * dRe + dIm * dIm;
    const wetRe = (re * dRe + im * dIm) / d;
    const wetIm = (im * dRe - re * dIm) / d;
    const outRe = 1 - mix + mix * wetRe;
    const outIm = mix * wetIm;
    return Math.hypot(outRe, outIm);
}

/**
 * Phaser and flanger. The phaser runs the signal through a chain of first-order all-passes whose
 * frequency an LFO sweeps; mixed with the dry signal, they cut notches that move. The flanger
 * does the same with a short swept delay, a comb of evenly spaced notches. Feedback deepens the
 * notches and sharpens the peaks between them; the right channel's LFO runs ahead by the stereo
 * angle.
 */
export class PhaserKernel implements Kernel<PhaserParams> {
    private readonly states = [new Float64Array(MAX_STAGES), new Float64Array(MAX_STAGES)];
    private readonly coefficients = [0, 0];
    private readonly lines: DelayLine[];
    private readonly delays = [0, 0];
    private readonly last = [0, 0];
    private readonly lfo = [0, 0];
    private readonly mix: Smoother;
    private params?: PhaserParams;
    private phase = 0;

    constructor(private readonly sampleRate: number) {
        const maxDelay = (10 * Math.pow(2, SWEEP_OCTAVES) * sampleRate) / 1000 + 8;
        this.lines = [0, 1].map(() => new DelayLine(maxDelay));
        this.mix = new Smoother(0.5, 20, sampleRate);
    }

    setParams(p: PhaserParams) {
        if (this.params && this.params.mode !== p.mode) {
            this.reset();
        }
        this.params = p;
        this.mix.set(p.mix / 100);
    }

    private update(p: PhaserParams) {
        for (let channel = 0; channel < 2; channel++) {
            const offset = channel === 1 ? p.stereo / 360 : 0;
            const lfo = lfoValue(p.lfoShape, (this.phase + offset) % 1);
            this.lfo[channel] = lfo;
            const sweep = phaserSweep(p, lfo);
            if (p.mode === 'phaser') {
                this.coefficients[channel] = allpassCoefficient(sweep, this.sampleRate);
            } else {
                this.delays[channel] = (sweep * this.sampleRate) / 1000;
            }
        }
    }

    process(left: Float32Array, right: Float32Array, frames: number) {
        const p = this.params;
        if (!p) {
            return;
        }
        const feedback = p.feedback / 100;
        const stages = p.stages;
        const phaser = p.mode === 'phaser';
        const increment = p.rate / this.sampleRate;
        for (let start = 0; start < frames; start += UPDATE_INTERVAL) {
            const end = Math.min(frames, start + UPDATE_INTERVAL);
            this.update(p);
            this.phase = (this.phase + increment * (end - start)) % 1;
            for (let i = start; i < end; i++) {
                const mix = this.mix.next();
                for (let channel = 0; channel < 2; channel++) {
                    const buffer = channel === 0 ? left : right;
                    const dry = buffer[i];
                    let wet: number;
                    if (phaser) {
                        const a = this.coefficients[channel];
                        const state = this.states[channel];
                        wet = dry + feedback * this.last[channel];
                        for (let s = 0; s < stages; s++) {
                            const y = a * wet + state[s];
                            state[s] = wet - a * y;
                            wet = y;
                        }
                    } else {
                        const line = this.lines[channel];
                        wet = line.read(this.delays[channel]);
                        line.write(dry + feedback * wet);
                    }
                    this.last[channel] = wet;
                    buffer[i] = dry * (1 - mix) + wet * mix;
                }
            }
        }
        // Recover from anything non-finite and flush denormals once per block.
        for (let channel = 0; channel < 2; channel++) {
            const state = this.states[channel];
            for (let s = 0; s < state.length; s++) {
                if (!Number.isFinite(state[s]) || Math.abs(state[s]) < 1e-20) {
                    state[s] = 0;
                }
            }
            if (!Number.isFinite(this.last[channel])) {
                this.last[channel] = 0;
            }
        }
    }

    reset() {
        this.states.forEach((state) => state.fill(0));
        this.lines.forEach((line) => line.reset());
        this.last.fill(0);
    }

    /** The LFO of each channel, -1 to 1, for the display. */
    takeMeters() {
        return this.lfo.map((value) => Math.round(value * 1000) / 1000);
    }
}
