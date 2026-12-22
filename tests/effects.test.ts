import { describe, expect, it } from 'vitest';
import { DelayLine } from '../src/dsp/delay';
import { Phasor } from '../src/dsp/phasor';
import { createKernel } from '../src/dsp/kernels';
import { chorusVoiceDelay } from '../src/dsp/kernels/chorus';
import { distort, distortionMakeup } from '../src/dsp/kernels/distortion';
import { phaserMagnitude, phaserSweep } from '../src/dsp/kernels/phaser';
import { pitchRatio, shiftedFrequency } from '../src/dsp/kernels/pitch';
import { REVERB_READINGS, reverbDecays } from '../src/dsp/kernels/reverb';
import { vinylBand, warpHeight } from '../src/dsp/kernels/vinyl';
import { MAX_OVERSAMPLING_LATENCY } from '../src/dsp/oversampling';
import {
    DELAY_TAPS,
    createEffect,
    defaultDelayTap,
    defaultParams,
    defaultRack,
    type EffectParamsMap,
    type EffectType,
} from '../src/shared/effects';
import { normalizeRack } from '../src/shared/normalize';
import { SAMPLE_RATE, db, noise, peak, processStereo, rms, sine } from './helpers';

function run<T extends EffectType>(
    type: T,
    params: Partial<EffectParamsMap[T]>,
    left: Float32Array,
    right = left,
) {
    const kernel = createKernel(type, SAMPLE_RATE);
    kernel.setParams({ ...defaultParams(type), ...params });
    const output = processStereo(left, right, (l, r, frames) => kernel.process(l, r, frames));
    return { output, kernel };
}

function impulse(length: number, at = 0, amplitude = 1): Float32Array {
    const signal = new Float32Array(length);
    signal[at] = amplitude;
    return signal;
}

/** Frequency of a steady tone from its upward zero crossings, interpolated between samples. */
function frequencyOf(signal: Float32Array, from = 0): number {
    const crossings: number[] = [];
    for (let i = Math.max(1, from); i < signal.length; i++) {
        if (signal[i - 1] < 0 && signal[i] >= 0) {
            crossings.push(i - 1 + signal[i - 1] / (signal[i - 1] - signal[i]));
        }
    }
    const span = crossings[crossings.length - 1] - crossings[0];
    return ((crossings.length - 1) * SAMPLE_RATE) / span;
}

/** Magnitude of one frequency in a signal, by correlation with a sine and a cosine. */
function magnitudeAt(signal: Float32Array, frequency: number, from = 0): number {
    let re = 0;
    let im = 0;
    for (let i = from; i < signal.length; i++) {
        const angle = (2 * Math.PI * frequency * i) / SAMPLE_RATE;
        re += signal[i] * Math.cos(angle);
        im += signal[i] * Math.sin(angle);
    }
    return (2 * Math.hypot(re, im)) / (signal.length - from);
}

describe('phasor', () => {
    it('follows Math.sin and Math.cos over a long block', () => {
        const phasor = new Phasor();
        const phase = 0.37;
        const step = 7.3 / SAMPLE_RATE;
        phasor.start(phase, step);
        let error = 0;
        for (let i = 1; i <= 4096; i++) {
            phasor.advance();
            const angle = 2 * Math.PI * (phase + step * i);
            error = Math.max(
                error,
                Math.abs(phasor.sin - Math.sin(angle)),
                Math.abs(phasor.cos - Math.cos(angle)),
            );
        }
        expect(error).toBeLessThan(1e-12);
    });
});

describe('delay line', () => {
    it('reads whole and fractional delays', () => {
        const line = new DelayLine(64);
        const ramp = Array.from({ length: 20 }, (_, i) => i);
        ramp.forEach((value) => line.write(value));
        expect(line.readInteger(1)).toBe(19);
        expect(line.read(5)).toBeCloseTo(15, 6);
        // Hermite interpolation is exact on a straight line.
        expect(line.read(5.25)).toBeCloseTo(14.75, 6);
    });
});

