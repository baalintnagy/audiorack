/**
 * Accumulates stereo peak and RMS levels between reads. `add` runs for every effect on every
 * audio block, so it keeps its state in plain fields and allocates nothing.
 */
export class LevelMeter {
    private peakLeft = 0;
    private peakRight = 0;
    private squaresLeft = 0;
    private squaresRight = 0;
    private count = 0;

    add(left: Float32Array, right: Float32Array, frames: number) {
        let peak = this.peakLeft;
        let squares = this.squaresLeft;
        for (let i = 0; i < frames; i++) {
            const value = left[i];
            const magnitude = Math.abs(value);
            if (magnitude > peak) {
                peak = magnitude;
            }
            squares += value * value;
        }
        this.peakLeft = peak;
        this.squaresLeft = squares;
        peak = this.peakRight;
        squares = this.squaresRight;
        for (let i = 0; i < frames; i++) {
            const value = right[i];
            const magnitude = Math.abs(value);
            if (magnitude > peak) {
                peak = magnitude;
            }
            squares += value * value;
        }
        this.peakRight = peak;
        this.squaresRight = squares;
        this.count += frames;
    }

    take(): { peak: [number, number]; rms: [number, number] } {
        const count = Math.max(this.count, 1);
        const result = {
            peak: [this.peakLeft, this.peakRight] as [number, number],
            rms: [Math.sqrt(this.squaresLeft / count), Math.sqrt(this.squaresRight / count)] as [
                number,
                number,
            ],
        };
        this.peakLeft = 0;
        this.peakRight = 0;
        this.squaresLeft = 0;
        this.squaresRight = 0;
        this.count = 0;
        return result;
    }
}
