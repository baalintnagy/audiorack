/**
 * A sine and cosine that advance by rotating a phasor each sample instead of calling `Math.sin`:
 * four multiplications, the same values to rounding. `start` sets the phase (in cycles) and the
 * step per sample at the start of each block from the caller's exact phase, so rounding never
 * builds up beyond one block.
 */
export class Phasor {
    sin = 0;
    cos = 1;
    private stepSin = 0;
    private stepCos = 1;

    start(phase: number, step: number) {
        const angle = 2 * Math.PI * phase;
        this.sin = Math.sin(angle);
        this.cos = Math.cos(angle);
        const turn = 2 * Math.PI * step;
        this.stepSin = Math.sin(turn);
        this.stepCos = Math.cos(turn);
    }

    /** Moves on by one step. */
    advance() {
        const sin = this.sin;
        this.sin = sin * this.stepCos + this.cos * this.stepSin;
        this.cos = this.cos * this.stepCos - sin * this.stepSin;
    }
}
