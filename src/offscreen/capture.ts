import { RackGraph } from '../engine/graph';
import type { RackState } from '../shared/effects';
import type { OpenSession } from './sessions';

/**
 * Captures a tab's audio and plays it through `rack`. If any step fails, the capture and the
 * audio context opened so far are released, so a failed start leaves nothing running.
 */
export async function openTabCapture(
    streamId: string,
    rack: RackState,
): Promise<OpenSession<RackGraph>> {
    // Tab capture takes Chrome's legacy `mandatory` constraints, which the DOM types lack.
    const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
            mandatory: { chromeMediaSource: 'tab', chromeMediaSourceId: streamId },
        },
        video: false,
    } as MediaStreamConstraints);
    let context: AudioContext | undefined;
    const release = () => {
        stream.getTracks().forEach((track) => track.stop());
        void context?.close();
    };
    try {
        context = new AudioContext({ latencyHint: 'interactive' });
        const source = context.createMediaStreamSource(stream);
        const graph = await RackGraph.create(context, source, rack);
        await context.resume();
        return {
            graph,
            onEnded: (listener) => {
                stream
                    .getAudioTracks()
                    .forEach((track) => track.addEventListener('ended', listener, { once: true }));
            },
            close: () => {
                graph.dispose();
                release();
            },
        };
    } catch (error) {
        release();
        throw error;
    }
}