describe('reverb', () => {
    it('adds a tail that decays over about its decay time', () => {
        const input = impulse(SAMPLE_RATE * 3);
        const { output } = run('reverb', { mix: 100, decayS: 1, predelayMs: 0 }, input);
        const early = rms(output[0].subarray(0.1 * SAMPLE_RATE, 0.3 * SAMPLE_RATE));
        const late = rms(output[0].subarray(1.1 * SAMPLE_RATE, 1.3 * SAMPLE_RATE));
        expect(early).toBeGreaterThan(1e-4);
        // One decay time later the tail has fallen by roughly 60 dB.
        expect(db(late / early)).toBeLessThan(-40);
        expect(db(late / early)).toBeGreaterThan(-80);
    });

    it('waits for the predelay', () => {
        const input = impulse(SAMPLE_RATE);
        const { output } = run('reverb', { mix: 100, predelayMs: 100, early: 100 }, input);
        expect(peak(output[0].subarray(0, 0.095 * SAMPLE_RATE))).toBe(0);
        expect(peak(output[0].subarray(0.1 * SAMPLE_RATE))).toBeGreaterThan(0);
    });

    it('holds the tail while frozen and stays bounded', () => {
        const kernel = createKernel('reverb', SAMPLE_RATE);
        const params = { ...defaultParams('reverb'), mix: 100, decayS: 20, bassRatio: 2 };
        kernel.setParams(params);
        processStereo(noise(0.5, 0.5), noise(0.5, 0.5, 2), (l, r, n) => kernel.process(l, r, n));
        kernel.setParams({ ...params, freeze: true });
        const silence = new Float32Array(SAMPLE_RATE * 4);
        const [held] = processStereo(silence, silence, (l, r, n) => kernel.process(l, r, n));
        const start = rms(held.subarray(0.5 * SAMPLE_RATE, SAMPLE_RATE));
        const end = rms(held.subarray(3.5 * SAMPLE_RATE));
        expect(start).toBeGreaterThan(1e-3);
        expect(Math.abs(db(end / start))).toBeLessThan(6);
        expect(held.every(Number.isFinite)).toBe(true);
    });

    it('rings longer in the lows with a bass ratio above one', () => {
        expect(reverbDecays({ decayS: 2, bassRatio: 1.5 })).toEqual({
            low: 3,
            mid: 2,
            high: 0.5,
        });
    });

    it('reads how loud its lows, mids and highs ring', () => {
        const kernel = createKernel('reverb', SAMPLE_RATE);
        kernel.setParams({ ...defaultParams('reverb'), mix: 100, dampingHz: 2000 });
        const input = sine(100, 1, 0.5);
        processStereo(input, input, (l, r, n) => kernel.process(l, r, n));
        const readings = kernel.takeMeters?.() ?? [];
        expect(readings[REVERB_READINGS.low]).toBeGreaterThan(readings[REVERB_READINGS.high] + 12);
    });
});

