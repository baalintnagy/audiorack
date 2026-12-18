import type { EffectOf, EffectParamsMap, EffectType, ParallelGroup } from '../../shared/effects';

export interface EditorProps<T extends EffectType> {
    effect: EffectOf<T>;
    setParams: (patch: Partial<EffectParamsMap[T]>) => void;
    color: string;
}

/** The keys of `P` that hold a boolean. */
type BooleanKeys<P> = { [K in keyof P]: P[K] extends boolean ? K : never }[keyof P];

/**
 * Binds controls to an effect's parameters: `bind(key)` gives a knob, a selector or a ring its
 * `value` and an `onChange` that sets that parameter alone, and `bindToggle(key)` gives a toggle
 * its `active` state and `onChange`.
 */
export function bindParams<P extends object>(params: P, setParams: (patch: Partial<P>) => void) {
    const setter =
        <K extends keyof P>(key: K) =>
        (value: P[K]) => {
            const patch: Partial<P> = {};
            patch[key] = value;
            setParams(patch);
        };
    return {
        bind: <K extends keyof P>(key: K) => ({ value: params[key], onChange: setter(key) }),
        bindToggle: <K extends BooleanKeys<P>>(key: K) => ({
            active: params[key] as boolean,
            onChange: setter(key) as (active: boolean) => void,
        }),
    };
}

export const BAND_COLORS = [
    '#4fb3ff',
    '#ffb347',
    '#9fe870',
    '#ff6fa8',
    '#b78bff',
    '#3fe0c5',
    '#ffd84f',
    '#ff8a3d',
    '#6f8cff',
    '#f06bff',
    '#62f08a',
    '#ff5e5e',
];

/**
 * Colors a list of bands, taps or branches: each its own color if it has one, else the one it
 * gets by its place, `offset` and `step` along {@link BAND_COLORS} so neighboring effects differ.
 */
export function placeTint(
    items: readonly { color?: string }[],
    offset = 0,
    step = 1,
): (index: number) => string {
    return (index) => items[index]?.color ?? placeColor(index, offset, step);
}

/** The color a band, tap or branch gets by its place, as in {@link placeTint}. */
export function placeColor(index: number, offset = 0, step = 1): string {
    return BAND_COLORS[(index * step + offset) % BAND_COLORS.length];
}

/** The color of a branch of a parallel group or band split. */
export function branchColor(group: ParallelGroup, index: number): string {
    return placeTint(group.branches)(index);
}
