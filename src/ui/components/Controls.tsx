import type { ReactNode } from 'react';

/** With a `label`, the toggle shows an icon as its children and the label is its accessible name. */
export function Toggle({
    active,
    onChange,
    children,
    title,
    label,
    color,
    className = '',
}: {
    active: boolean;
    onChange: (active: boolean) => void;
    children: ReactNode;
    title?: string;
    label?: string;
    color?: string;
    className?: string;
}) {
    return (
        <button
            type="button"
            className={`toggle ${label ? 'icon' : ''} ${active ? 'on' : ''} ${className}`}
            aria-pressed={active}
            aria-label={label}
            title={title ?? label}
            style={color ? { ['--toggle-color' as string]: color } : undefined}
            onClick={() => onChange(!active)}
        >
            {children}
        </button>
    );
}

export function Segmented<T extends string | number>({
    value,
    options,
    onChange,
    label,
    color,
    vertical = false,
}: {
    value: T;
    /** With an `icon`, the label becomes the accessible name and `title` the hover hint. */
    options: { value: T; label: string; icon?: ReactNode; title?: string }[];
    onChange: (value: T) => void;
    label?: string;
    color?: string;
    vertical?: boolean;
}) {
    return (
        <div
            className={`segmented ${vertical ? 'vertical' : ''}`}
            role="radiogroup"
            aria-label={label}
            style={color ? { ['--toggle-color' as string]: color } : undefined}
        >
            {label && <span className="segmented-label">{label}</span>}
            <div className="segmented-options">
                {options.map((option) => (
                    <button
                        type="button"
                        key={option.value}
                        role="radio"
                        aria-checked={option.value === value}
                        className={`${option.value === value ? 'on' : ''} ${option.icon ? 'icon' : ''}`}
                        onClick={() => onChange(option.value)}
                        title={option.title}
                        aria-label={option.icon ? option.label : undefined}
                    >
                        {option.icon ?? option.label}
                    </button>
                ))}
            </div>
        </div>
    );
}

export function PowerIcon() {
    return (
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
            <path
                d="M8 1.5v6M4.4 3.6a5.5 5.5 0 1 0 7.2 0"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
            />
        </svg>
    );
}

/** A chevron pointing left, or right when `right` is set. */
export function ChevronIcon({ right = false }: { right?: boolean }) {
    return (
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
            <path
                d={right ? 'M6 3l5 5-5 5' : 'M10 3 5 8l5 5'}
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
        </svg>
    );
}