describe('filter delay', () => {
    it('repeats each tap at its time, panned', () => {
        const taps = [
            defaultDelayTap({ timeMs: 100, pan: -100, feedback: 0, bandwidth: 8 }),
            defaultDelayTap({ enabled: false }),
            defaultDelayTap({ enabled: false }),
        ];
        const input = sine(1000, 0.02, 0.5);
        const padded = new Float32Array(SAMPLE_RATE * 0.3);
        padded.set(input);
        const { output } = run('delay', { taps, mix: 100 }, padded);
        const echo = output[0].subarray(0.1 * SAMPLE_RATE, 0.12 * SAMPLE_RATE);
        expect(rms(echo)).toBeGreaterThan(0.2);
        expect(peak(output[1])).toBeLessThan(1e-3);
        expect(peak(output[0].subarray(0, 0.099 * SAMPLE_RATE))).toBeLessThan(1e-3);
    });

    it('bounces the repeats between the sides in ping-pong', () => {
        const taps = [
            defaultDelayTap({ timeMs: 100, pan: -100, feedback: 80, bandwidth: 8, pingPong: true }),
            defaultDelayTap({ enabled: false }),
            defaultDelayTap({ enabled: false }),
        ];
        const padded = new Float32Array(SAMPLE_RATE * 0.35);
        padded.set(sine(1000, 0.02, 0.5));
        const { output } = run('delay', { taps, mix: 100 }, padded);
        const window = (from: number) => [from, from + 0.02].map((s) => s * SAMPLE_RATE);
        const [firstStart, firstEnd] = window(0.1);
        const [secondStart, secondEnd] = window(0.2);
        expect(rms(output[0].subarray(firstStart, firstEnd))).toBeGreaterThan(0.1);
        expect(rms(output[1].subarray(firstStart, firstEnd))).toBeLessThan(1e-3);
        expect(rms(output[1].subarray(secondStart, secondEnd))).toBeGreaterThan(0.05);
        expect(rms(output[0].subarray(secondStart, secondEnd))).toBeLessThan(1e-3);
    });

    it('bounces only the taps set to ping-pong', () => {
        const tap = { pan: -100, feedback: 80, bandwidth: 8 };
        const taps = [
            defaultDelayTap({ ...tap, timeMs: 100, pingPong: true }),
            defaultDelayTap({ ...tap, timeMs: 130 }),
            defaultDelayTap({ enabled: false }),
        ];
        const padded = new Float32Array(SAMPLE_RATE * 0.35);
        padded.set(sine(1000, 0.02, 0.5));
        const { output } = run('delay', { taps, mix: 100 }, padded);
        const part = (channel: number, from: number) =>
            rms(output[channel].subarray(from * SAMPLE_RATE, (from + 0.02) * SAMPLE_RATE));
        // The first tap's second repeat crosses to the right; the second tap's stays left.
        expect(part(1, 0.2)).toBeGreaterThan(0.05);
        expect(part(0, 0.26)).toBeGreaterThan(0.05);
        expect(part(1, 0.26)).toBeLessThan(1e-3);
    });

    it('gives the ping-pong switch of a stored delay switch to each of its taps', () => {
        const stored = (delay: Record<string, unknown>) => {
            const [effect] = normalizeRack({
                version: 2,
                chain: [{ id: 'd', type: 'delay', bypass: false, params: delay }],
            }).chain;
            return (effect as { params: { taps: { pingPong: boolean }[] } }).params.taps.map(
                (tap) => tap.pingPong,
            );
        };
        expect(stored({ pingPong: true, taps: [{}, {}, {}] })).toEqual([true, true, true]);
        expect(stored({ taps: [{}, {}, {}] })).toEqual([false, false, false]);
        expect(stored({ pingPong: true, taps: [{ pingPong: false }, {}, {}] })).toEqual([
            false,
            true,
            true,
        ]);
    });

    it('filters the repeats to the band of the tap', () => {
        const taps = [
            defaultDelayTap({ timeMs: 50, frequency: 300, bandwidth: 1, feedback: 0 }),
            defaultDelayTap({ enabled: false }),
            defaultDelayTap({ enabled: false }),
        ];
        const inBand = run('delay', { taps, mix: 100 }, sine(300, 0.5)).output[0];
        const outOfBand = run('delay', { taps, mix: 100 }, sine(5000, 0.5)).output[0];
        expect(db(rms(outOfBand, 12000) / rms(inBand, 12000))).toBeLessThan(-20);
    });

    it('drifts only the taps that follow the global drift', () => {
        const input = sine(1000, 0.5);
        const steady = run('delay', { taps: delayTaps(0), mix: 100, modulation: 0 }, input);
        const still = run('delay', { taps: delayTaps(0), mix: 100, modulation: 100 }, input);
        const drifting = run('delay', { taps: delayTaps(100), mix: 100, modulation: 100 }, input);
        const difference = (output: Float32Array) =>
            peak(output.map((value, index) => value - steady.output[0][index]));
        expect(difference(still.output[0])).toBeLessThan(1e-6);
        expect(difference(drifting.output[0])).toBeGreaterThan(0.05);
    });
});

/** One tap at 50 ms with the given drift, the others off. */
function delayTaps(drift: number) {
    return [
        defaultDelayTap({ timeMs: 50, feedback: 30, bandwidth: 8, drift }),
        defaultDelayTap({ enabled: false }),
        defaultDelayTap({ enabled: false }),
    ];
}

