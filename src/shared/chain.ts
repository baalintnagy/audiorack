import {
    CROSSOVER_MIN_GAP,
    MAX_BRANCHES,
    MAX_SPLIT_BANDS,
    MIN_BRANCHES,
    createBranch,
    defaultCrossovers,
    isBandSplit,
    isParallelGroup,
    type ChainItem,
    type Effect,
    type ParallelBranch,
    type ParallelGroup,
} from './effects';
import { MAX_CHAIN_LENGTH, MAX_PARALLEL_GROUPS } from './normalize';

/** Addresses one branch of a parallel group. */
export interface BranchRef {
    groupId: string;
    branchId: string;
}

/**
 * An insertion point in a serial lane: the main chain when `branch` is omitted, otherwise
 * the effects of one parallel branch. `index` counts the items currently in that lane.
 */
export interface ChainPosition {
    branch?: BranchRef;
    index: number;
}

/** Every effect in the rack, in processing order within each lane. */
export function allEffects(chain: ChainItem[]): Effect[] {
    return chain.flatMap((item) =>
        isParallelGroup(item) ? item.branches.flatMap((branch) => branch.effects) : [item],
    );
}

export function countEffects(chain: ChainItem[]): number {
    return allEffects(chain).length;
}

export function countGroups(chain: ChainItem[]): number {
    return chain.filter(isParallelGroup).length;
}

/** Whether `item` fits within the rack's effect and group limits. */
export function canInsert(chain: ChainItem[], item: ChainItem): boolean {
    if (!isParallelGroup(item)) {
        return countEffects(chain) < MAX_CHAIN_LENGTH;
    }
    return (
        countGroups(chain) < MAX_PARALLEL_GROUPS &&
        countEffects(chain) + countEffects([item]) <= MAX_CHAIN_LENGTH
    );
}

export function findItem(chain: ChainItem[], id: string): ChainItem | undefined {
    return chain.find((item) => item.id === id) ?? allEffects(chain).find((item) => item.id === id);
}

export function locate(chain: ChainItem[], id: string): ChainPosition | undefined {
    const index = chain.findIndex((item) => item.id === id);
    if (index >= 0) {
        return { index };
    }
    return chain
        .filter(isParallelGroup)
        .flatMap((group) =>
            group.branches.map((branch) => ({
                branch: { groupId: group.id, branchId: branch.id },
                index: branch.effects.findIndex((effect) => effect.id === id),
            })),
        )
        .find((position) => position.index >= 0);
}

/** Item ids in the order the chain strip shows them: each group before its branches' effects. */
export function displayOrder(chain: ChainItem[]): string[] {
    return chain.flatMap((item) =>
        isParallelGroup(item)
            ? [item.id, ...allEffects([item]).map((effect) => effect.id)]
            : [item.id],
    );
}

/**
 * Every item of the chain in the side panel's custom `order`. Ids no longer in the chain drop out,
 * and an item the order does not hold yet, such as one just added, goes right after the item
 * before it in display order, or first. An empty order is display order.
 */
export function arrangePanels(chain: ChainItem[], order: readonly string[]): string[] {
    const all = displayOrder(chain);
    const present = new Set(all);
    const arranged = [...new Set(order)].filter((id) => present.has(id));
    const placed = new Set(arranged);
    all.forEach((id, index) => {
        if (!placed.has(id)) {
            // The item before it in display order is placed by now.
            const before = index === 0 ? -1 : arranged.indexOf(all[index - 1]);
            arranged.splice(before + 1, 0, id);
            placed.add(id);
        }
    });
    return arranged;
}

/** Whether the custom `order` places the chain's items differently from display order. */
export function isCustomPanelOrder(chain: ChainItem[], order: readonly string[]): boolean {
    return order.length > 0 && arrangePanels(chain, order).join() !== displayOrder(chain).join();
}

/**
 * The items open as panels when several are shown: `shown` (pinned items and the selection) in
 * the side panel's custom `order`, by default display order, so they read like the chain strip,
 * left to right and each group top-down. Ids no longer in the chain are left out.
 */
export function panelOrder(
    chain: ChainItem[],
    shown: Iterable<string | undefined>,
    order: readonly string[] = [],
): string[] {
    const wanted = new Set(shown);
    return arrangePanels(chain, order).filter((id) => wanted.has(id));
}

/**
 * The custom order after moving the panel at `from` among the `shown` panels to the insertion
 * point `to` among them (0 before the first, `shown.length` after the last). Panels that are not
 * shown keep their place. Returns an empty order when the result is display order again.
 */
