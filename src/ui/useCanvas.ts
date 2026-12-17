import { useEffect, useRef, type DependencyList } from 'react';
import { useTelemetryStore } from './telemetry';
import type { Telemetry } from '../shared/messages';

export interface CanvasFrame {
    ctx: CanvasRenderingContext2D;
    width: number;
    height: number;
    telemetry: Telemetry | undefined;
    /** True when the frame was triggered by new engine readings. */
    live: boolean;
    /**
     * Number of meter periods since the previous draw: the frames received, and those missed
     * while the page was hidden or the display frozen.
     */
    ticks: number;
}

/**
 * Keeps a HiDPI canvas sized to its element and redraws it when dependencies change,
 * when telemetry arrives, or when it is resized. Redraws are coalesced per animation frame.
 */
export function useCanvas(draw: (frame: CanvasFrame) => void, deps: DependencyList) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const drawRef = useRef(draw);
    drawRef.current = draw;
    const store = useTelemetryStore();
    /** Asks for a redraw, counting `ticks` meter periods towards it. */
    const schedule = useRef<(ticks: number) => void>(() => {});

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) {
            return;
        }
        let frame = 0;
        let pendingTicks = 0;
        const render = () => {
            frame = 0;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
                return;
            }
            const ratio = window.devicePixelRatio || 1;
            const width = canvas.clientWidth;
            const height = canvas.clientHeight;
            // A hidden canvas, such as one in a panel collapsed while panels are moved, has
            // nothing to draw on; it redraws when it is resized back.
            if (width === 0 || height === 0) {
                return;
            }
            if (canvas.width !== Math.round(width * ratio)) {
                canvas.width = Math.round(width * ratio);
            }
            if (canvas.height !== Math.round(height * ratio)) {
                canvas.height = Math.round(height * ratio);
            }
            ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
            ctx.clearRect(0, 0, width, height);
            const ticks = pendingTicks;
            pendingTicks = 0;
            drawRef.current({
                ctx,
                width,
                height,
                telemetry: store.latest,
                live: ticks > 0,
                ticks,
            });
        };
        schedule.current = (ticks: number) => {
            pendingTicks += ticks;
            if (!frame) {
                frame = requestAnimationFrame(render);
            }
        };
        const observer = new ResizeObserver(() => schedule.current(0));
        observer.observe(canvas);
        const unsubscribe = store.subscribe((_, frames) => schedule.current(frames));
        const unsubscribeClear = store.onClear(() => schedule.current(0));
        schedule.current(0);
        return () => {
            observer.disconnect();
            unsubscribe();
            unsubscribeClear();
            cancelAnimationFrame(frame);
        };
    }, [store]);

    useEffect(() => {
        schedule.current(0);
    }, deps);

    return canvasRef;
}
