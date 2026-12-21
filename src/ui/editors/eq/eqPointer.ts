/** The EQ display's pointer: dragging points and guides, turning rings, and adding bands. */

import { useRef, useState, type MouseEvent, type PointerEvent, type WheelEvent } from 'react';
import { MAX_EQ_BANDS, SPECS, type EqBand } from '../../../shared/effects';
import { specValue, wheelStep } from '../../display/handles';
import { nodeHandle, type ControlNode } from '../../display/node';
import { wheelEditsDisplays, type DragHandle } from '../../display/pointer';
import { xToFrequency, yToDb } from '../../graph';
import { fromNormalized, toNormalized } from '../../format';
import { bandAt, hasGain } from './eqDisplay';
import { clamp, roundTo } from '../../../dsp/util';

/** Pointer travel, in pixels, that turns the Q ring through its whole range. */
const RING_DRAG_PIXELS = 160;
/** Share of the pointer movement applied while Shift is held. */
const FINE_SCALE = 0.2;

/** What the EQ display's pointer works on, and the editor's actions it calls. */
interface EqPointerOptions {
    bands: EqBand[];
    selected: EqBand | undefined;
    /** The band heard on its own, if any. */
    listened: EqBand | undefined;
    /** The display's gain range, in dB above and below zero. */
    range: number;
    /** A band's point as a control node, for its guides. */
    bandNode: (band: EqBand, width: number, height: number) => ControlNode<Partial<EqBand>>;
    updateBand: (id: string, patch: Partial<EqBand>) => void;
    selectBand: (band: EqBand) => void;
    addBand: (partial: Partial<EqBand>) => void;
    toggleListen: (band: EqBand) => void;
    stopListening: () => void;
    /** Marks a frequency as the one last worked on, near which a new band goes. */
    touch: (frequency: number) => void;
}

/**
 * Handles the pointer on the EQ display. A point's center moves its band and its ring sets Q;
 * away from the points, the selected band's guides move only its frequency or only its gain.
 * Set `size` to the display's size whenever it is drawn.
 */
