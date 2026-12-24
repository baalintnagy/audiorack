import type { EqParams } from '../../shared/effects';
import { BiquadCascade } from '../biquad';
import { eqBandCoefficients, eqListenCoefficients } from '../eq';
import type { Kernel } from './kernel';

export class EqKernel implements Kernel<EqParams> {
    private filters = new Map<string, BiquadCascade>();
    /** Passes only the band being listened to, in place of the bands; set while listening. */
    private listen: { id: string; filter: BiquadCascade } | undefined;

    constructor(private readonly sampleRate: number) {}

    setParams(params: EqParams) {
        const next = new Map<string, BiquadCascade>();
        params.bands.forEach((band) => {
            const filter = this.filters.get(band.id) ?? new BiquadCascade();
            filter.setCoefficients(eqBandCoefficients(band, this.sampleRate));
            next.set(band.id, filter);
        });
        this.filters = next;
        const listened = params.bands.find((band) => band.id === params.listen);
        if (listened) {
            const filter =
                this.listen?.id === listened.id ? this.listen.filter : new BiquadCascade();
            filter.setCoefficients(eqListenCoefficients(listened, this.sampleRate));
            this.listen = { id: listened.id, filter };
        } else {
            this.listen = undefined;
        }
    }

    process(left: Float32Array, right: Float32Array, frames: number) {
        if (this.listen) {
            this.listen.filter.process(left, frames, 0);
            this.listen.filter.process(right, frames, 1);
        } else {
            this.filters.forEach((filter) => {
                filter.process(left, frames, 0);
                filter.process(right, frames, 1);
            });
        }
    }

    reset() {
        this.filters.forEach((filter) => filter.reset());
        this.listen?.filter.reset();
    }
}
