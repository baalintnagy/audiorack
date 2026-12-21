import { Segmented } from '../components/Controls';

/** A loudness target ready to pick: its value in LUFS, its label and what it suits. */
export interface LoudnessTarget {
    value: number;
    label: string;
    title: string;
}

/**
 * Common loudness targets as a switch beside a target knob: the one the target matches is chosen,
 * none while the knob is set elsewhere.
 */
export function TargetPresets({
    targets,
    value,
    onChange,
    color,
}: {
    targets: readonly LoudnessTarget[];
    value: number;
    onChange: (value: number) => void;
    color: string;
}) {
    return (
        <Segmented
            info="targetPreset"
            hint="Common loudness targets, in LUFS"
            value={targets.find((target) => target.value === value)?.value ?? 0}
            options={[...targets]}
            onChange={onChange}
            color={color}
        />
    );
}