/** Two columns of dots, marking something that can be dragged to reorder it. */
export function GripIcon() {
    return (
        <svg viewBox="0 0 10 16" width="8" height="14" aria-hidden="true">
            {[3, 7].flatMap((x) =>
                [3, 8, 13].map((y) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.2" />),
            )}
        </svg>
    );
}

/** A floppy disk, for saving a preset. */
export function SaveIcon() {
    return (
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
            <path
                d="M2.5 2.5h8.5l2.5 2.5v8.5h-11zM5 2.5v3.5h5.5V2.5M5 13.5V9.5h6v4"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinejoin="round"
            />
        </svg>
    );
}

/** An arrow into a tray, for exporting to a file; `up` points it out of the tray, for importing. */
export function FileArrowIcon({ up = false }: { up?: boolean }) {
    return (
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
            <path
                d={
                    up
                        ? 'M8 10.5V2M4.8 5.2 8 2l3.2 3.2M2.5 10v3.5h11V10'
                        : 'M8 2v8.5M4.8 7.3 8 10.5l3.2-3.2M2.5 10v3.5h11V10'
                }
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
        </svg>
    );
}

/** The signal path detouring around an effect. */
export function BypassIcon() {
    return (
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
            <rect x="5.5" y="9" width="5" height="5" rx="1" fill="currentColor" opacity="0.5" />
            <path
                d="M1 11.5h2.5C3.5 3.5 12.5 3.5 12.5 11.5H15"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinejoin="round"
                strokeLinecap="round"
            />
        </svg>
    );
}

/** A box with an arrow leaving it, for opening something in a window of its own. */
/**
 * A remove cross, drawn rather than typed: a text "×" sits on the font's baseline and is never
 * quite centered, while these two strokes cross at the middle of their box.
 */
export function CloseIcon({ size = 10 }: { size?: number }) {
    return (
        <svg viewBox="0 0 16 16" width={size} height={size} aria-hidden="true">
            <path
                d="M3.5 3.5l9 9M12.5 3.5l-9 9"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
            />
        </svg>
    );
}

export function PopOutIcon() {
    return (
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
            <path
                d="M9 2h5v5M14 2 7.5 8.5M12 9.5V14H2V4h4.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
            />
        </svg>
    );
}

/** A push pin; filled while pinned. */
export function PinIcon({ pinned }: { pinned: boolean }) {
    return (
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
            <path
                d="M5.5 2h5l-.8 4 2.3 2.5H4L6.3 6z"
                fill={pinned ? 'currentColor' : 'none'}
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinejoin="round"
            />
            <path d="M8 8.5V14" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
    );
}

/**
 * A trace over time, for history displays running on without gaps; while `continuous` is off it
 * breaks for the time they did not see.
 */
export function ContinuousIcon({ continuous }: { continuous: boolean }) {
    return (
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
            <path
                d={
                    continuous
                        ? 'M1.5 10 4 6.5l2.5 3 3-5 2.5 4 3-2'
                        : 'M1.5 10 4 6.5l2 2.4M10.2 5.7l1.8 2.8 2.5-1.7'
                }
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
            {!continuous && (
                <path
                    d="M7.2 12.5h1.6"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    opacity="0.6"
                />
            )}
        </svg>
    );
}

/** A list with an arrow turning back, for putting the panels back in chain order. */
export function ResetOrderIcon() {
    return (
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
            <path
                d="M1.8 4.5h5M1.8 8h5M1.8 11.5h5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
            />
            <path
                d="M10 5.4A3 3 0 1 1 9.38 10.12M11.97 5.75 10 5.4l.68-1.88"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
        </svg>
    );
}

/** A browser window with its side panel. */
export function SidePanelIcon() {
    return (
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
            <rect
                x="1.8"
                y="2.8"
                width="12.4"
                height="10.4"
                rx="1.2"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
            />
            <path d="M10 3v10" stroke="currentColor" strokeWidth="1.5" />
            <path d="M10.5 3.5h3v9h-3z" fill="currentColor" opacity="0.45" />
        </svg>
    );
}

/** A bold plus, sized by the font size, for adding something. */
export function PlusIcon() {
    return (
        <svg className="add-plus" viewBox="0 0 16 16" width="1em" height="1em" aria-hidden="true">
            <path
                d="M8 2.5v11M2.5 8h11"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
            />
        </svg>
    );
}

/** A snowflake, for holding what a display or measurement shows. */
export function FreezeIcon() {
    return (
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
            <path
                d="M8 1.5v13M2.4 4.75l11.2 6.5M2.4 11.25l11.2-6.5M6.2 2.6 8 4.2l1.8-1.6M6.2 13.4 8 11.8l1.8 1.6M2.1 6.8l2.3.7.5-2.3M13.9 9.2l-2.3-.7-.5 2.3M2.1 9.2l2.3-.7.5 2.3M13.9 6.8l-2.3.7-.5-2.3"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.3"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
        </svg>
    );
}

/** An arrow turning back on itself, for returning something to its starting state. */
export function ResetIcon() {
    return (
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
            <path
                d="M3 8a5 5 0 1 0 1.6-3.7M4.6 1.8v2.6h2.6"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
        </svg>
    );
}

/** Parallel lanes joined into a single line, for turning a parallel group into a series chain. */
export function FlattenIcon() {
    return (
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
            <path
                d="M1.5 4h3l3 4-3 4h-3M7.5 8h7"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
            <path
                d="M12 5.5 14.5 8 12 10.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
        </svg>
    );
}

/** A waste bin, for deleting something. */
export function TrashIcon() {
    return (
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
            <path
                d="M2.5 4h11M6 4V2.5h4V4M4 4l.7 9.5h6.6L12 4M6.6 6.5v4.5M9.4 6.5v4.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
        </svg>
    );
}

/** A record dot, or a stop square while `recording`. */
export function RecordIcon({ recording }: { recording: boolean }) {
    return (
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
            {recording ? (
                <rect x="4" y="4" width="8" height="8" rx="1" fill="currentColor" />
            ) : (
                <circle cx="8" cy="8" r="4.5" fill="currentColor" />
            )}
        </svg>
    );
}

/** A note, for opening an audio file. */
export function AudioFileIcon() {
    return (
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
            <path
                d="M6 12V3l7-1.5v9"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinejoin="round"
            />
            <ellipse cx="4.2" cy="12.2" rx="2" ry="1.6" fill="currentColor" />
            <ellipse cx="11.2" cy="10.7" rx="2" ry="1.6" fill="currentColor" />
        </svg>
    );
}

export function ControlGroup({
    title,
    className,
    children,
}: {
    title?: string;
    /** `subpanel` nests the group inside another one. */
    className?: string;
    children: ReactNode;
}) {
    return (
        <div className={className ? `control-group ${className}` : 'control-group'}>
            {title && <div className="control-group-title">{title}</div>}
            <div className="control-group-body">{children}</div>
        </div>
    );
}
