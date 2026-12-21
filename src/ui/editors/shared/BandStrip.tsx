import type { ReactNode } from 'react';
import { BandChip, Segmented } from '../../components/Controls';
import { bandLabel } from './bandDisplay';

/** What a band chip marks: a band that is soloed, muted or bypassed. */
interface BandFlags {
    solo: boolean;
    mute: boolean;
    bypass: boolean;
}

/**
 * The chips of a band-split effect, one per band, to pick the band its controls edit, and the
 * number of bands at the end.
 */
export function BandStrip({
    bands,
    selected,
    onSelect,
    tint,
    counts,
    onCount,
    onListen,
    picker,
    color,
}: {
    bands: BandFlags[];
    selected: number;
    onSelect: (index: number) => void;
    tint: (index: number) => string;
    /** The band counts offered. */
    counts: number[];
    onCount: (count: number) => void;
    /** Right-clicking a chip listens to its band alone. */
    onListen?: (index: number) => void;
    /** A color picker for each band, shown at the start of its chip. */
    picker?: (index: number) => ReactNode;
    color: string;
}) {
    return (
        <div className="band-strip">
            {bands.map((band, index) => (
                <BandChip
                    key={index}
                    color={tint(index)}
                    selected={index === selected}
                    title={[
                        bands.length === 1
                            ? 'The whole signal, as one band'
                            : `${bandLabel(index, bands.length)} band`,
                        [band.solo && 'soloed', band.mute && 'muted', band.bypass && 'bypassed']
                            .filter(Boolean)
                            .join(', '),
                        onListen
                            ? 'Click to edit it, right-click to hear it alone'
                            : 'Click to edit its settings',
                    ]
                        .filter(Boolean)
                        .join('\n')}
                    onClick={() => onSelect(index)}
                    picker={picker?.(index)}
                    onContextMenu={
                        onListen &&
                        ((event) => {
                            event.preventDefault();
                            onListen(index);
                        })
                    }
                >
                    <span>{bandLabel(index, bands.length)}</span>
                    {band.solo && <span className="badge">S</span>}
                    {band.mute && <span className="badge">M</span>}
                    {band.bypass && <span className="badge">B</span>}
                </BandChip>
            ))}
            <div className="band-strip-end">
                <Segmented
                    info="bands"
                    label="Bands"
                    value={bands.length}
                    options={counts.map((value) => ({
                        value,
                        label: `${value}`,
                        title:
                            value === 1
                                ? 'One band: the whole signal treated alike'
                                : `${value} bands, split at ${value - 1} crossover${value > 2 ? 's' : ''}`,
                    }))}
                    onChange={onCount}
                    color={color}
                />
            </div>
        </div>
    );
}
