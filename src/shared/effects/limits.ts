/** How many bands, branches and effects the rack allows, and where crossovers start. */

export const MAX_EQ_BANDS = 12;

export const MIN_BRANCHES = 2;
export const MAX_BRANCHES = 12;
/**
 * The most bands of a band split. Its crossovers keep the bands in phase by passing each band
 * through all-pass copies of the crossovers above it, which costs more with every band.
 */
export const MAX_SPLIT_BANDS = 6;
/** Smallest ratio between neighbouring crossovers. */
export const CROSSOVER_MIN_GAP = 1.25;

/** Crossovers that spread `bands` bands over the range where music has its energy. */
export function defaultCrossovers(bands: number): number[] {
    const presets: Record<number, number[]> = {
        2: [800],
        3: [200, 2500],
        4: [150, 1000, 5000],
        5: [120, 500, 2000, 6000],
        6: [100, 350, 1200, 3500, 9000],
    };
    return [...(presets[bands] ?? [])];
}
