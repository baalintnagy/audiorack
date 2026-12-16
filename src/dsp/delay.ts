/** Whole-sample stereo delay that aligns signal paths with different latencies. */
export class StereoDelay {
    private left = new Float32Array(0);
    private right = new Float32Array(0);
    private position = 0;

    /** Current delay in samples. */
    get delay() {
        return this.left.length;
    }

    /** Changes the delay; the buffer is reallocated (and cleared) only when it changes. */
    setDelay(samples: number) {
        const length = Math.max(0, Math.round(samples));
        if (length !== this.left.length) {
            this.left = new Float32Array(length);
            this.right = new Float32Array(length);
            this.position = 0;
        }
    }

    reset() {
        this.left.fill(0);
        this.right.fill(0);
    }

    /** Delays `left`/`right` in place. */
    process(left: Float32Array, right: Float32Array, frames: number) {
        const length = this.left.length;
        if (length === 0) {
            return;
        }
        const bufferLeft = this.left;
        const bufferRight = this.right;
        let position = this.position;
        for (let i = 0; i < frames; i++) {
            const l = left[i];
            const r = right[i];
            left[i] = bufferLeft[position];
            right[i] = bufferRight[position];
            bufferLeft[position] = l;
            bufferRight[position] = r;
            position = position + 1 === length ? 0 : position + 1;
        }
        this.position = position;
    }
}

/** Shortest delay {@link DelayLine.read} interpolates without reading ahead of the writes. */
export const MIN_FRACTIONAL_DELAY = 2;

/**
 * Mono circular buffer read at fractional delays with four-point Hermite interpolation, for
 * delays that move, such as a chorus or a flanger. Read before writing the next sample.
 */
export class DelayLine {
    private buffer: Float32Array;
    private mask: number;
    private position = 0;

    /** Holds at least `maxDelay` samples; the buffer is a power of two, allocated once. */
    constructor(maxDelay: number) {
        const size = Math.pow(2, Math.ceil(Math.log2(Math.max(8, maxDelay + 4))));
        this.buffer = new Float32Array(size);
        this.mask = size - 1;
    }

    /** Longest delay that can be read. */
    get capacity() {
        return this.buffer.length - 4;
    }

    reset() {
        this.buffer.fill(0);
        this.position = 0;
    }

    write(value: number) {
        this.buffer[this.position] = value;
        this.position = (this.position + 1) & this.mask;
    }

    /** The sample written `delay` samples ago: `read(1)` is the last one written. */
    readInteger(delay: number): number {
        return this.buffer[(this.position - delay) & this.mask];
    }

    /**
     * The signal `delay` samples ago, interpolated between samples; clamped to between
     * {@link MIN_FRACTIONAL_DELAY} and the capacity.
     */
    read(delay: number): number {
        const clamped = Math.min(this.capacity, Math.max(MIN_FRACTIONAL_DELAY, delay));
        const whole = Math.floor(clamped);
        const t = 1 - (clamped - whole);
        const buffer = this.buffer;
        const mask = this.mask;
        const base = this.position - whole;
        const y0 = buffer[(base - 2) & mask];
        const y1 = buffer[(base - 1) & mask];
        const y2 = buffer[base & mask];
        const y3 = buffer[(base + 1) & mask];
        const c1 = 0.5 * (y2 - y0);
        const c2 = y0 - 2.5 * y1 + 2 * y2 - 0.5 * y3;
        const c3 = 0.5 * (y3 - y0) + 1.5 * (y1 - y2);
        return ((c3 * t + c2) * t + c1) * t + y1;
    }
}
