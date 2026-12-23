import { BUTTERWORTH_Q, Biquad, biquadCoefficients } from './biquad';

/** Up to here the low cut is off, and from here the high cut: the ends of their knobs. */
const LOW_CUT_OFF_HZ = 20.5;
const HIGH_CUT_OFF_HZ = 19_900;

export interface DetectorFilterParams {
    sidechainHpHz: number;
    sidechainLpHz: number;
}

/**
 * Limits what a dynamics effect's detector listens to, without filtering the audio itself: a low
 * cut and a high cut at 12 dB per octave, each skipped at the end of its range.
 */
export class DetectorFilter {
    private readonly lowCut = new Biquad();
    private readonly highCut = new Biquad();
    private lowCutEnabled = false;
    private highCutEnabled = false;

    constructor(private readonly sampleRate: number) {}

    setParams({ sidechainHpHz, sidechainLpHz }: DetectorFilterParams) {
        this.lowCutEnabled = sidechainHpHz > LOW_CUT_OFF_HZ;
        this.highCutEnabled = sidechainLpHz < HIGH_CUT_OFF_HZ;
        this.lowCut.setCoefficients(
            biquadCoefficients('highpass', sidechainHpHz, BUTTERWORTH_Q, 0, this.sampleRate),
        );
        this.highCut.setCoefficients(
            biquadCoefficients('lowpass', sidechainLpHz, BUTTERWORTH_Q, 0, this.sampleRate),
        );
    }

    tick(x: number, channel: number): number {
        const cut = this.lowCutEnabled ? this.lowCut.tick(x, channel) : x;
        return this.highCutEnabled ? this.highCut.tick(cut, channel) : cut;
    }

    reset() {
        this.lowCut.reset();
        this.highCut.reset();
    }
}
