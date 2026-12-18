import type { Effect, ParallelBranch, ParallelGroup } from '../shared/effects';
import { MultibandSplitter } from './crossover';
import { StereoDelay } from './delay';
import { LevelMeter } from './meter';
import { SignalProbe } from './probe';
import { SerialChain, type MeterSink, type MeterTask, type Stage } from './stage';
import { Smoother, dbToGain, ensureCapacity, panGains } from './util';

const GAIN_SMOOTHING_MS = 20;

/** Values reported per branch in the group's meter readings. */
export const BRANCH_METER_VALUES = 4;

class Branch {
    readonly chain = new SerialChain();
    readonly delay = new StereoDelay();
    readonly meter = new LevelMeter();
    readonly gainLeft: Smoother;
    readonly gainRight: Smoother;
    readonly width: Smoother;

    constructor(
        readonly id: string,
        sampleRate: number,
    ) {
        this.gainLeft = new Smoother(1, GAIN_SMOOTHING_MS, sampleRate);
        this.gainRight = new Smoother(1, GAIN_SMOOTHING_MS, sampleRate);
        this.width = new Smoother(1, GAIN_SMOOTHING_MS, sampleRate);
    }

    /** Applies the channel-strip settings: level, pan, width, polarity, mute and solo. */
    setMix(config: ParallelBranch, soloActive: boolean) {
        const audible = !config.mute && (!soloActive || config.solo);
        const gain = audible ? dbToGain(config.gainDb) * (config.invert ? -1 : 1) : 0;
        const pan = panGains(config.pan);
        this.gainLeft.set(gain * pan.left);
        this.gainRight.set(gain * pan.right);
        this.width.set(config.width / 100);
    }
}

/**
 * Feeds the same input to every branch, or in a band split one band of it to each, and sums
 * their outputs. The band split's Linkwitz-Riley crossovers keep the bands in phase, so with
 * every branch empty and at unity the sum is the input with a flat magnitude. Branches are
 * delayed to the latency of the slowest one, so effects with lookahead do not comb-filter
 * against the others.
 *
 * Meter readings for the group id hold `[peakL, peakR, rmsL, rmsR]` per branch (post-fader),
 * followed by the same four values for the sum. A band split watched in an open display also
 * reports its input and output spectra as the group's signal.
 */
export class ParallelStage implements Stage {
    private branches: Branch[] = [];
    private inputLeft = new Float32Array(128);
    private inputRight = new Float32Array(128);
    private branchLeft = new Float32Array(128);
    private branchRight = new Float32Array(128);
    private readonly sumMeter = new LevelMeter();
    private sumLeft = new Float32Array(128);
    private sumRight = new Float32Array(128);
    private readonly splitter = new MultibandSplitter();
    /** One buffer per band of a band split, for each channel; empty for a parallel group. */
    private bandsLeft: Float32Array[] = [];
    private bandsRight: Float32Array[] = [];
    private readonly probe: SignalProbe;
    private watched = false;

    constructor(
        readonly id: string,
        private readonly sampleRate: number,
    ) {
        this.probe = new SignalProbe('both', sampleRate);
    }

    setWatched(watched: boolean) {
        this.watched = watched;
    }

    configure(group: ParallelGroup, resolve: (effect: Effect) => Stage) {
        const crossovers = group.crossovers;
        if (crossovers === undefined) {
            this.bandsLeft = [];
            this.bandsRight = [];
        } else {
            if (this.bandsLeft.length === 0) {
                this.splitter.reset();
            }
            this.splitter.setCrossovers(crossovers, this.sampleRate);
            const bands = crossovers.length + 1;
            if (this.bandsLeft.length !== bands) {
                const length = this.inputLeft.length;
                this.bandsLeft = Array.from({ length: bands }, () => new Float32Array(length));
                this.bandsRight = Array.from({ length: bands }, () => new Float32Array(length));
            }
        }
        const existing = new Map(this.branches.map((branch) => [branch.id, branch]));
        const soloActive = group.branches.some((branch) => branch.solo);
        this.branches = group.branches.map((config) => {
            const branch = existing.get(config.id) ?? new Branch(config.id, this.sampleRate);
            branch.chain.setStages(config.effects.map(resolve));
            branch.setMix(config, soloActive);
            return branch;
        });
        const latency = this.latency;
        this.branches.forEach((branch) => branch.delay.setDelay(latency - branch.chain.latency));
    }

