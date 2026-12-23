import type { CompressorParams } from '../../shared/effects';
import { DetectorFilter } from '../detector';
import { DynamicsCore, autoMakeupDb } from '../dynamics';
import { Smoother, dbToGain } from '../util';
import type { Kernel } from './kernel';

export class CompressorKernel implements Kernel<CompressorParams> {
    private readonly core: DynamicsCore;
    private readonly detector: DetectorFilter;
    private readonly makeup: Smoother;
    private readonly mix: Smoother;

    constructor(sampleRate: number) {
        this.detector = new DetectorFilter(sampleRate);
        this.core = new DynamicsCore(sampleRate);
        this.makeup = new Smoother(1, 20, sampleRate);
        this.mix = new Smoother(1, 20, sampleRate);
    }

    setParams(p: CompressorParams) {
        this.core.configure(p);
        this.detector.setParams(p);
        const makeupDb = p.makeupDb + (p.autoMakeup ? autoMakeupDb(p.thresholdDb, p.ratio) : 0);
        this.makeup.set(dbToGain(makeupDb));
        this.mix.set(p.mix / 100);
    }

    process(left: Float32Array, right: Float32Array, frames: number) {
        for (let i = 0; i < frames; i++) {
            const l = left[i];
            const r = right[i];
            const gain = this.core.gain(this.detector.tick(l, 0), this.detector.tick(r, 1));
            const mix = this.mix.next();
            const wet = gain * this.makeup.next() * mix + (1 - mix);
            left[i] = l * wet;
            right[i] = r * wet;
        }
    }

    reset() {
        this.core.reset();
        this.detector.reset();
    }

    takeMeters() {
        return [this.core.takePeakReduction()];
    }
}
