/** The rack: a chain of effects and parallel groups, and the state stored for it. */

import type { Effect } from './params';

/** One signal path of a parallel group: a serial chain of effects with its own level. */
export interface ParallelBranch {
    id: string;
    gainDb: number;
    /** -100 (left) to 100 (right), constant power. */
    pan: number;
    mute: boolean;
    /** While any branch is soloed, only soloed branches are heard. */
    solo: boolean;
    /** Inverts the polarity of the branch. */
    invert: boolean;
    /** Stereo width of the branch's output in percent: 0 is mono, 100 unchanged. */
    width: number;
    /** An empty branch passes the dry signal. */
    effects: Effect[];
    /** The branch's own color as `#rrggbb`, replacing the one it gets by its place. */
    color?: string;
}

/** Splits the signal into branches that are processed side by side and summed. */
export interface ParallelGroup {
    id: string;
    type: 'parallel';
    bypass: boolean;
    /** Accent color chosen by the user (`#rrggbb`); the group's default when absent. */
    color?: string;
    branches: ParallelBranch[];
    /**
     * Present for a band split: ascending crossover frequencies, one fewer than the branches.
     * Each branch then receives its own band of the input, low to high, instead of all of it.
     */
    crossovers?: number[];
}

export type ChainItem = Effect | ParallelGroup;

export interface RackState {
    version: 2;
    bypass: boolean;
    inputDb: number;
    outputDb: number;
    chain: ChainItem[];
}

export function isParallelGroup(item: ChainItem): item is ParallelGroup {
    return item.type === 'parallel';
}

/** Whether the group splits its input into frequency bands, one per branch. */
export function isBandSplit(group: ParallelGroup): boolean {
    return group.crossovers !== undefined;
}
