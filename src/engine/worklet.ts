import { RackProcessor } from '../dsp/rack';
import type { RackState } from '../shared/effects';
import { METER_RATE } from '../shared/messages';

export const PROCESSOR_NAME = 'audiorack-processor';

/**
 * Runs the rack. While some view listens it gathers meters at {@link METER_RATE}, spread over
 * audio blocks so no block carries all the FFTs at once; with nobody listening it measures
 * nothing but the audio itself.
 */
class AudioRackProcessor extends AudioWorkletProcessor {
    private readonly rack = new RackProcessor(sampleRate);
    private readonly meterInterval = Math.round(sampleRate / METER_RATE);
    private sinceMeter = 0;
    /** The context time at which the frame being gathered began. */
    private meterTime = 0;
    private listening = false;
    /** The first frame after listening starts holds what built up meanwhile; it is dropped. */
    private dropNext = false;
    private left = new Float32Array(128);
    private right = new Float32Array(128);

    constructor() {
        super();
        this.port.onmessage = (
            event: MessageEvent<{
                type: string;
                rack?: RackState;
                active?: boolean;
                ids?: string[];
            }>,
        ) => {
            const { data } = event;
            if (data.type === 'rack' && data.rack) {
                this.rack.setRack(data.rack);
            } else if (data.type === 'watch') {
                this.rack.setWatched(data.ids ?? []);
                if (data.active && !this.listening) {
                    this.dropNext = true;
                    this.sinceMeter = this.meterInterval;
                }
                this.listening = data.active === true;
            }
        };
    }

    process(inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
        const output = outputs[0];
        const input = inputs[0];
        const frames = output[0]?.length ?? 128;
        if (this.left.length < frames) {
            this.left = new Float32Array(frames);
            this.right = new Float32Array(frames);
        }
        const left = this.left;
        const right = this.right;
        if (input && input.length > 0) {
            left.set(input[0]);
            right.set(input[1] ?? input[0]);
        } else {
            left.fill(0);
            right.fill(0);
        }
        this.rack.process(left, right, frames);
        output[0]?.set(left.subarray(0, frames));
        output[1]?.set(right.subarray(0, frames));
        if (this.listening) {
            this.meter(frames);
        }
        return true;
    }

    private meter(frames: number) {
        this.sinceMeter += frames;
        if (this.sinceMeter >= this.meterInterval && !this.rack.metering) {
            // Keep what is left over, so frames come at the meter rate on average even though
            // they start on block boundaries; a frame that ran late does not make up for it.
            this.sinceMeter = Math.min(this.sinceMeter - this.meterInterval, this.meterInterval);
            this.meterTime = currentTime;
            this.rack.beginMeters();
        }
        const meters = this.rack.continueMeters();
        if (!meters) {
            return;
        }
        if (this.dropNext) {
            this.dropNext = false;
        } else {
            this.port.postMessage({ type: 'meters', meters, time: this.meterTime });
        }
    }
}

registerProcessor(PROCESSOR_NAME, AudioRackProcessor);
