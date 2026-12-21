/** How the spectrum analyzers read out a frequency and level the spectrum for display. */

const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

/** The note nearest `frequency`, as `A4`, with how many cents it lies off, as `A4 +12c`. */
export function noteName(frequency: number): string {
    const midi = 69 + 12 * Math.log2(frequency / 440);
    const nearest = Math.round(midi);
    const cents = Math.round((midi - nearest) * 100);
    const name = `${NOTES[((nearest % 12) + 12) % 12]}${Math.floor(nearest / 12) - 1}`;
    return cents === 0 ? name : `${name} ${cents > 0 ? '+' : ''}${cents}c`;
}

/** Applies the display tilt that makes typical program material read roughly flat. */
export function tilted(db: number, frequency: number, tilt: number) {
    return db + tilt * Math.log2(frequency / 1000);
}
