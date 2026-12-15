import type { RackState } from '../shared/effects';
import type { MeterFrame, Telemetry } from '../shared/messages';
import { Watches } from './watches';
import workletUrl from './worklet.ts?worker&url';

const PROCESSOR_NAME = 'audiorack-processor';
const loadedContexts = new WeakSet<BaseAudioContext>();

/** A view's subscription to an engine's telemetry. */
export interface TelemetrySubscription {
    /** Sets the effects whose displays the view shows, which the engine measures in detail. */
    watch(ids: readonly string[]): void;
    close(): void;
}

/**
 * Wires a source through the rack worklet to the context destination and passes on its
 * telemetry. Everything the editors show is measured in the worklet, each effect on its own
 * signal, and only while some view listens; see {@link Watches}.
 */
export class RackGraph {
    private readonly listeners = new Map<object, (telemetry: Telemetry) => void>();
    private readonly watches = new Watches<object>();
    /** The wall-clock time, in milliseconds, at which the context's audio clock read zero. */
    private readonly epoch: number;

    private constructor(
        readonly context: AudioContext,
        private readonly source: AudioNode,
        private readonly node: AudioWorkletNode,
    ) {
        this.epoch = Date.now() - context.currentTime * 1000;
        source.connect(node);
        node.connect(context.destination);
        node.port.onmessage = (
            event: MessageEvent<{ type: string; meters: MeterFrame; time: number }>,
        ) => {
            if (event.data.type === 'meters' && this.listeners.size > 0) {
                const telemetry = this.telemetry(event.data.meters, event.data.time);
                this.listeners.forEach((listener) => listener(telemetry));
            }
        };
    }

    static async create(context: AudioContext, source: AudioNode, rack: RackState) {
        if (!loadedContexts.has(context)) {
            await context.audioWorklet.addModule(workletUrl);
            loadedContexts.add(context);
        }
        const node = new AudioWorkletNode(context, PROCESSOR_NAME, {
            numberOfInputs: 1,
            numberOfOutputs: 1,
            outputChannelCount: [2],
            channelCount: 2,
            channelCountMode: 'explicit',
            channelInterpretation: 'speakers',
        });
        const graph = new RackGraph(context, source, node);
        graph.setRack(rack);
        return graph;
    }

    setRack(rack: RackState) {
        this.node.port.postMessage({ type: 'rack', rack });
    }

    subscribe(listener: (telemetry: Telemetry) => void): TelemetrySubscription {
        const subscriber = {};
        this.listeners.set(subscriber, listener);
        this.watches.set(subscriber);
        this.sendWatches();
        return {
            watch: (ids) => {
                if (this.listeners.has(subscriber)) {
                    this.watches.set(subscriber, ids);
                    this.sendWatches();
                }
            },
            close: () => {
                this.listeners.delete(subscriber);
                this.watches.delete(subscriber);
                this.sendWatches();
            },
        };
    }

    /** Tells the worklet whether anyone listens, and which effects to measure in detail. */
    private sendWatches() {
        this.node.port.postMessage({
            type: 'watch',
            active: this.watches.active,
            ids: this.watches.union(),
        });
    }

    /** A frame of telemetry for meters gathered from `time` on the context's audio clock. */
    private telemetry(meters: MeterFrame, time: number): Telemetry {
        return { sampleRate: this.context.sampleRate, time: this.epoch + time * 1000, meters };
    }

    dispose() {
        this.listeners.clear();
        this.node.port.onmessage = null;
        this.source.disconnect();
        this.node.disconnect();
    }
}
