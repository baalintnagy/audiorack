import type { RackState } from './effects';
import type { RackScope } from './storage';
import { isRecord } from './guards';

/** Stereo peak and RMS levels, linear. */
export interface Levels {
    peak: [number, number];
    rms: [number, number];
}

/**
 * What one effect's own signal looked like since the previous frame: its levels going in and
 * coming out and, for effects that draw them, its spectra as log-spaced magnitudes in dBFS.
 * Displays of an effect read this rather than the rack's input and output, so the rack's input
 * and output gain never change them.
 */
export interface SignalReading {
    input: Levels;
    output: Levels;
    pre?: number[];
    post?: number[];
}

export interface MeterFrame {
    /** The rack's own input and output levels, for its master meters. */
    inputPeak: [number, number];
    inputRms: [number, number];
    outputPeak: [number, number];
    outputRms: [number, number];
    /** Gain reduction (dB) or other readings keyed by effect id, and branch levels by group id. */
    effects: Record<string, number[]>;
    /** Each effect's own signal, keyed by effect id; none for a bypassed effect. */
    signals: Record<string, SignalReading>;
}

/** How many meter frames the engine gathers per second while some view listens. */
export const METER_RATE = 30;

/** The time between two meter frames, in milliseconds. */
export const METER_PERIOD_MS = 1000 / METER_RATE;

export interface Telemetry {
    sampleRate: number;
    /**
     * When the frame was gathered, in milliseconds since the epoch, counted on the audio clock
     * so frames are exactly as far apart as the audio between them. Displays that draw history
     * use it to tell how many frames they did not receive, such as while the page was hidden.
     */
    time: number;
    meters: MeterFrame;
}

export interface CaptureStatus {
    capturing: boolean;
    sessions: number[];
    error?: string;
}

/** Whether a reply from the background is a {@link CaptureStatus}, as far as it can be trusted. */
export function isCaptureStatus(value: unknown): value is CaptureStatus {
    return (
        isRecord(value) &&
        typeof value.capturing === 'boolean' &&
        Array.isArray(value.sessions) &&
        value.sessions.every((id) => typeof id === 'number') &&
        (value.error === undefined || typeof value.error === 'string')
    );
}

export type BackgroundMessage =
    | { target: 'background'; type: 'start-capture'; tabId: number }
    | { target: 'background'; type: 'stop-capture'; tabId: number }
    | { target: 'background'; type: 'get-status'; tabId: number }
    | { target: 'background'; type: 'session-ended'; tabId: number }
    | {
          target: 'background';
          type: 'open-window';
          tabId: number;
          /** A page of this extension. */
          url: string;
          width: number;
          height: number;
      };

/**
 * `rack` with scope `shared` replaces the shared rack and makes the tab follow it; with scope
 * `tab` it gives the tab a rack of its own.
 */
export type OffscreenMessage =
    | {
          target: 'offscreen';
          type: 'start';
          tabId: number;
          streamId: string;
          rack: RackState;
          scope: RackScope;
      }
    | { target: 'offscreen'; type: 'stop'; tabId: number }
    | { target: 'offscreen'; type: 'rack'; tabId: number; rack: RackState; scope: RackScope }
    | { target: 'offscreen'; type: 'list' };

type RuntimeMessage = BackgroundMessage | OffscreenMessage;

export const TELEMETRY_PORT_PREFIX = 'telemetry:';

/**
 * Sent by a view over its telemetry port, and to the worklet: the effects whose displays are
 * open, which the engine measures in detail. See `Watches`.
 */
export interface WatchMessage {
    type: 'watch';
    ids: string[];
}

/** Whether a port message is a {@link WatchMessage}, as far as it can be trusted. */
export function isWatchMessage(value: unknown): value is WatchMessage {
    return (
        isRecord(value) &&
        value.type === 'watch' &&
        Array.isArray(value.ids) &&
        value.ids.every((id) => typeof id === 'string')
    );
}

export function isRuntimeMessage(value: unknown): value is RuntimeMessage {
    return isRecord(value) && 'target' in value && typeof value.type === 'string';
}
