import { DelayLine } from './delay';

/** Schroeder all-pass with an integer delay. */
export class Diffuser {
    private readonly line: DelayLine;
    delay = 1;

    constructor(maxDelay: number) {
        this.line = new DelayLine(maxDelay);
    }

    tick(x: number, g: number): number {
        const delayed = this.line.readInteger(this.delay);
        const w = x + g * delayed;
        this.line.write(w);
        return delayed - g * w;
    }

    reset() {
        this.line.reset();
    }
}
