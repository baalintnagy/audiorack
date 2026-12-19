/**
 * Returns a runner that runs the tasks given to it one after another, each once the previous one
 * has settled, whether it succeeded or failed. Each call returns its own task's result.
 */
export function serially(): <T>(task: () => Promise<T>) => Promise<T> {
    let tail: Promise<unknown> = Promise.resolve();
    return (task) => {
        const run = tail.then(task);
        // A failed task is reported to its own caller; the next one runs regardless.
        tail = run.catch(() => undefined);
        return run;
    };
}
