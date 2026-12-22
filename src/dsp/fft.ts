/**
 * In-place iterative radix-2 complex FFT with precomputed twiddles and bit reversal. It runs two
 * stages in each pass over the data, which halves the loads and stores and changes no result.
 */
export class FFT {
    /**
     * The twiddles of each stage side by side, so a stage reads them in order: the stage of
     * butterflies `length` wide starts at `length / 2 - 1` and holds `length / 2` of them. They
     * are the same values as `exp(-2πi k / size)` read with a stride.
     */
    private readonly cos: Float64Array;
    private readonly sin: Float64Array;
    private readonly reversed: Uint32Array;
    /** Whether one stage is left over when they are taken in pairs. */
    private readonly oddStages: boolean;

    constructor(readonly size: number) {
        if (size < 2 || (size & (size - 1)) !== 0) {
            throw new Error(`FFT size must be a power of two, got ${size}`);
        }
        const half = size / 2;
        const cos = Float64Array.from({ length: half }, (_, i) =>
            Math.cos((-2 * Math.PI * i) / size),
        );
        const sin = Float64Array.from({ length: half }, (_, i) =>
            Math.sin((-2 * Math.PI * i) / size),
        );
        this.cos = new Float64Array(size - 1);
        this.sin = new Float64Array(size - 1);
        for (let length = 2; length <= size; length <<= 1) {
            const offset = (length >> 1) - 1;
            const step = size / length;
            for (let k = 0; k < length >> 1; k++) {
                this.cos[offset + k] = cos[k * step];
                this.sin[offset + k] = sin[k * step];
            }
        }
        const bits = Math.log2(size);
        this.oddStages = bits % 2 === 1;
        this.reversed = Uint32Array.from({ length: size }, (_, i) => {
            let value = 0;
            for (let bit = 0; bit < bits; bit++) {
                value = (value << 1) | ((i >> bit) & 1);
            }
            return value;
        });
    }

    forward(re: Float64Array, im: Float64Array) {
        const n = this.size;
        for (let i = 0; i < n; i++) {
            const j = this.reversed[i];
            if (j > i) {
                const r = re[i];
                re[i] = re[j];
                re[j] = r;
                const m = im[i];
                im[i] = im[j];
                im[j] = m;
            }
        }
        let half = 1;
        if (this.oddStages) {
            this.firstStage(re, im);
            half = 2;
        }
        for (; half < n; half *= 4) {
            this.stagePair(re, im, half);
        }
    }

    /** The stage of butterflies two wide, whose only twiddle is 1. */
    private firstStage(re: Float64Array, im: Float64Array) {
        for (let a = 0; a < this.size; a += 2) {
            const b = a + 1;
            const tr = re[b];
            const ti = im[b];
            re[b] = re[a] - tr;
            im[b] = im[a] - ti;
            re[a] += tr;
            im[a] += ti;
        }
    }

    /**
     * The stage of butterflies `2 * half` wide and the one after it. The first joins a with b
     * and c with d, the second a with c and b with d.
     */
    private stagePair(re: Float64Array, im: Float64Array, half: number) {
        const cos = this.cos;
        const sin = this.sin;
        const first = half - 1;
        const second = 2 * half - 1;
        for (let start = 0; start < this.size; start += 4 * half) {
            for (let k = 0; k < half; k++) {
                const a = start + k;
                const b = a + half;
                const c = b + half;
                const d = c + half;

                const wr = cos[first + k];
                const wi = sin[first + k];
                const tbr = re[b] * wr - im[b] * wi;
                const tbi = re[b] * wi + im[b] * wr;
                const tdr = re[d] * wr - im[d] * wi;
                const tdi = re[d] * wi + im[d] * wr;
                const ar = re[a] + tbr;
                const ai = im[a] + tbi;
                const br = re[a] - tbr;
                const bi = im[a] - tbi;
                const cr = re[c] + tdr;
                const ci = im[c] + tdi;
                const dr = re[c] - tdr;
                const di = im[c] - tdi;

                const ur = cos[second + k];
                const ui = sin[second + k];
                const vr = cos[second + k + half];
                const vi = sin[second + k + half];
                const tcr = cr * ur - ci * ui;
                const tci = cr * ui + ci * ur;
                const ter = dr * vr - di * vi;
                const tei = dr * vi + di * vr;
                re[a] = ar + tcr;
                im[a] = ai + tci;
                re[c] = ar - tcr;
                im[c] = ai - tci;
                re[b] = br + ter;
                im[b] = bi + tei;
                re[d] = br - ter;
                im[d] = bi - tei;
            }
        }
    }
}

export function hannWindow(size: number): Float64Array {
    return Float64Array.from(
        { length: size },
        (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (size - 1)),
    );
}
