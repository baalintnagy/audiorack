/** The presets the user saved, in the order they put them. */

import type { RackState } from '../effects';
import { isRecord } from '../guards';
import { normalizeRack } from '../normalize';
import { MAX_PRESET_NAME } from '../presets';
import { read, write } from './area';
import { presetPanelOrder, presetPins } from './panels';

const PRESETS_KEY = 'userPresets';

export interface UserPreset {
    name: string;
    rack: RackState;
    /** Items of `rack` pinned open in the side panel when the preset was saved. */
    pins?: string[];
    /** The side panel's custom panel order when the preset was saved; absent for chain order. */
    order?: string[];
}

export async function loadUserPresets(): Promise<UserPreset[]> {
    const raw = await read('local', PRESETS_KEY);
    if (!Array.isArray(raw)) {
        return [];
    }
    return raw
        .filter(
            (item): item is { name: string; rack: unknown; pins?: unknown; order?: unknown } =>
                isRecord(item) && typeof item.name === 'string',
        )
        .map((item) => {
            const rack = normalizeRack(item.rack);
            const pins = presetPins(rack, item.pins);
            const order = presetPanelOrder(rack, item.order);
            return {
                name: item.name.slice(0, MAX_PRESET_NAME),
                rack,
                ...(pins.length > 0 ? { pins } : {}),
                ...(order.length > 0 ? { order } : {}),
            };
        });
}

export function saveUserPresets(presets: UserPreset[]): Promise<void> {
    return write('local', PRESETS_KEY, presets);
}
