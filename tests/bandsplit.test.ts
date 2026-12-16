import { describe, expect, it } from 'vitest';
import { RackProcessor } from '../src/dsp/rack';
import { addBranch, removeBranch, setBandSplit } from '../src/shared/chain';
import {
    MAX_SPLIT_BANDS,
    createBandSplit,
    createBranch,
    createParallelGroup,
    defaultCrossovers,
    defaultRack,
    itemInfo,
    type ParallelGroup,
} from '../src/shared/effects';
import { normalizeRack } from '../src/shared/normalize';
import { SAMPLE_RATE, db, processStereo, rms, sine } from './helpers';

function rackWith(group: ParallelGroup) {
    const rack = new RackProcessor(SAMPLE_RATE);
    rack.setRack({ ...defaultRack(), chain: [group] });
    return rack;
}

function run(group: ParallelGroup, left: Float32Array, right = left) {
    const rack = rackWith(group);
    return processStereo(left, right, (l, r, frames) => rack.process(l, r, frames));
}

/** Level change in dB of a sine through the group, measured after the filters settle. */
function gainAt(group: ParallelGroup, frequency: number) {
    const input = sine(frequency, 0.5);
    const [output] = run(group, input);
    const settled = 0.25 * SAMPLE_RATE;
    return db(rms(output, settled) / rms(input, settled));
}

describe('band split', () => {
    it('sums its empty bands back to the input with a flat magnitude', () => {
        const group = createBandSplit(4);
        [60, 150, 1000, 5000, 12000].forEach((frequency) => {
            expect(Math.abs(gainAt(group, frequency))).toBeLessThan(0.1);
        });
    });

    it('feeds each branch only its own band', () => {
        const split = createBandSplit(3);
        const soloLow: ParallelGroup = {
            ...split,
            branches: split.branches.map((branch, index) => ({ ...branch, solo: index === 0 })),
        };
        expect(gainAt(soloLow, 60)).toBeGreaterThan(-1);
        expect(gainAt(soloLow, 8000)).toBeLessThan(-40);
    });

    it('folds a branch to mono at zero width', () => {
        const split = createBandSplit(2);
        const mono: ParallelGroup = {
            ...split,
            branches: split.branches.map((branch) => ({ ...branch, width: 0 })),
        };
        const [left, right] = run(mono, sine(440, 0.2), new Float32Array(SAMPLE_RATE * 0.2));
        const difference = left.reduce(
            (max, value, i) => Math.max(max, Math.abs(value - right[i])),
            0,
        );
        expect(difference).toBeLessThan(1e-6);
        expect(rms(left)).toBeGreaterThan(0.1);
    });

    it('is shown as a band split', () => {
        expect(itemInfo(createBandSplit()).label).toBe('Band Split');
        expect(itemInfo(createParallelGroup()).label).toBe('Parallel');
    });
});

describe('band split editing', () => {
    it('adds a band by splitting the widest one, keeping the others', () => {
        const split = createBandSplit(2);
        const grown = addBranch(split);
        expect(grown.branches).toHaveLength(3);
        expect(grown.crossovers).toHaveLength(2);
        expect(grown.branches[0].id).toBe(split.branches[0].id);
        expect(grown.branches[2].id).toBe(split.branches[1].id);
        expect(grown.crossovers?.[1]).toBe(800);
    });

    it('stops at the band limit', () => {
        let group = createBandSplit(MAX_SPLIT_BANDS);
        group = addBranch(group);
        expect(group.branches).toHaveLength(MAX_SPLIT_BANDS);
    });

    it('hands a removed band to its neighbour', () => {
        const split = createBandSplit(3);
        // The band above takes over the removed band's range; the top band hands it down.
        const low = removeBranch(split, split.branches[0].id);
        expect(low.crossovers).toEqual([2500]);
        const middle = removeBranch(split, split.branches[1].id);
        expect(middle.crossovers).toEqual([200]);
        const top = removeBranch(split, split.branches[2].id);
        expect(top.crossovers).toEqual([200]);
    });

    it('switches between parallel and bands', () => {
        const parallel = createParallelGroup([createBranch(), createBranch(), createBranch()]);
        const split = setBandSplit(parallel, true);
        expect(split.crossovers).toEqual(defaultCrossovers(3));
        expect(setBandSplit(split, false).crossovers).toBeUndefined();
        const wide = createParallelGroup(
            Array.from({ length: MAX_SPLIT_BANDS + 1 }, () => createBranch()),
        );
        expect(setBandSplit(wide, true).crossovers).toBeUndefined();
    });
});

describe('band split state', () => {
    it('repairs crossovers that do not match the bands and keeps at most six bands', () => {
        const [group] = normalizeRack({
            version: 2,
            chain: [
                {
                    type: 'parallel',
                    crossovers: [3000, 3100],
                    branches: Array.from({ length: 9 }, () => ({})),
                },
            ],
        }).chain;
        expect(group.type === 'parallel' && group.branches).toHaveLength(MAX_SPLIT_BANDS);
        expect(group.type === 'parallel' && group.crossovers).toEqual(
            defaultCrossovers(MAX_SPLIT_BANDS),
        );
        expect(group.type === 'parallel' && group.branches[0].width).toBe(100);
    });

    it('keeps plain parallel groups without crossovers', () => {
        const [group] = normalizeRack({
            version: 2,
            chain: [{ type: 'parallel', branches: [{}, {}] }],
        }).chain;
        expect(group.type === 'parallel' && group.crossovers).toBeUndefined();
    });
});
