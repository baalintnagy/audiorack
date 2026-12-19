import { describe, expect, it } from 'vitest';
import { defaultRack, type RackState } from '../src/shared/effects';
import { CaptureSessions, type OpenSession } from '../src/offscreen/sessions';

class FakeGraph {
    racks: RackState[] = [];

    setRack(rack: RackState) {
        this.racks.push(rack);
    }
}

interface Opening {
    streamId: string;
    succeed(): FakeSession;
    fail(error: Error): void;
}

interface FakeSession extends OpenSession<FakeGraph> {
    closed: boolean;
    end(): void;
}

/** Sessions whose captures open only when the test says so. */
function setup() {
    const openings: Opening[] = [];
    const ended: number[] = [];
    const sessions = new CaptureSessions<FakeGraph>(
        (streamId) =>
            new Promise((resolve, reject) => {
                openings.push({
                    streamId,
                    succeed: () => {
                        const listeners: (() => void)[] = [];
                        const session: FakeSession = {
                            graph: new FakeGraph(),
                            closed: false,
                            onEnded: (listener) => listeners.push(listener),
                            close: () => {
                                session.closed = true;
                            },
                            end: () => listeners.forEach((listener) => listener()),
                        };
                        resolve(session);
                        return session;
                    },
                    fail: reject,
                });
            }),
        (tabId) => ended.push(tabId),
    );
    return { sessions, openings, ended };
}

const rack = (inputDb: number): RackState => ({ ...defaultRack(), inputDb });

describe('capture sessions', () => {
    it('closes a session that opens after its tab was stopped', async () => {
        const { sessions, openings } = setup();
        const started = sessions.start(1, 'a', rack(0), 'tab');
        sessions.stop(1);
        const session = openings[0].succeed();
        await started;
        expect(session.closed).toBe(true);
        expect(sessions.tabs).toEqual([]);
    });

    it('keeps the newer start when a tab is stopped and started again while opening', async () => {
        const { sessions, openings } = setup();
        const first = sessions.start(1, 'a', rack(0), 'tab');
        sessions.stop(1);
        const second = sessions.start(1, 'b', rack(0), 'tab');
        const stale = openings[0].succeed();
        const current = openings[1].succeed();
        await Promise.all([first, second]);
        expect(stale.closed).toBe(true);
        expect(current.closed).toBe(false);
        expect(sessions.tabs).toEqual([1]);
    });

    it('can start a tab again after a failed start', async () => {
        const { sessions, openings } = setup();
        const failed = sessions.start(1, 'a', rack(0), 'tab');
        openings[0].fail(new Error('no worklet'));
        await expect(failed).rejects.toThrow('no worklet');
        expect(sessions.tabs).toEqual([]);

        const retried = sessions.start(1, 'b', rack(0), 'tab');
        openings[1].succeed();
        await retried;
        expect(sessions.tabs).toEqual([1]);
    });

    it("plays a tab's own rack sent while it was starting", async () => {
        const { sessions, openings } = setup();
        const started = sessions.start(1, 'a', rack(0), 'tab');
        sessions.updateRack(1, rack(3), 'tab');
        const session = openings[0].succeed();
        await started;
        expect(session.graph.racks.at(-1)?.inputDb).toBe(3);
    });

    it('stops a session whose capture ended and reports it once', async () => {
        const { sessions, openings, ended } = setup();
        const started = sessions.start(1, 'a', rack(0), 'tab');
        const session = openings[0].succeed();
        await started;
        session.end();
        session.end();
        expect(session.closed).toBe(true);
        expect(sessions.tabs).toEqual([]);
        expect(ended).toEqual([1]);
    });

    it('hands the engine to views waiting for it, but not to those that went away', async () => {
        const { sessions, openings } = setup();
        const reached: string[] = [];
        sessions.whenRunning(1, () => reached.push('stayed'));
        const stopWaiting = sessions.whenRunning(1, () => reached.push('left'));
        stopWaiting();
        const started = sessions.start(1, 'a', rack(0), 'tab');
        openings[0].succeed();
        await started;
        expect(reached).toEqual(['stayed']);

        sessions.whenRunning(1, () => reached.push('later'));
        expect(reached).toEqual(['stayed', 'later']);
    });
});
