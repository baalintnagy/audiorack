import { describe, expect, it } from 'vitest';
import { RackProcessor } from '../src/dsp/rack';
import {
    EFFECT_INFO,
    EFFECT_TYPES,
    createEffect,
    defaultRack,
    type Effect,
    type EffectType,
} from '../src/shared/effects';
import { normalizeRack } from '../src/shared/normalize';
import { SAMPLE_RATE, processStereo, sine } from './helpers';

/** Frames per second the engine sends meters at. */
const FRAME_RATE = 30;

/**
 * Plays a tone through a rack, taking meters at the engine's frame rate as the editors receive
 * them, and returns the last frame. Every effect is watched, as if its display were open,
 * unless `watched` names only some.
 */
function play(
    rack: ReturnType<typeof defaultRack>,
    seconds = 0.5,
    watched = rack.chain.map((item) => item.id),
) {
    const processor = new RackProcessor(SAMPLE_RATE);
    processor.setRack(rack);
    processor.setWatched(watched);
    const input = sine(1000, 1 / FRAME_RATE, 0.5);
    const frames = Array.from({ length: Math.round(seconds * FRAME_RATE) }, () => {
        processStereo(input, input, (l, r, length) => processor.process(l, r, length));
        return processor.takeMeters();
    });
    return frames[frames.length - 1];
}

describe("effects' own signals", () => {
    it("measure each effect's own input and output, not the rack's", () => {
        const quieter = createEffect('utility');
        quieter.params.gainDb = -6;
        const louder = createEffect('utility');
        louder.params.gainDb = 6;
        const meters = play({ ...defaultRack(), outputDb: 12, chain: [quieter, louder] });
        const first = meters.signals[quieter.id];
        const second = meters.signals[louder.id];
        expect(first.input.peak[0]).toBeCloseTo(0.5, 2);
        expect(first.output.peak[0]).toBeCloseTo(0.25, 2);
        // The second sees what the first passed on, whatever the rack's output gain.
        expect(second.input.peak[0]).toBeCloseTo(0.25, 2);
        expect(second.output.peak[0]).toBeCloseTo(0.5, 2);
        expect(meters.outputPeak[0]).toBeCloseTo(2, 1);
    });

    it("stay the same when the rack's output gain changes", () => {
        const effect = createEffect('compressor');
        const at = (outputDb: number) =>
            play({ ...defaultRack(), outputDb, chain: [effect] }).signals[effect.id].output.peak[0];
        expect(at(-12)).toBeCloseTo(at(12), 4);
    });

    it('are set in level by the output fader, for every effect but the analyzers', () => {
        // What comes out of `type` with its fader at `level`, once the fader has settled.
        const outputAt = (type: EffectType, level: number) => {
            const key = type === 'utility' ? 'gainDb' : 'outputDb';
            const rack = normalizeRack({
                ...defaultRack(),
                chain: [{ type, params: { [key]: level } }],
            });
            return play(rack).signals[rack.chain[0].id].output.rms[0];
        };
        EFFECT_TYPES.filter((type) => EFFECT_INFO[type].category !== 'analyzer')
            // Noise, clicks and dropouts come at random.
            .filter((type) => type !== 'vinyl')
            .forEach((type) => {
                const lowered = 20 * Math.log10(outputAt(type, -12) / outputAt(type, 0));
                expect(lowered, type).toBeCloseTo(-12, 1);
            });
    });

    it('takes the dry part of a mix along with the output fader', () => {
        const distortion = createEffect('distortion');
        distortion.params.mix = 0;
        distortion.params.outputDb = -48;
        const { output } = play({ ...defaultRack(), chain: [distortion] }).signals[distortion.id];
        expect(output.peak[0]).toBeLessThan(0.01);
    });

    it('include the spectra that the display of the effect draws', () => {
        const types: EffectType[] = [
            'eq',
            'filter',
            'compressor',
            'limiter',
            'deesser',
            'bassboost',
            'multiband',
            'saturator',
        ];
        const effects = types.map((type) => createEffect(type) as Effect);
        const { signals } = play({ ...defaultRack(), chain: effects });
        const spectra = effects.map((effect) => [
            signals[effect.id].pre !== undefined,
            signals[effect.id].post !== undefined,
        ]);
        expect(spectra).toEqual([
            [true, true],
            [false, true],
            [false, false],
            [false, false],
            [true, true],
            [true, true],
            [true, true],
            [true, true],
        ]);
        // The tone shows in the equalizer's spectrum at its frequency, near its level.
        const post = signals[effects[0].id].post ?? [];
        expect(Math.max(...post)).toBeGreaterThan(-12);
    });

    it('are left out while an effect is bypassed', () => {
        const effect = { ...createEffect('limiter'), bypass: true };
        const { signals } = play({ ...defaultRack(), chain: [effect] });
        expect(signals).not.toHaveProperty(effect.id);
    });

    it('are only levels for effects no display shows', () => {
        const eq = createEffect('eq');
        const compressor = createEffect('compressor');
        const { effects, signals } = play({ ...defaultRack(), chain: [eq, compressor] }, 0.5, [
            compressor.id,
        ]);
        expect(signals[eq.id].output.peak[0]).toBeGreaterThan(0.4);
        expect(signals[eq.id]).not.toHaveProperty('post');
        expect(effects).not.toHaveProperty(eq.id);
        expect(effects).toHaveProperty(compressor.id);
    });

    it('start from now when a display opens, not from what built up meanwhile', () => {
        const compressor = { ...createEffect('compressor'), id: 'c' };
        compressor.params.thresholdDb = -40;
        const processor = new RackProcessor(SAMPLE_RATE);
        processor.setRack({ ...defaultRack(), chain: [compressor] });
        const run = (amplitude: number, seconds: number) => {
            const input = sine(1000, seconds, amplitude);
            processStereo(input, input, (l, r, length) => processor.process(l, r, length));
        };
        // Loud while nobody watches, then quiet for longer than the release.
        run(0.9, 0.5);
        run(0.001, 1);
        processor.setWatched(['c']);
        run(0.001, 1 / FRAME_RATE);
        expect(processor.takeMeters().effects.c[0]).toBeLessThan(1);
    });
});

describe('meter frames', () => {
    it('spread their heavy work over several steps, one FFT task at a time', () => {
        const types: EffectType[] = ['eq', 'spectrum', 'utility', 'stereo', 'limiter'];
        const effects = types.map((type) => createEffect(type) as Effect);
        const processor = new RackProcessor(SAMPLE_RATE);
        processor.setRack({ ...defaultRack(), chain: effects });
        processor.setWatched(effects.map((effect) => effect.id));
        const input = sine(1000, 0.2, 0.5);
        processStereo(input, input, (l, r, length) => processor.process(l, r, length));
        processor.beginMeters();
        // Three heavy tasks: the equalizer's spectra, the spectrum and the stereo image.
        const steps = [processor.continueMeters(), processor.continueMeters()];
        const frame = processor.continueMeters();
        expect(steps).toEqual([undefined, undefined]);
        expect(processor.metering).toBe(false);
        expect(Object.keys(frame?.signals ?? {})).toHaveLength(effects.length);
        expect(frame?.signals[effects[0].id].post).toBeDefined();
    });
});
