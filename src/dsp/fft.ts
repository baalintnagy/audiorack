/** In-place iterative radix-2 complex FFT with precomputed twiddles and bit reversal. */
export class FFT {
    /**
     * The twiddles of each stage side by side, so a stage reads them in order: the stage of
     * butterflies `length` wide starts at `length / 2 - 1` and holds `length / 2` of them. They
     * are the same values as `exp(-2πi k / size)` read with a stride.
     */
    private readonly cos: Float64Array;
    private readonly sin: Float64Array;
    private readonly reversed: Uint32Array;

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
        const cos = this.cos;
        const sin = this.sin;
        for (let length = 2; length <= n; length <<= 1) {
            const half = length >> 1;
            const offset = half - 1;
            for (let start = 0; start < n; start += length) {
                for (let k = 0; k < half; k++) {
                    const wr = cos[offset + k];
                    const wi = sin[offset + k];
                    const a = start + k;
                    const b = a + half;
                    const tr = re[b] * wr - im[b] * wi;
                    const ti = re[b] * wi + im[b] * wr;
                    re[b] = re[a] - tr;
                    im[b] = im[a] - ti;
                    re[a] += tr;
                    im[a] += ti;
                }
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