describe('chorus', () => {
    it('passes the dry signal at zero mix', () => {
        const input = noise(0.2, 0.5);
        const { output } = run('chorus', { mix: 0 }, input);
        expect(peak(output[0].map((value, i) => value - input[i]))).toBeLessThan(1e-6);
    });

    it('sweeps the voices around the center delay, the right channel offset', () => {
        const p = defaultParams('chorus');
        const delays = Array.from({ length: 100 }, (_, i) => chorusVoiceDelay(p, 0, 0, i / 100));
        expect(Math.min(...delays)).toBeGreaterThan(0);
        expect(Math.max(...delays)).toBeCloseTo(p.delayMs + (p.depth / 100) * p.delayMs * 0.5, 2);
        expect(chorusVoiceDelay(p, 0, 1, 0)).not.toBeCloseTo(chorusVoiceDelay(p, 0, 0, 0), 2);
    });

    it('decorrelates the channels of a mono input', () => {
        const input = noise(0.5, 0.5);
        const { output } = run('chorus', { mix: 100, spread: 100 }, input);
        const difference = output[0].map((value, i) => value - output[1][i]);
        expect(rms(difference, 4800)).toBeGreaterThan(0.05);
    });
});

describe('phaser and flanger', () => {
    it('cuts a notch where the all-passes reach 180° per pair', () => {
        const p = {
            ...defaultParams('phaser'),
            feedback: 0,
            depth: 0,
            mix: 50,
            stages: 2 as const,
        };
        const center = phaserSweep(p, 0);
        expect(center).toBeCloseTo(p.frequency, 6);
        // Two first-order stages shift by 180° at their own frequency: the mix cancels there.
        expect(phaserMagnitude(p, 0, center, SAMPLE_RATE)).toBeLessThan(0.01);
        expect(phaserMagnitude(p, 0, 20, SAMPLE_RATE)).toBeCloseTo(1, 1);
    });

    it('matches its response in the audio', () => {
        const p = { ...defaultParams('phaser'), depth: 0, feedback: 30 };
        [200, 800, 3000].forEach((frequency) => {
            const { output } = run('phaser', p, sine(frequency, 0.3, 0.5));
            const measured = magnitudeAt(output[0], frequency, 4800) / 0.5;
            const expected = phaserMagnitude(p, 0, frequency, SAMPLE_RATE);
            expect(measured).toBeCloseTo(expected, 1);
        });
    });

    it('combs the flanger at multiples of the inverse delay', () => {
        const p = { ...defaultParams('phaser'), mode: 'flanger' as const, depth: 0, feedback: 0 };
        const delay = p.delayMs / 1000;
        expect(phaserMagnitude(p, 0, 0.5 / delay, SAMPLE_RATE)).toBeLessThan(0.01);
        expect(phaserMagnitude(p, 0, 1 / delay, SAMPLE_RATE)).toBeCloseTo(1, 2);
        const { output } = run('phaser', p, sine(0.5 / delay, 0.2, 0.5));
        expect(rms(output[0], 4800)).toBeLessThan(0.02);
    });

    it('stays stable at the extremes of feedback', () => {
        [-95, 95].forEach((feedback) =>
            ['phaser', 'flanger'].forEach((mode) => {
                const { output } = run(
                    'phaser',
                    { feedback, mode: mode as 'phaser' | 'flanger', rate: 10, depth: 100 },
                    noise(1, 0.5),
                );
                expect(output[0].every(Number.isFinite)).toBe(true);
                expect(peak(output[0])).toBeLessThan(40);
            }),
        );
    });
});

describe('pitch shifter', () => {
    it('transposes by its interval', () => {
        const { output } = run('pitch', { semitones: 12, mix: 100 }, sine(440, 1, 0.5));
        const p = { ...defaultParams('pitch'), semitones: 12 };
        expect(pitchRatio(p)).toBeCloseTo(2, 6);
        // The grains' crossfades spread the tone a little, so read its average frequency.
        expect(frequencyOf(output[0], 9600) / 880).toBeCloseTo(1, 1);
        expect(rms(output[0], 9600)).toBeGreaterThan(0.25);
    });

    it('moves every frequency by the same amount in frequency mode', () => {
        [100, -100].forEach((shiftHz) => {
            const p = { mode: 'frequency' as const, shiftHz, mix: 100 };
            const { output } = run('pitch', p, sine(1000, 1, 0.5));
            expect(frequencyOf(output[0], 4800)).toBeCloseTo(1000 + shiftHz, 0);
            expect(shiftedFrequency({ ...defaultParams('pitch'), ...p }, 1000)).toBe(
                1000 + shiftHz,
            );
        });
    });

    it('mirrors the shift of the right channel at full spread', () => {
        const p = { mode: 'frequency' as const, shiftHz: 200, spread: 100, mix: 100 };
        const { output } = run('pitch', p, sine(1000, 1, 0.5));
        expect(frequencyOf(output[0], 4800)).toBeCloseTo(1200, 0);
        expect(frequencyOf(output[1], 4800)).toBeCloseTo(800, 0);
    });
});

