import type { VinylParams } from '../../../shared/effects';

/** Pitch deviations the trace can span either way, in cents: the first that fits the settings. */
const TRACE_SPANS = [15, 30, 60, 120, 250, 500];
/** About the deepest bend in cents at full wow, flutter and warp (see `VinylKernel`). */
const WOW_CENTS = 90;
const FLUTTER_CENTS = 26;
const WARP_CENTS = { vinyl: 250, tape: 145 } as const;

/** The trace's span in cents either way, wide enough for the bends the settings can make. */
export function traceSpan({ mode, wow, flutter, warp }: VinylParams): number {
    const deepest = (wow * WOW_CENTS + flutter * FLUTTER_CENTS + warp * WARP_CENTS[mode]) / 100;
    return TRACE_SPANS.find((span) => span >= deepest) ?? TRACE_SPANS[TRACE_SPANS.length - 1];
}
