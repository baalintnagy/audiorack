/** Readers that turn one stored field, whatever it holds, into a valid value. */

import { ACCENT_COLOR_PATTERN, SPECS, createId, type SpecKey } from '../effects';

export type Loose = Record<string, unknown>;

export function num(value: unknown, spec: SpecKey, fallback?: number): number {
    const { min, max, default: initial } = SPECS[spec];
    if (typeof value !== 'number' || !Number.isFinite(value)) {
        return fallback ?? initial;
    }
    return Math.min(max, Math.max(min, value));
}

export function bool(value: unknown, fallback: boolean): boolean {
    return typeof value === 'boolean' ? value : fallback;
}

export function oneOf<T extends string | number>(
    value: unknown,
    options: readonly T[],
    fallback: T,
): T {
    return options.includes(value as T) ? (value as T) : fallback;
}

export function id(value: unknown): string {
    return typeof value === 'string' && /^[A-Za-z0-9_-]{1,32}$/.test(value) ? value : createId();
}

/** Reads one stored field, whatever it holds, as a valid value. */
type Reader<V> = (value: unknown) => V;

/** A number within `spec`'s range; `fallback`, or the spec's default, when it is not one. */
export function number(spec: SpecKey, fallback?: number): Reader<number> {
    return (value) => num(value, spec, fallback);
}

/** A whole number within `spec`'s range. */
export function whole(spec: SpecKey): Reader<number> {
    return (value) => Math.round(num(value, spec));
}

export function flag(fallback: boolean): Reader<boolean> {
    return (value) => bool(value, fallback);
}

export function choice<T extends string | number>(options: readonly T[], fallback: T): Reader<T> {
    return (value) => oneOf(value, options, fallback);
}

/** How each field of `P` is read: every field, in the order the result lists them. */
type Schema<P> = { [K in keyof P]-?: Reader<P[K]> };

/** Reads the fields of `schema` from a stored object, each with its own reader. */
export function readFields<P>(schema: Schema<P>): (raw: Loose) => P {
    const readers = Object.entries(schema) as [string, Reader<unknown>][];
    return (raw) => Object.fromEntries(readers.map(([key, read]) => [key, read(raw[key])])) as P;
}

/** The fields of an object with an optional accent color, apart from the color. */
export type Colorless<T> = Omit<T, 'color'>;

/** A valid `#rrggbb` color as an optional `color` field; anything else is dropped. */
export function accentColor(raw: unknown): { color?: string } {
    if (typeof raw !== 'string') {
        return {};
    }
    const color = raw.trim().toLowerCase();
    return ACCENT_COLOR_PATTERN.test(color) ? { color } : {};
}