describe('distortion', () => {
    it('keeps silence silent whatever the bias', () => {
        [-100, 0, 100].forEach((bias) => expect(distort('overdrive', 0, 10, bias)).toBe(0));
    });

    it('adds harmonics, even ones only with bias or an asymmetric curve', () => {
        const input = sine(500, 0.5, 0.5);
        const settings = { driveDb: 24, lowCutHz: 20, toneHz: 20000 };
        const symmetric = run('distortion', { ...settings, style: 'distortion' }, input);
        const biased = run('distortion', { ...settings, style: 'distortion', bias: 60 }, input);
        const third = magnitudeAt(symmetric.output[0], 1500, 4800);
        expect(third).toBeGreaterThan(0.02);
        expect(magnitudeAt(symmetric.output[0], 1000, 4800)).toBeLessThan(third / 20);
        expect(magnitudeAt(biased.output[0], 1000, 4800)).toBeGreaterThan(0.01);
    });

    it('reports a constant latency and delays the dry signal by it', () => {
        const input = impulse(4096, 100, 0.5);
        const { output, kernel } = run('distortion', { mix: 0, oversampling: 4 }, input);
        expect(kernel.latency).toBe(MAX_OVERSAMPLING_LATENCY);
        expect(output[0][100 + MAX_OVERSAMPLING_LATENCY]).toBeCloseTo(0.5, 6);
    });

    it('keeps a quiet signal at about its level with the makeup gain', () => {
        expect(distortionMakeup(1)).toBeCloseTo(1, 1);
        expect(distortionMakeup(100)).toBeCloseTo(0.25, 2);
    });

    it('quantizes to the bit depth when crushing', () => {
        const { output } = run(
            'distortion',
            { style: 'crush', bits: 2, downsample: 1, driveDb: 0, toneHz: 20000, lowCutHz: 20 },
            sine(100, 0.5, 0.9),
        );
        const levels = new Set(
            Array.from(output[0].subarray(9600), (value) => Math.round(value * 100)),
        );
        // Two bits leave few distinct levels, softened only by the filters after.
        expect(levels.size).toBeLessThan(400);
        expect(output[0].every(Number.isFinite)).toBe(true);
    });
});

