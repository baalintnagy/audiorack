/** Reads a stored rack back: its chain, parallel groups and branches, within the rack limits. */

import {
    CROSSOVER_MIN_GAP,
    MAX_BRANCHES,
    MAX_SPLIT_BANDS,
    MIN_BRANCHES,
    createBranch,
    createId,
    defaultCrossovers,
    defaultRack,
    isParallelGroup,
    type ChainItem,
    type Effect,
    type ParallelBranch,
    type ParallelGroup,
    type RackState,
} from '../effects';
import { isRecord } from '../guards';
import { accentColor, bool, id, type Loose, num } from './fields';
import { normalizeEffect } from './effect';

/** Maximum number of effects in the rack, counting those inside parallel branches. */
export const MAX_CHAIN_LENGTH = 16;
export const MAX_PARALLEL_GROUPS = 4;

/** Tracks how many effects and groups may still be added while normalizing a rack. */
class Budget {
    constructor(
        private effects: number,
        private groups: number,
    ) {}

    takeEffects(effects: Effect[]): Effect[] {
        const kept = effects.slice(0, this.effects);
        this.effects -= kept.length;
        return kept;
    }

    takeGroup(): boolean {
        if (this.groups === 0) {
            return false;
        }
        this.groups--;
        return true;
    }
}

function normalizeEffects(raw: unknown): Effect[] {
    return (Array.isArray(raw) ? raw : [])
        .slice(0, MAX_CHAIN_LENGTH)
        .map(normalizeEffect)
        .filter((effect): effect is Effect => effect !== undefined);
}

function normalizeBranch(raw: unknown, budget: Budget): ParallelBranch {
    const branch = isRecord(raw) ? raw : {};
    return {
        id: id(branch.id),
        gainDb: num(branch.gainDb, 'branchGainDb'),
        pan: num(branch.pan, 'pan'),
        mute: bool(branch.mute, false),
        solo: bool(branch.solo, false),
        invert: bool(branch.invert, false),
        width: num(branch.width, 'branchWidth'),
        effects: budget.takeEffects(normalizeEffects(branch.effects)),
        ...accentColor(branch.color),
    };
}

/**
 * A band split's crossovers: one fewer than its bands, ascending and at least
 * {@link CROSSOVER_MIN_GAP} apart, or the defaults for that many bands.
 */
function normalizeCrossovers(raw: unknown, bands: number): number[] {
    const values = (Array.isArray(raw) ? raw : [])
        .map((value) => num(value, 'crossover'))
        .sort((a, b) => a - b);
    const spaced = values.every(
        (value, index) => index === 0 || value >= values[index - 1] * CROSSOVER_MIN_GAP,
    );
    return values.length === bands - 1 && spaced ? values : defaultCrossovers(bands);
}

function normalizeGroup(raw: Loose, budget: Budget): ParallelGroup | undefined {
    if (!budget.takeGroup()) {
        return undefined;
    }
    const split = Array.isArray(raw.crossovers);
    const branches = (Array.isArray(raw.branches) ? raw.branches : [])
        .slice(0, split ? MAX_SPLIT_BANDS : MAX_BRANCHES)
        .map((branch) => normalizeBranch(branch, budget));
    const padding = Array.from({ length: Math.max(0, MIN_BRANCHES - branches.length) }, () =>
        createBranch(),
    );
    const all = [...branches, ...padding];
    return {
        id: id(raw.id),
        type: 'parallel',
        bypass: bool(raw.bypass, false),
        ...accentColor(raw.color),
        branches: all,
        ...(split ? { crossovers: normalizeCrossovers(raw.crossovers, all.length) } : {}),
    };
}

function normalizeItem(raw: unknown, budget: Budget): ChainItem | undefined {
    if (isRecord(raw) && raw.type === 'parallel') {
        return normalizeGroup(raw, budget);
    }
    const effect = normalizeEffect(raw);
    return effect ? budget.takeEffects([effect])[0] : undefined;
}

/** Gives every effect, group and branch an id that is unique within the rack. */
function withUniqueIds(chain: ChainItem[]): ChainItem[] {
    const seen = new Set<string>();
    const unique = <T extends { id: string }>(item: T): T => {
        const result = seen.has(item.id) ? { ...item, id: createId() } : item;
        seen.add(result.id);
        return result;
    };
    return chain.map((item) =>
        isParallelGroup(item)
            ? unique({
                  ...item,
                  branches: item.branches.map((branch) =>
                      unique({ ...branch, effects: branch.effects.map(unique) }),
                  ),
              })
            : unique(item),
    );
}

/** Validates untrusted rack state from storage, presets or imported files. */
export function normalizeRack(raw: unknown): RackState {
    if (!isRecord(raw)) {
        return defaultRack();
    }
    const budget = new Budget(MAX_CHAIN_LENGTH, MAX_PARALLEL_GROUPS);
    const chain = (Array.isArray(raw.chain) ? raw.chain : [])
        .map((item) => normalizeItem(item, budget))
        .filter((item): item is ChainItem => item !== undefined);
    return {
        version: 2,
        bypass: bool(raw.bypass, false),
        inputDb: num(raw.inputDb, 'masterDb'),
        outputDb: num(raw.outputDb, 'masterDb'),
        chain: withUniqueIds(chain),
    };
}
