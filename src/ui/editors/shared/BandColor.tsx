import type { ReactNode } from 'react';
import { ColorPicker } from '../../components/ColorPicker';

/**
 * Picks the color of a band, tap or branch. Without a color of its own it keeps the one it gets
 * by its place, `fallback`; choosing that one again clears its own.
 */
export function BandColor({
    name,
    kind,
    color,
    fallback,
    onChange,
    label,
}: {
    /** What is colored, as shown: "Band 2", "Low", "Tap 1". */
    name: string;
    /** What kind of thing it is, for the reset: band, tap or branch. */
    kind: string;
    color: string | undefined;
    fallback: string;
    onChange: (color: string | undefined) => void;
    /** Shown in the dot, such as the number of the band. */
    label?: ReactNode;
}) {
    return (
        <ColorPicker
            color={color}
            fallback={fallback}
            onChange={onChange}
            subject={`color of ${name}`}
            owner={`this ${kind}`}
            label={label}
        />
    );
}
