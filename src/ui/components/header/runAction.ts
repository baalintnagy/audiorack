import type { BackendStatus } from '../../backend';

/** Runs a backend action that reports the new status, such as starting or stopping. */
export type RunAction = (action: () => Promise<BackendStatus>) => Promise<void>;