export function useEqPointer({
    bands,
    selected,
    listened,
    range,
    bandNode,
    updateBand,
    selectBand,
    addBand,
    toggleListen,
    stopListening,
    touch,
}: EqPointerOptions) {
    const drag = useRef<
        | {
              id: string;
              pointerId: number;
              /** Set while the ring is turned: Q along the knob's scale, and the last pointer y. */
              ring?: { position: number; lastY: number };
              /** Set while a guide is dragged: only its frequency, or only its gain. */
              guide?: DragHandle;
          }
        | undefined
    >(undefined);
    // The band whose ring is under the pointer, to highlight it.
    const [hotRing, setHotRing] = useState<string>();
    // The `id` of the selected band's guide under the pointer, to highlight it.
    const [hotGuide, setHotGuide] = useState<string>();
    const size = useRef({ width: 1, height: 1 });

    const hit = (event: MouseEvent<HTMLCanvasElement>) => {
        const rect = event.currentTarget.getBoundingClientRect();
        const x = event.clientX - rect.left;
        const y = event.clientY - rect.top;
        const { width, height } = size.current;
        const { band, part } = bandAt({ x, y }, bands, width, height, range) ?? {};
        // Away from every point, the selected band's guides: frequency down, gain across.
        const guide =
            band || !selected
                ? undefined
                : nodeHandle({ x, y, width, height }, bandNode(selected, width, height));
        return { x, y, band, part, guide, width, height };
    };

    const onPointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
        const { band, part, guide, x, y, width, height } = hit(event);
        if (guide && selected && event.button === 0) {
            drag.current = { id: selected.id, pointerId: event.pointerId, guide };
            guide.drag?.({ x, y, width, height });
            event.currentTarget.setPointerCapture(event.pointerId);
            return;
        }
        if (band && part === 'ring' && event.button === 0 && !event.altKey) {
            selectBand(band);
            drag.current = {
                id: band.id,
                pointerId: event.pointerId,
                ring: { position: toNormalized(SPECS.q, band.q), lastY: y },
            };
            event.currentTarget.setPointerCapture(event.pointerId);
            return;
        }
        if (band) {
            if (event.button === 2 || event.altKey) {
                if (event.altKey) {
                    updateBand(band.id, { enabled: !band.enabled });
                }
                return;
            }
            selectBand(band);
            drag.current = { id: band.id, pointerId: event.pointerId };
            event.currentTarget.setPointerCapture(event.pointerId);
            return;
        }
        if (event.button !== 0) {
            return;
        }
        touch(Math.round(xToFrequency(x, width)));
    };

    /**
     * A double-click on a point flattens its band and gives it a Q of 1 at the same frequency;
     * away from the points it adds a band there.
     */
    const onDoubleClick = (event: MouseEvent<HTMLCanvasElement>) => {
        drag.current = undefined;
        const { band, guide, x, y, width, height } = hit(event);
        if (band) {
            selectBand(band);
            updateBand(band.id, { gainDb: 0, q: 1 });
        } else if (!guide && bands.length < MAX_EQ_BANDS) {
            addBand({
                frequency: Math.round(xToFrequency(x, width)),
                gainDb: roundTo(yToDb(y, height, range), 1),
            });
        }
    };

    const onPointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
        if (!drag.current) {
            const { band, part, guide } = hit(event);
            event.currentTarget.style.cursor =
                part === 'ring' ? 'ns-resize' : part === 'center' ? 'move' : (guide?.cursor ?? '');
            const hot = part === 'ring' ? band?.id : undefined;
            if (hot !== hotRing) {
                setHotRing(hot);
            }
            if (guide?.id !== hotGuide) {
                setHotGuide(guide?.id);
            }
            return;
        }
        const band = bands.find((candidate) => candidate.id === drag.current?.id);
        if (!band) {
            return;
        }
        const { x, y, width, height } = hit(event);
        const ring = drag.current.ring;
        if (ring) {
            // Up raises Q like a knob; Shift for fine steps.
            const scale = event.shiftKey ? FINE_SCALE : 1;
            ring.position += ((ring.lastY - y) / RING_DRAG_PIXELS) * scale;
            ring.lastY = y;
            updateBand(band.id, { q: specValue(SPECS.q, fromNormalized(SPECS.q, ring.position)) });
            return;
        }
        const guide = drag.current.guide;
        if (guide) {
            guide.drag?.({ x, y, width, height });
            return;
        }
        const frequency = clamp(xToFrequency(x, width), 20, 20000);
        const patch: Partial<EqBand> = { frequency: roundTo(frequency, 1) };
        if (hasGain(band.type) && !event.shiftKey) {
            const gain = Math.min(
                SPECS.gainDb.max,
                Math.max(SPECS.gainDb.min, yToDb(y, height, range)),
            );
            patch.gainDb = roundTo(gain, 1);
        }
        updateBand(band.id, patch);
    };

    const onWheel = (event: WheelEvent<HTMLCanvasElement>) => {
        const { band } = hit(event);
        const target = band ?? selected;
        if (!target || !wheelEditsDisplays()) {
            return;
        }
        const direction = event.deltaY < 0 ? 1 : -1;
        updateBand(target.id, { q: wheelStep(SPECS.q, target.q, direction, event.shiftKey) });
    };

    const onContextMenu = (event: MouseEvent<HTMLCanvasElement>) => {
        event.preventDefault();
        const { band } = hit(event);
        if (band) {
            toggleListen(band);
        } else if (listened) {
            stopListening();
        }
    };

    return {
        size,
        hotRing,
        hotGuide,
        handlers: {
            onPointerDown,
            onPointerMove,
            onPointerUp: () => (drag.current = undefined),
            onPointerCancel: () => (drag.current = undefined),
            onPointerLeave: () => {
                if (!drag.current) {
                    setHotRing(undefined);
                    setHotGuide(undefined);
                }
            },
            onWheel,
            onDoubleClick,
            onContextMenu,
        },
    };
}