export function movePanel(
    chain: ChainItem[],
    order: readonly string[],
    shown: readonly string[],
    from: number,
    to: number,
): string[] {
    const target = Math.min(Math.max(to, 0), shown.length);
    const id = shown[from];
    // Dropping a panel right before or after itself leaves it where it is.
    if (id === undefined || target === from || target === from + 1) {
        return [...order];
    }
    const rest = arrangePanels(chain, order).filter((other) => other !== id);
    const at =
        target < shown.length
            ? rest.indexOf(shown[target])
            : rest.indexOf(shown[shown.length - 1]) + 1;
    const moved = [...rest.slice(0, at), id, ...rest.slice(at)];
    return moved.join() === displayOrder(chain).join() ? [] : moved;
}

/**
 * The item `step` places from `id` in display order, stopping at either end. Without a shown
 * `id`, stepping forward starts at the first item and stepping back at the last.
 */
export function stepSelection(
    chain: ChainItem[],
    id: string | undefined,
    step: number,
): string | undefined {
    const order = displayOrder(chain);
    const found = id === undefined ? -1 : order.indexOf(id);
    // Without a selection, start just outside the end the step moves away from.
    const index = found >= 0 ? found : step > 0 ? -1 : order.length;
    return order[Math.min(order.length - 1, Math.max(0, index + step))];
}

/** The insertion point right after `id`, or the end of the main chain. */
function positionAfter(chain: ChainItem[], id: string | undefined): ChainPosition {
    const position = id === undefined ? undefined : locate(chain, id);
    return position ? { ...position, index: position.index + 1 } : { index: chain.length };
}

/** Where to add `item` after `id`: groups go after the group containing a branch position. */
export function insertionPoint(
    chain: ChainItem[],
    item: ChainItem,
    id: string | undefined,
): ChainPosition {
    const position = positionAfter(chain, id);
    return isParallelGroup(item) && position.branch
        ? positionAfter(chain, position.branch.groupId)
        : position;
}

function mapBranches(
    chain: ChainItem[],
    update: (branch: ParallelBranch, group: ParallelGroup) => ParallelBranch,
): ChainItem[] {
    return chain.map((item) =>
        isParallelGroup(item)
            ? { ...item, branches: item.branches.map((branch) => update(branch, item)) }
            : item,
    );
}

function insertAt<T>(items: T[], item: T, index: number): T[] {
    const at = Math.min(Math.max(index, 0), items.length);
    return [...items.slice(0, at), item, ...items.slice(at)];
}

export function mapEffect(
    chain: ChainItem[],
    id: string,
    update: (effect: Effect) => Effect,
): ChainItem[] {
    const replace = (effect: Effect) => (effect.id === id ? update(effect) : effect);
    return mapBranches(chain, (branch) => ({
        ...branch,
        effects: branch.effects.map(replace),
    })).map((item) => (isParallelGroup(item) ? item : replace(item)));
}

export function mapGroup(
    chain: ChainItem[],
    id: string,
    update: (group: ParallelGroup) => ParallelGroup,
): ChainItem[] {
    return chain.map((item) => (isParallelGroup(item) && item.id === id ? update(item) : item));
}

/** Flips the bypass of the effect or parallel group `id`. */
export function toggleBypass(chain: ChainItem[], id: string): ChainItem[] {
    const flip = <T extends ChainItem>(item: T): T => ({ ...item, bypass: !item.bypass });
    return mapGroup(mapEffect(chain, id, flip), id, flip);
}

/** Sets the accent color of the effect or parallel group `id`; undefined restores the default. */
export function setColor(chain: ChainItem[], id: string, color: string | undefined): ChainItem[] {
    const paint = <T extends ChainItem>(item: T): T => {
        const { color: _previous, ...rest } = item;
        return (color === undefined ? rest : { ...rest, color }) as T;
    };
    return mapGroup(mapEffect(chain, id, paint), id, paint);
}

/**
 * Makes the history displays of the effect `id` run on without gaps, or leave a gap for the time
 * they did not see again.
 */
export function setContinuous(chain: ChainItem[], id: string, continuous: boolean): ChainItem[] {
    return mapEffect(chain, id, (effect) => {
        const { continuous: _previous, ...rest } = effect;
        // Dropping a field common to every effect keeps the type; TypeScript loses track of it.
        return (continuous ? { ...rest, continuous: true } : rest) as Effect;
    });
}

