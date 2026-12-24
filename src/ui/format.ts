import type { NumberSpec } from '../shared/effects';
import { clamp } from '../dsp/util';

export function toNormalized(spec: NumberSpec, value: number): number {
    if (spec.scale === 'log') {
        return Math.log(value / spec.min) / Math.log(spec.max / spec.min);
    }
    return (value - spec.min) / (spec.max - spec.min);
}

export function fromNormalized(spec: NumberSpec, normalized: number): number {
    const n = clamp(normalized, 0, 1);
    if (spec.scale === 'log') {
        return spec.min * Math.pow(spec.max / spec.min, n);
    }
    return spec.min + (spec.max - spec.min) * n;
}

export function roundForSpec(spec: NumberSpec, value: number): number {
    const decimals = spec.decimals ?? (spec.scale === 'log' && value < 100 ? 1 : 0);
    const factor = Math.pow(10, decimals);
    return Math.round(value * factor) / factor;
}

export function formatFrequency(hz: number): string {
    if (hz >= 1000) {
        return `${(hz / 1000).toFixed(hz >= 10000 ? 1 : 2)} kHz`;
    }
    return `${hz.toFixed(hz < 100 ? 1 : 0)} Hz`;
}

/** The frequency range of band `index` of a band split with `crossovers`. */
export function formatBandRange(crossovers: number[], index: number): string {
    if (index === 0) {
        return `< ${formatFrequency(crossovers[0])}`;
    }
    if (index >= crossovers.length) {
        return `> ${formatFrequency(crossovers[crossovers.length - 1])}`;
    }
    return `${formatFrequency(crossovers[index - 1])} – ${formatFrequency(crossovers[index])}`;
}

export function formatValue(spec: NumberSpec, value: number): string {
    if (spec.unit === 'Hz') {
        // Slow rates need all their decimals: 0.15 and 0.11 Hz are far apart.
        return Math.abs(value) < 1 && spec.decimals
            ? `${value.toFixed(spec.decimals)} Hz`
            : formatFrequency(value);
    }
    if (spec.unit === ':1') {
        return value >= 19.95 ? '∞:1' : `${value.toFixed(1)}:1`;
    }
    if (spec.unit === 'ms') {
        return value >= 100 ? `${value.toFixed(0)} ms` : `${value.toFixed(1)} ms`;
    }
    if (spec.label === 'Pan') {
        if (Math.abs(value) < 0.5) {
            return 'C';
        }
        return `${Math.abs(value).toFixed(0)}${value < 0 ? 'L' : 'R'}`;
    }
    const decimals = spec.decimals ?? 0;
    const sign = spec.unit === 'dB' && value > 0 ? '+' : '';
    const unit = spec.unit ? ` ${spec.unit}` : '';
    return `${sign}${value.toFixed(decimals)}${unit}`;
}

/** Parses user-typed values such as "2.5k", "-6", "120 ms". */
export function parseValue(spec: NumberSpec, text: string): number | undefined {
    const match = /^\s*([-+]?\d*\.?\d+)\s*(k)?/i.exec(text);
    if (!match) {
        return undefined;
    }
    const value = Number(match[1]) * (match[2] ? 1000 : 1);
    return Number.isFinite(value) ? clamp(value, spec.min, spec.max) : undefined;
}

export function gainToDbValue(gain: number): number {
    return gain > 1e-6 ? 20 * Math.log10(gain) : -120;
}

/** Branch names shown in the chain and the parallel editor: A, B, C, … */
export function branchName(index: number): string {
    return String.fromCharCode(65 + index);
}

/**
 * A tab title cut down for the capture button: no unread count such as "(3) ", and no trailing
 * site name such as " - YouTube" or " | Spotify" when something is left before it.
 */
export function shortTabTitle(title: string): string {
    const withoutCount = title.replace(/^\(\d+\+?\)\s*/, '').trim();
    const [first] = withoutCount.split(/\s+[-–—|·•]\s+/);
    return first.length >= 3 ? first : withoutCount;
}

/** A toggle's tooltip heading: what a click does, "Turn … On" while it is off and the reverse. */
export function turnOnOff(name: string, on: boolean): string {
    return `Turn ${name} ${on ? 'Off' : 'On'}`;
}
