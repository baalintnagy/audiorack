import type { RackState } from '../shared/effects';
import type { MeterFrame } from '../shared/messages';
import { LevelMeter } from './meter';
import { StagePool } from './pool';
import { SerialChain, type MeterSink, type MeterTask } from './stage';
import { Smoother, dbToGain, ensureCapacity } from './util';

const CROSSFADE_MS = 12;

/** Runs the effect chain on stereo blocks; host-independent so it can be unit tested. */
export class RackProcessor {
    private readonly pool: StagePool;
    private readonly chain = new SerialChain();
    private readonly input: Smoother;
    private readonly output: Smoother;
    private readonly engaged: Smoother;
    private rackDryLeft = new Float32Array(128);
    private rackDryRight = new Float32Array(128);
    private readonly inputMeter = new LevelMeter();
    private readonly outputMeter = new LevelMeter();
    /** The meter frame being gathered, and the tasks still to run for it. */
    private pending: { frame: MeterFrame; tasks: MeterTask[]; next: number } | undefined;

    constructor(sampleRate: number) {
        this.pool = new StagePool(sampleRate);
        this.input = new Smoother(1, 20, sampleRate);
        this.output = new Smoother(1, 20, sampleRate);
        this.engaged = new Smoother(1, CROSSFADE_MS, sampleRate);
    }

    /**
     * The effects shown in an open display: only they report their own readings and spectra;
     * the others report just their levels. See `EffectStage`.
     */
    setWatched(ids: Iterable<string>) {
        this.pool.setWatched(new Set(ids));
    }

    setRack(rack: RackState) {
        this.chain.setStages(this.pool.resolve(rack.chain));
        this.input.set(dbToGain(rack.inputDb));
        this.output.set(dbToGain(rack.outputDb));
        this.engaged.set(rack.bypass ? 0 : 1);
    }

    private ensureScratch(frames: number) {
        this.rackDryLeft = ensureCapacity(this.rackDryLeft, frames);
        this.rackDryRight = ensureCapacity(this.rackDryRight, frames);
    }

    /** Processes `left`/`right` in place. */
    process(left: Float32Array, right: Float32Array, frames: number) {
        this.ensureScratch(frames);
        this.inputMeter.add(left, right, frames);
        const engagedSettled = this.engaged.settled;
        if (engagedSettled && this.engaged.value === 0) {
            this.outputMeter.add(left, right, frames);
            return;
        }
        const crossfading = !engagedSettled;
        if (crossfading) {
            this.rackDryLeft.set(left.subarray(0, frames));
            this.rackDryRight.set(right.subarray(0, frames));
        }
        for (let i = 0; i < frames; i++) {
            const gain = this.input.next();
            left[i] *= gain;
            right[i] *= gain;
        }
        this.chain.process(left, right, frames);
        for (let i = 0; i < frames; i++) {
            const gain = this.output.next();
            const l = left[i] * gain;
            const r = right[i] * gain;
            // Replace NaN/Infinity so a misbehaving stage cannot blast the output.
            left[i] = Number.isFinite(l) ? l : 0;
            right[i] = Number.isFinite(r) ? r : 0;
        }
        if (crossfading) {
            for (let i = 0; i < frames; i++) {
                const engaged = this.engaged.next();
                left[i] = left[i] * engaged + this.rackDryLeft[i] * (1 - engaged);
                right[i] = right[i] * engaged + this.rackDryRight[i] * (1 - engaged);
            }
        }
        this.outputMeter.add(left, right, frames);
    }

    /** Whether a meter frame is being gathered; see {@link beginMeters}. */
    get metering(): boolean {
        return this.pending !== undefined;
    }

    /**
     * Starts gathering a meter frame: the rack's own levels now, then each effect's readings as
     * {@link continueMeters} runs their tasks.
     */
    beginMeters() {
        const input = this.inputMeter.take();
        const output = this.outputMeter.take();
        const sink: MeterSink = { effects: {}, signals: {} };
        const tasks: MeterTask[] = [];
        // While the whole rack is bypassed the chain does not run, so it has no readings either.
        if (!this.engaged.settled || this.engaged.value !== 0) {
            this.chain.meterTasks(sink, tasks);
        }
        const frame: MeterFrame = {
            inputPeak: input.peak,
            inputRms: input.rms,
            outputPeak: output.peak,
            outputRms: output.rms,
            effects: sink.effects,
            signals: sink.signals,
        };
        this.pending = { frame, tasks, next: 0 };
    }

    /**
     * Runs the frame's tasks until a second heavy one would follow, so an audio block carries at
     * most one set of FFTs, and returns the frame once every task has run.
     */
    continueMeters(): MeterFrame | undefined {
        const pending = this.pending;
        if (!pending) {
            return undefined;
        }
        let ranHeavy = false;
        while (pending.next < pending.tasks.length) {
            const task = pending.tasks[pending.next];
            if (task.heavy && ranHeavy) {
                break;
            }
            task.run();
            pending.next++;
            ranHeavy ||= task.heavy;
        }
        if (pending.next < pending.tasks.length) {
            return undefined;
        }
        this.pending = undefined;
        return pending.frame;
    }

    /** Gathers a whole meter frame at once. */
    takeMeters(): MeterFrame {
        this.beginMeters();
        let frame = this.continueMeters();
        while (!frame) {
            frame = this.continueMeters();
        }
        return frame;
    }
}