export function removeItem(chain: ChainItem[], id: string): ChainItem[] {
    return mapBranches(
        chain.filter((item) => item.id !== id),
        (branch) => ({ ...branch, effects: branch.effects.filter((effect) => effect.id !== id) }),
    );
}

/** Inserts an item; parallel groups can only be placed in the main chain. */
export function insertItem(
    chain: ChainItem[],
    item: ChainItem,
    position: ChainPosition,
): ChainItem[] {
    const target = position.branch;
    if (!target) {
        return insertAt(chain, item, position.index);
    }
    if (isParallelGroup(item)) {
        return chain;
    }
    return mapBranches(chain, (branch, group) =>
        group.id === target.groupId && branch.id === target.branchId
            ? { ...branch, effects: insertAt(branch.effects, item, position.index) }
            : branch,
    );
}

/** Whether two positions address the same lane: the main chain or one branch. */
export function sameLane(a: ChainPosition, b: ChainPosition): boolean {
    return a.branch?.groupId === b.branch?.groupId && a.branch?.branchId === b.branch?.branchId;
}

/** Moves an item to an insertion point given relative to the lane before the move. */
export function moveItem(chain: ChainItem[], id: string, position: ChainPosition): ChainItem[] {
    const item = findItem(chain, id);
    const from = locate(chain, id);
    if (!item || !from || (isParallelGroup(item) && position.branch)) {
        return chain;
    }
    const shift = sameLane(from, position) && from.index < position.index ? 1 : 0;
    return insertItem(removeItem(chain, id), item, {
        ...position,
        index: position.index - shift,
    });
}

/** Replaces a parallel group with its effects in series, branch after branch. */
export function ungroup(chain: ChainItem[], id: string): ChainItem[] {
    return chain.flatMap((item) =>
        isParallelGroup(item) && item.id === id
            ? item.branches.flatMap((branch) => branch.effects)
            : [item],
    );
}

/** The most branches `group` can have: fewer for a band split. */
export function branchLimit(group: ParallelGroup): number {
    return isBandSplit(group) ? MAX_SPLIT_BANDS : MAX_BRANCHES;
}

/**
 * Adds an empty branch. A band split gains a band by splitting its widest one in the middle,
 * where the new branch goes, so the other bands keep their effects and ranges.
 */
export function addBranch(group: ParallelGroup): ParallelGroup {
    if (group.branches.length >= branchLimit(group)) {
        return group;
    }
    const crossovers = group.crossovers;
    if (crossovers === undefined) {
        return { ...group, branches: [...group.branches, createBranch()] };
    }
    const edges = [20, ...crossovers, 20000];
    const ratios = edges.slice(1).map((edge, index) => edge / edges[index]);
    const widest = ratios.indexOf(Math.max(...ratios));
    if (ratios[widest] < CROSSOVER_MIN_GAP * CROSSOVER_MIN_GAP) {
        return group;
    }
    const middle = Math.sqrt(edges[widest] * edges[widest + 1]);
    return {
        ...group,
        branches: [
            ...group.branches.slice(0, widest + 1),
            createBranch(),
            ...group.branches.slice(widest + 1),
        ],
        crossovers: [...crossovers.slice(0, widest), middle, ...crossovers.slice(widest)],
    };
}

/**
 * Removes a branch, down to {@link MIN_BRANCHES}. A band split hands the removed band's range to
 * the band above it, or to the one below for the top band.
 */
export function removeBranch(group: ParallelGroup, branchId: string): ParallelGroup {
    const index = group.branches.findIndex((branch) => branch.id === branchId);
    if (index < 0 || group.branches.length <= MIN_BRANCHES) {
        return group;
    }
    const branches = group.branches.filter((branch) => branch.id !== branchId);
    const crossovers = group.crossovers;
    if (crossovers === undefined) {
        return { ...group, branches };
    }
    const dropped = Math.min(index, crossovers.length - 1);
    return { ...group, branches, crossovers: crossovers.filter((_, at) => at !== dropped) };
}

/**
 * Switches a group between feeding every branch the same input and splitting it into bands at
 * the default crossovers; a group with more branches than a band split can have stays parallel.
 */
export function setBandSplit(group: ParallelGroup, split: boolean): ParallelGroup {
    if (split === isBandSplit(group)) {
        return group;
    }
    if (!split) {
        const { crossovers: _, ...parallel } = group;
        return parallel;
    }
    if (group.branches.length > MAX_SPLIT_BANDS) {
        return group;
    }
    return { ...group, crossovers: defaultCrossovers(group.branches.length) };
}
