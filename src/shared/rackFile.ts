/** A rack saved to a file, with its panel pins and custom order, and reading one back. */

import type { RackState } from './effects';
import { isRecord } from './guards';
import { normalizeRack } from './normalize';
import { presetPanelOrder, presetPins } from './storage';

/** The ending of a rack file's name. */
export const RACK_FILE_EXTENSION = '.audiorack.json';

/** The panel pins and custom order kept with a rack; empty lists are left out of a file. */
export interface RackFileLayout {
    pins: string[];
    order: string[];
}

/** A rack read back from a file, and the name it came with. */
export interface LoadedRackFile extends RackFileLayout {
    rack: RackState;
    name: string;
}

/** The text of a file holding `rack`, with its pins and order when there are any. */
export function rackFileText(rack: RackState, { pins, order }: RackFileLayout): string {
    const file = {
        ...rack,
        ...(pins.length > 0 ? { pins } : {}),
        ...(order.length > 0 ? { order } : {}),
    };
    return JSON.stringify(file, null, 2);
}

/** The file name a rack is saved under: its preset name, made safe for a file. */
export function rackFileName(presetName: string): string {
    return `${presetName.replace(/[^\w-]+/g, '_') || 'audiorack'}${RACK_FILE_EXTENSION}`;
}

/**
 * Reads a rack file back, repairing what is missing or out of range, as from storage. Its name
 * becomes the preset name. Throws if the text is not JSON.
 */
export function readRackFile(text: string, fileName: string): LoadedRackFile {
    const parsed: unknown = JSON.parse(text);
    const rack = normalizeRack(parsed);
    const extra: Record<string, unknown> = isRecord(parsed) ? parsed : {};
    return {
        rack,
        pins: presetPins(rack, extra.pins),
        order: presetPanelOrder(rack, extra.order),
        name: fileName.replace(/\.audiorack\.json$|\.json$/i, ''),
    };
}
