import type { EffectType } from '../shared/effects';
import type { SignalReading } from '../shared/messages';
import { SPECTRUM_BINS } from '../shared/spectrum';
import { SpectrumPair, SpectrumTap } from './kernels/analyzers';
import { LevelMeter } from './meter';
import { roundTo } from './util';

/**
 * The spectra an effect's display draws behind its curves: what comes out of it, and for the
 * effects that shape the spectrum what goes in as well, overlaid. Others draw none, so their
 * probes skip the FFTs. The denoiser draws its own, from its readings.
 */
const SPECTRA: Partial<Record<EffectType, 'post' | 'both'>> = {
    eq: 'both',
    filter: 'post',
    deesser: 'both',
    bassboost: 'both',
    multiband: 'both',
    saturator: 'both',
    delay: 'post',
    phaser: 'post',
    // Its mono sum, which the generated side is made from and leaves as it was.
    stereoizer: 'post',
    pitch: 'both',
    distortion: 'both',
    vinyl: 'both',
};

const FFT_SIZE = 4096;
/** Share of the previous spectrum kept in each new one, as Web Audio analysers smooth theirs. */
const SMOOTHING = 0.8;

/**
 * Smooths successive spectra over time on linear magnitudes so they read calmly, like an
 * AnalyserNode with the same smoothing.
 */
class SpectrumSmoothing {
    private readonly smoothed = new Float32Array(SPECTRUM_BINS);

    apply(latest: number[]): number[] {
        return latest.map((db, index) => {
            const magnitude =
                this.smoothed[index] * SMOOTHING + Math.pow(10, db / 20) * (1 - SMOOTHING);
            this.smoothed[index] = magnitude;
            return roundTo(20 * Math.log10(Math.max(magnitude, 1e-7)), 1);
        });
    }

    reset() {
        this.smoothed.fill(0);
    }
}

/** The spectra a probe records: of the output alone, or of the input and output together. */
type ProbeSpectra =
    | { kind: 'post'; tap: SpectrumTap; post: SpectrumSmoothing }
    | { kind: 'both'; pair: SpectrumPair; pre: SpectrumSmoothing; post: SpectrumSmoothing };

/** What a probe records besides levels: no spectra, the output's, or the input's and output's. */
type SpectraKind = 'post' | 'both' | undefined;

/** The spectra an effect's display draws; see {@link SPECTRA}. */
export function effectSpectra(type: EffectType): SpectraKind {
    return SPECTRA[type];
}

function probeSpectra(kind: SpectraKind, sampleRate: number): ProbeSpectra | undefined {
    switch (kind) {
        case 'post': {
            const tap = new SpectrumTap(sampleRate, SPECTRUM_BINS);
            tap.setParams({ channel: 'mono', fftSize: FFT_SIZE });
            return { kind: 'post', tap, post: new SpectrumSmoothing() };
        }
        case 'both':
            return {
                kind: 'both',
                pair: new SpectrumPair(sampleRate, SPECTRUM_BINS, FFT_SIZE),
                pre: new SpectrumSmoothing(),
                post: new SpectrumSmoothing(),
            };
        case undefined:
            return undefined;
    }
}

/**
 * Watches one effect's or group's own signal, on its way in and on its way out: levels always, and the
 * spectra its display draws. See {@link SignalReading}.
 */
export class SignalProbe {
    private readonly input = new LevelMeter();
    private readonly output = new LevelMeter();
    private readonly spectra: ProbeSpectra | undefined;

    constructor(spectra: SpectraKind, sampleRate: number) {
        this.spectra = probeSpectra(spectra, sampleRate);
    }

    /** Whether its readings include spectra, which take FFTs to compute. */
    get hasSpectra(): boolean {
        return this.spectra !== undefined;
    }

    /** Call with the block before the effect processes it. */
    observeInput(left: Float32Array, right: Float32Array, frames: number) {
        this.input.add(left, right, frames);
        if (this.spectra?.kind === 'both') {
            this.spectra.pair.writeFirst(left, right, frames);
        }
    }

    /** Call with the block the effect produced. */
    observeOutput(left: Float32Array, right: Float32Array, frames: number) {
        this.output.add(left, right, frames);
        if (this.spectra?.kind === 'both') {
            this.spectra.pair.writeSecond(left, right, frames);
        } else if (this.spectra?.kind === 'post') {
            this.spectra.tap.process(left, right, frames);
        }
    }

    /**
     * The levels since the previous call, and the spectra when `spectra` is set, as only a
     * display that shows them needs them. The spectra keep recording either way, so they are
     * ready at once when asked for.
     */
    take(spectra: boolean): SignalReading {
        const levels = { input: this.input.take(), output: this.output.take() };
        const recorded = this.spectra;
        if (!spectra || !recorded) {
            return levels;
        }
        if (recorded.kind === 'post') {
            return { ...levels, post: recorded.post.apply(recorded.tap.takeMeters()) };
        }
        const [pre, post] = recorded.pair.take();
        return { ...levels, pre: recorded.pre.apply(pre), post: recorded.post.apply(post) };
    }

    reset() {
        if (this.spectra?.kind === 'both') {
            this.spectra.pair.reset();
            this.spectra.pre.reset();
        } else {
            this.spectra?.tap.reset();
        }
        this.spectra?.post.reset();
    }
}
