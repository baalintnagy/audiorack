import { BRANCH_METER_VALUES } from '../../../dsp/parallel';
import type { Telemetry } from '../../../shared/messages';
import { readingsOf } from '../../telemetry';

/** Stereo levels of meter slot `index` of a group: a branch, or the sum after the branches. */
export function groupLevels(telemetry: Telemetry | undefined, groupId: string, index: number) {
    const readings = readingsOf(telemetry, groupId) ?? [];
    const at = (offset: number) => readings[index * BRANCH_METER_VALUES + offset] ?? 0;
    return {
        peak: [at(0), at(1)] as [number, number],
        rms: [at(2), at(3)] as [number, number],
    };
}
