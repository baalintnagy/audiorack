import { RackGraph, type TelemetrySubscription } from '../../engine/graph';
import type { RackState } from '../../shared/effects';
import { DEMO_TRACK_LABEL, demoTrack } from '../demo-signal';
import type { TelemetryStore } from '../telemetry';
import { type Backend, type BackendStatus, errorMessage } from './types';

/** Runs the rack in the page itself, for development and trying effects on local files. */
export class LocalBackend implements Backend {
    readonly kind = 'local';

    constructor() {
        // Render the demo track in the background so Play starts immediately. A failure is
        // reported when Play waits for the same track.
        void demoTrack().catch(() => undefined);
    }
    private context?: AudioContext;
    private graph?: RackGraph;
    private source?: AudioNode & { stop?: () => void };
    private media?: HTMLAudioElement;
    private rack?: RackState;
    private label = DEMO_TRACK_LABEL;
    private file?: File;
    private listeners = new Set<() => void>();

    async status(): Promise<BackendStatus> {
        return { active: this.graph !== undefined, label: this.label };
    }

    private async createSource(context: AudioContext): Promise<AudioNode> {
        if (this.file) {
            const media = new Audio(URL.createObjectURL(this.file));
            media.loop = true;
            this.media = media;
            await media.play();
            return context.createMediaElementSource(media);
        }
        const source = context.createBufferSource();
        source.buffer = await demoTrack();
        source.loop = true;
        source.start();
        return source;
    }

    async start(): Promise<BackendStatus> {
        if (this.graph || !this.rack) {
            return this.status();
        }
        try {
            this.context ??= new AudioContext({ latencyHint: 'interactive' });
            await this.context.resume();
            const source = await this.createSource(this.context);
            this.source = source;
            this.graph = await RackGraph.create(this.context, source, this.rack);
            // The rack may have changed while the graph was being created, before `pushRack`
            // could reach it.
            this.graph.setRack(this.rack);
            this.listeners.forEach((attach) => attach());
            return this.status();
        } catch (error) {
            return { active: false, label: this.label, error: errorMessage(error) };
        }
    }

    async stop(): Promise<BackendStatus> {
        this.graph?.dispose();
        this.graph = undefined;
        this.source?.stop?.();
        this.source = undefined;
        if (this.media) {
            this.media.pause();
            URL.revokeObjectURL(this.media.src);
            this.media = undefined;
        }
        return this.status();
    }

    async loadFile(file: File): Promise<BackendStatus> {
        const running = this.graph !== undefined;
        await this.stop();
        this.file = file;
        this.label = file.name;
        return running ? this.start() : this.status();
    }

    watchStatus() {
        // Only this page starts and stops the in-page engine.
        return () => {};
    }

    pushRack(rack: RackState) {
        this.rack = rack;
        this.graph?.setRack(rack);
    }

    connect(store: TelemetryStore) {
        let subscription: TelemetrySubscription | undefined;
        const attach = () => {
            subscription?.close();
            subscription = this.graph?.subscribe((telemetry) => store.publish(telemetry));
            subscription?.watch(store.watched);
        };
        attach();
        this.listeners.add(attach);
        const stopWatching = store.onWatchesChanged((ids) => subscription?.watch(ids));
        return () => {
            stopWatching();
            this.listeners.delete(attach);
            subscription?.close();
        };
    }
}