describe('vinyl and tape', () => {
    it('counts its clicks and pops for the display', () => {
        const kernel = createKernel('vinyl', SAMPLE_RATE);
        kernel.setParams({ ...defaultParams('vinyl'), mode: 'vinyl', crackle: 100 });
        const silence = new Float32Array(SAMPLE_RATE);
        processStereo(silence, silence, (l, r, n) => kernel.process(l, r, n));
        const [, , clicks] = kernel.takeMeters?.() ?? [];
        expect(clicks).toBeGreaterThan(10);
        // Counted since the last look only.
        expect((kernel.takeMeters?.() ?? [])[2]).toBe(0);
    });

    it('narrows the band with age', () => {
        expect(vinylBand(0)).toEqual({ low: 20, high: 20000 });
        const worn = vinylBand(100);
        expect(worn.low).toBeCloseTo(250, 6);
        expect(worn.high).toBeCloseTo(3000, 6);
    });

    it('passes a clean signal through when everything is off, only delayed', () => {
        const settings = { wow: 0, flutter: 0, noise: 0, crackle: 0, age: 0, saturation: 0 };
        const input = sine(1000, 0.5, 0.1);
        const { output } = run('vinyl', settings, input);
        expect(db(rms(output[0], 9600) / rms(input, 9600))).toBeCloseTo(0, 0);
    });

    it('bends the pitch with wow and reports it', () => {
        const { kernel } = run('vinyl', { wow: 100, flutter: 0, warp: 0 }, sine(1000, 1, 0.1));
        const readings = Array.from({ length: 40 }, () => {
            kernel.process(new Float32Array(1200), new Float32Array(1200), 1200);
            return kernel.takeMeters?.()[0] ?? 0;
        });
        expect(Math.max(...readings.map(Math.abs))).toBeGreaterThan(40);
        expect(Math.max(...readings.map(Math.abs))).toBeLessThan(120);
    });

    /** The pitch readings over `seconds` of a sine through the effect with `settings`. */
    const pitchOver = (settings: Partial<EffectParamsMap['vinyl']>, seconds: number) => {
        const { kernel } = run('vinyl', settings, sine(1000, 1, 0.1));
        return Array.from({ length: Math.round((seconds * SAMPLE_RATE) / 1200) }, () => {
            kernel.process(new Float32Array(1200), new Float32Array(1200), 1200);
            return kernel.takeMeters?.()[0] ?? 0;
        });
    };

    it('bends the pitch deeply over a warped record, once per turn', () => {
        const readings = pitchOver({ wow: 0, flutter: 0, warp: 100, mode: 'vinyl' }, 6);
        const deepest = Math.max(...readings.map(Math.abs));
        expect(deepest).toBeGreaterThan(180);
        expect(deepest).toBeLessThan(320);
        // Mostly flat between the ridges.
        const calm = readings.filter((cents) => Math.abs(cents) < 30).length;
        expect(calm / readings.length).toBeGreaterThan(0.25);
    });

    it('warbles the pitch on a stretched tape', () => {
        const readings = pitchOver(
            { wow: 0, flutter: 0, warp: 100, warpRate: 1.1, mode: 'tape' },
            20,
        );
        expect(Math.max(...readings.map(Math.abs))).toBeGreaterThan(60);
        expect(Math.max(...readings.map(Math.abs))).toBeLessThan(300);
    });

    it('keeps the warped delay inside its line and the output clean', () => {
        const heights = Array.from({ length: 360 }, (_, degree) => {
            const angle = (degree * Math.PI) / 180;
            return warpHeight(Math.cos(angle), Math.sin(angle));
        });
        expect(Math.min(...heights)).toBeGreaterThanOrEqual(0);
        expect(Math.max(...heights)).toBeLessThan(1.1);
        const settings = { wow: 100, flutter: 100, warp: 100 };
        (['vinyl', 'tape'] as const).forEach((mode) => {
            const { output } = run('vinyl', { ...settings, mode }, sine(1000, 4, 0.5));
            expect(output[0].every(Number.isFinite)).toBe(true);
            expect(peak(output[0])).toBeLessThan(1);
        });
    });

    it('bends as often as its rate says', () => {
        /** How many times the pitch crosses from flat to sharp over the readings. */
        const swings = (readings: number[]) =>
            readings.slice(1).filter((cents, index) => readings[index] <= 0 && cents > 0).length;
        const settings = { wow: 100, flutter: 0, warp: 0, mode: 'vinyl' as const };
        const slow = swings(pitchOver({ ...settings, wowRate: 0.5 }, 8));
        const fast = swings(pitchOver({ ...settings, wowRate: 2 }, 8));
        expect(slow).toBeGreaterThanOrEqual(3);
        expect(slow).toBeLessThanOrEqual(5);
        expect(fast).toBeGreaterThanOrEqual(14);
        expect(fast).toBeLessThanOrEqual(18);
    });

    it('bends less rather than running off its delay line when the motion is slow', () => {
        const settings = { wow: 100, flutter: 100, warp: 100, wowRate: 0.1, warpRate: 0.1 };
        (['vinyl', 'tape'] as const).forEach((mode) => {
            const { output } = run('vinyl', { ...settings, mode }, sine(1000, 6, 0.5));
            expect(output[0].every(Number.isFinite)).toBe(true);
            expect(peak(output[0])).toBeLessThan(1);
        });
    });

    it('drops out on tape as often as its rate says, as deep as the dropouts knob', () => {
        /** Dropouts begun over 20 s, counted from the dropout level the meters report. */
        const dropouts = (dropoutRate: number, crackle = 100) => {
            const kernel = createKernel('vinyl', SAMPLE_RATE);
            kernel.setParams({ ...defaultParams('vinyl'), mode: 'tape', crackle, dropoutRate });
            let count = 0;
            let deepest = 1;
            let inside = false;
            for (let block = 0; block < (20 * SAMPLE_RATE) / 480; block++) {
                kernel.process(new Float32Array(480), new Float32Array(480), 480);
                const level = kernel.takeMeters?.()[1] ?? 1;
                deepest = Math.min(deepest, level);
                if (level < 0.97 && !inside) {
                    count++;
                }
                inside = level < 0.97;
            }
            return { count, deepest };
        };
        const rare = dropouts(0.2).count;
        const often = dropouts(2).count;
        expect(rare).toBeLessThan(10);
        expect(often).toBeGreaterThan(20);
        expect(dropouts(2, 100).deepest).toBeLessThan(0.3);
        expect(dropouts(2, 20).deepest).toBeGreaterThan(0.75);
    });

    it('fades from fully wet to the dry signal, delayed by its latency', () => {
        const kernel = createKernel('vinyl', SAMPLE_RATE);
        const input = noise(1, 0.5);
        kernel.setParams({ ...defaultParams('vinyl'), mix: 100 });
        processStereo(input, input, (l, r, frames) => kernel.process(l, r, frames));
        kernel.setParams({ ...defaultParams('vinyl'), mix: 0 });
        const [left, right] = processStereo(input, input, (l, r, frames) =>
            kernel.process(l, r, frames),
        );
        // `read` counts from the sample just written, so a delay of 1 is the newest one.
        const delay = (kernel.latency ?? 0) - 1;
        const from = SAMPLE_RATE / 2;
        const expected = input.subarray(from - delay, input.length - delay);
        [left, right].forEach((output) => {
            const error = output.subarray(from).map((value, i) => value - expected[i]);
            expect(rms(error)).toBeLessThan(1e-6);
        });
    });

    it('adds crackle to silence on vinyl, and none on tape', () => {
        const silence = new Float32Array(SAMPLE_RATE);
        const settings = { noise: 0, crackle: 100 };
        const vinyl = run('vinyl', { ...settings, mode: 'vinyl' }, silence).output[0];
        const tape = run('vinyl', { ...settings, mode: 'tape' }, silence).output[0];
        expect(peak(vinyl)).toBeGreaterThan(0.01);
        expect(peak(tape)).toBe(0);
    });
});

