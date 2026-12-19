import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultRack } from '../src/shared/effects';

const create = vi.hoisted(() => vi.fn());
vi.mock('../src/engine/graph', () => ({ RackGraph: { create } }));

const { openTabCapture } = await import('../src/offscreen/capture');

/** A captured stream and the audio contexts made for it, as far as the capture uses them. */
function fakeAudio() {
    const tracks = [{ stopped: false, stop: () => (tracks[0].stopped = true) }];
    const contexts: { closed: boolean }[] = [];
    vi.stubGlobal('navigator', {
        mediaDevices: { getUserMedia: async () => ({ getTracks: () => tracks }) },
    });
    vi.stubGlobal(
        'AudioContext',
        class {
            closed = false;
            constructor() {
                contexts.push(this);
            }
            createMediaStreamSource() {
                return {};
            }
            async resume() {}
            async close() {
                this.closed = true;
            }
        },
    );
    return { tracks, contexts };
}

afterEach(() => {
    vi.unstubAllGlobals();
    create.mockReset();
});

describe('tab capture', () => {
    it('stops the capture and closes its audio context when the engine fails to start', async () => {
        const { tracks, contexts } = fakeAudio();
        create.mockRejectedValue(new Error('no worklet'));
        await expect(openTabCapture('stream', defaultRack())).rejects.toThrow('no worklet');
        expect(tracks[0].stopped).toBe(true);
        expect(contexts.map((context) => context.closed)).toEqual([true]);
    });

    it('releases the engine, the capture and the context when closed', async () => {
        const { tracks, contexts } = fakeAudio();
        const graph = { dispose: vi.fn() };
        create.mockResolvedValue(graph);
        const session = await openTabCapture('stream', defaultRack());
        expect(tracks[0].stopped).toBe(false);
        session.close();
        expect(graph.dispose).toHaveBeenCalledOnce();
        expect(tracks[0].stopped).toBe(true);
        expect(contexts[0].closed).toBe(true);
    });
});
