import { CHORUS_VOICES, type ChorusParams } from '../../shared/effects';
import { Biquad, BUTTERWORTH_Q, biquadCoefficients } from '../biquad';
import { DelayLine } from '../delay';
import { Phasor } from '../phasor';
import { Smoother } from '../util';
import type { Kernel } from './kernel';

const MAX_DELAY_MS = 40;

/** Peak deviation of a voice's delay from the center delay, in ms. */
export function chorusAmplitude(p: Pick<ChorusParams, 'depth' | 'delayMs'>): number {
    return (p.depth / 100) * p.delayMs * 0.5;
}

/** Where in the LFO cycle a voice of a channel is, as a share of the cycle. */
export function chorusVoiceOffset(
    p: Pick<ChorusParams, 'voices' | 'spread'>,
    voice: number,
    channel: 0 | 1,
): number {
    return voice / p.voices + (channel === 1 ? (p.spread / 100) * 0.25 : 0);
}

/** A voice's delay in ms at an LFO phase, for the kernel and its display. */
export function chorusVoiceDelay(
    p: Pick<ChorusParams, 'voices' | 'spread' | 'depth' | 'delayMs'>,
    voice: number,
    channel: 0 | 1,
    phase: number,
): number {
    const offset = chorusVoiceOffset(p, voice, channel);
    return p.delayMs + chorusAmplitude(p) * Math.sin(2 * Math.PI * (phase + offset));
}

/**
 * Chorus: up to four copies of each channel read from a delay line at delays that a sine LFO
 * sweeps, evenly out of phase, with the right channel's voices offset by the spread. The voices
 * pass a high cut, and the first one can be fed back for a flanging edge.
 */
const MAX_VOICES = CHORUS_VOICES[CHORUS_VOICES.length - 1];

export class ChorusKernel implements Kernel<ChorusParams> {
    private readonly lines: DelayLine[];
    private readonly highCut = new Biquad();
    private readonly mix: Smoother;
    private readonly delay: Smoother;
    private readonly amplitude: Smoother;
    /**
     * The sine and cosine of each voice's LFO offset, the left channel's voices first, then the
     * right's: a voice's sweep is the LFO turned by its offset.
     */
    private readonly offsetSin = new Float64Array(MAX_VOICES * 2);
    private readonly offsetCos = new Float64Array(MAX_VOICES * 2);
    private readonly lfo = new Phasor();
    private params?: ChorusParams;
    private phase = 0;

    constructor(private readonly sampleRate: number) {
        const maxDelay = (MAX_DELAY_MS * 1.6 * sampleRate) / 1000;
        this.lines = [0, 1].map(() => new DelayLine(maxDelay));
        this.mix = new Smoother(0.5, 20, sampleRate);
        this.delay = new Smoother(12, 60, sampleRate);
        this.amplitude = new Smoother(2, 60, sampleRate);
    }

    setParams(p: ChorusParams) {
        this.params = p;
        this.mix.set(p.mix / 100);
        this.delay.set(p.delayMs);
        this.amplitude.set(chorusAmplitude(p));
        for (let voice = 0; voice < p.voices; voice++) {
            ([0, 1] as const).forEach((channel) => {
                const angle = 2 * Math.PI * chorusVoiceOffset(p, voice, channel);
                this.offsetSin[channel * MAX_VOICES + voice] = Math.sin(angle);
                this.offsetCos[channel * MAX_VOICES + voice] = Math.cos(angle);
            });
        }
        this.highCut.setCoefficients(
            biquadCoefficients('lowpass', p.highCutHz, BUTTERWORTH_Q, 0, this.sampleRate),
        );
    }

    process(left: Float32Array, right: Float32Array, frames: number) {
        const p = this.params;
        if (!p) {
            return;
        }
        const ms = this.sampleRate / 1000;
        const step = p.rate / this.sampleRate;
        const voices = p.voices;
        const feedback = p.feedback / 100;
        const offsetSin = this.offsetSin;
        const offsetCos = this.offsetCos;
        const lfo = this.lfo;
        lfo.start(this.phase, step);
        const gain = 1 / Math.sqrt(voices);
        for (let i = 0; i < frames; i++) {
            lfo.advance();
            const delay = this.delay.next();
            const amplitude = this.amplitude.next();
            const mix = this.mix.next();
            for (let channel = 0; channel < 2; channel++) {
                const buffer = channel === 0 ? left : right;
                const line = this.lines[channel];
                const dry = buffer[i];
                let wet = 0;
                let first = 0;
                for (let voice = 0; voice < voices; voice++) {
                    const index = channel * MAX_VOICES + voice;
                    const sweep = lfo.sin * offsetCos[index] + lfo.cos * offsetSin[index];
                    const value = line.read((delay + amplitude * sweep) * ms);
                    if (voice === 0) {
                        first = value;
                    }
                    wet += value;
                }
                line.write(dry + Math.tanh(first * feedback));
                wet = this.highCut.tick(wet * gain, channel);
                buffer[i] = dry * (1 - mix) + wet * mix;
            }
        }
        this.phase = (this.phase + step * frames) % 1;
    }

    reset() {
        this.lines.forEach((line) => line.reset());
        this.highCut.reset();
    }

    /** The LFO phase, so the display can show where the voices are. */
    takeMeters() {
        return [Math.round(this.phase * 1000) / 1000];
    }
}