describe('effects in racks', () => {
    it('normalize to a full set of taps and valid choices', () => {
        const rack = normalizeRack({
            ...defaultRack(),
            chain: [
                { type: 'delay', params: { taps: [{ timeMs: 1e9, pan: 'left' }] } },
                { type: 'chorus', params: { voices: 7 } },
                { type: 'phaser', params: { stages: 5, mode: 'wah' } },
                { type: 'pitch', params: { semitones: 3.6 } },
            ],
        });
        const [delay, chorus, phaser, pitch] = rack.chain;
        expect(delay.type === 'delay' && delay.params.taps).toHaveLength(DELAY_TAPS);
        expect(delay.type === 'delay' && delay.params.taps[0].timeMs).toBe(2000);
        expect(delay.type === 'delay' && delay.params.taps[0].pan).toBe(-60);
        expect(chorus.type === 'chorus' && chorus.params.voices).toBe(2);
        expect(phaser.type === 'phaser' && phaser.params.stages).toBe(6);
        expect(phaser.type === 'phaser' && phaser.params.mode).toBe('phaser');
        expect(pitch.type === 'pitch' && pitch.params.semitones).toBe(4);
    });

    it('keep their state through a round trip', () => {
        const types: EffectType[] = [
            'reverb',
            'delay',
            'chorus',
            'phaser',
            'pitch',
            'distortion',
            'vinyl',
        ];
        const rack = { ...defaultRack(), chain: types.map((type) => createEffect(type)) };
        expect(normalizeRack(JSON.parse(JSON.stringify(rack)))).toEqual(rack);
    });
});