    get latency() {
        return Math.max(0, ...this.branches.map((branch) => branch.chain.latency));
    }

    private ensureScratch(frames: number) {
        this.inputLeft = ensureCapacity(this.inputLeft, frames);
        this.inputRight = ensureCapacity(this.inputRight, frames);
        this.branchLeft = ensureCapacity(this.branchLeft, frames);
        this.branchRight = ensureCapacity(this.branchRight, frames);
        this.sumLeft = ensureCapacity(this.sumLeft, frames);
        this.sumRight = ensureCapacity(this.sumRight, frames);
        for (let band = 0; band < this.bandsLeft.length; band++) {
            this.bandsLeft[band] = ensureCapacity(this.bandsLeft[band], frames);
            this.bandsRight[band] = ensureCapacity(this.bandsRight[band], frames);
        }
    }

    /** Runs one branch on `sourceLeft`/`sourceRight` and adds its output to the sum. */
    private runBranch(
        branch: Branch,
        sourceLeft: Float32Array,
        sourceRight: Float32Array,
        frames: number,
    ) {
        const left = this.branchLeft;
        const right = this.branchRight;
        const sumLeft = this.sumLeft;
        const sumRight = this.sumRight;
        left.set(sourceLeft.subarray(0, frames));
        right.set(sourceRight.subarray(0, frames));
        branch.chain.process(left, right, frames);
        branch.delay.process(left, right, frames);
        for (let i = 0; i < frames; i++) {
            // Width scales the side signal: 0 folds the branch to mono.
            const width = branch.width.next();
            const mid = (left[i] + right[i]) * 0.5;
            const side = (left[i] - right[i]) * 0.5 * width;
            left[i] = (mid + side) * branch.gainLeft.next();
            right[i] = (mid - side) * branch.gainRight.next();
            sumLeft[i] += left[i];
            sumRight[i] += right[i];
        }
        branch.meter.add(left, right, frames);
    }

    process(left: Float32Array, right: Float32Array, frames: number) {
        this.ensureScratch(frames);
        this.inputLeft.set(left.subarray(0, frames));
        this.inputRight.set(right.subarray(0, frames));
        this.sumLeft.fill(0, 0, frames);
        this.sumRight.fill(0, 0, frames);
        const split = this.bandsLeft.length > 0;
        if (split) {
            this.probe.observeInput(left, right, frames);
            this.bandsLeft[0].set(this.inputLeft.subarray(0, frames));
            this.bandsRight[0].set(this.inputRight.subarray(0, frames));
            this.splitter.split(this.bandsLeft, frames, 0);
            this.splitter.split(this.bandsRight, frames, 1);
        }
        for (let index = 0; index < this.branches.length; index++) {
            this.runBranch(
                this.branches[index],
                split ? this.bandsLeft[index] : this.inputLeft,
                split ? this.bandsRight[index] : this.inputRight,
                frames,
            );
        }
        this.sumMeter.add(this.sumLeft, this.sumRight, frames);
        left.set(this.sumLeft.subarray(0, frames));
        right.set(this.sumRight.subarray(0, frames));
        if (split) {
            this.probe.observeOutput(left, right, frames);
        }
    }

    reset() {
        this.branches.forEach((branch) => {
            branch.chain.reset();
            branch.delay.reset();
        });
        this.splitter.reset();
        this.probe.reset();
    }

    meterTasks(into: MeterSink, tasks: MeterTask[]) {
        this.branches.forEach((branch) => branch.chain.meterTasks(into, tasks));
        // Only a band split draws spectra; a plain group's display shows levels.
        const spectra = this.watched && this.bandsLeft.length > 0;
        tasks.push({
            heavy: spectra,
            run: () => {
                if (this.bandsLeft.length > 0) {
                    into.signals[this.id] = this.probe.take(spectra);
                }
                // Filled in place rather than spread together: this runs on the audio thread.
                const readings: number[] = [];
                const push = (meter: LevelMeter) => {
                    const { peak, rms } = meter.take();
                    readings.push(peak[0], peak[1], rms[0], rms[1]);
                };
                this.branches.forEach((branch) => push(branch.meter));
                push(this.sumMeter);
                into.effects[this.id] = readings;
            },
        });
    }
}
