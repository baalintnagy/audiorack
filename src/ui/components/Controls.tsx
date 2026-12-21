import type { ButtonHTMLAttributes, ReactNode } from 'react';

/**
 * A button that shows only an icon. Its `label` names it for screen readers and is also its
 * tooltip, unless a longer `hint` is given. With `pressed` it is an on/off button: the `on` class
 * shows the state and `aria-pressed` tells it. `info` names the longer story its hint can tell.
 */
export function IconButton({
    label,
    hint,
    info,
    small = false,
    pressed,
    className = '',
    type = 'button',
    children,
    ...rest
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'title' | 'aria-label' | 'aria-pressed'> & {
    label: string;
    hint?: string;
    info?: string;
    small?: boolean;
    pressed?: boolean;
    children: ReactNode;
}) {
    const classes = ['ghost', small ? 'small' : '', 'icon', pressed ? 'on' : '', className]
        .filter(Boolean)
        .join(' ');
    return (
        <button
            type={type}
            className={classes}
            title={hint ?? label}
            aria-label={label}
            aria-pressed={pressed}
            data-info={info}
            {...rest}
        >
            {children}
        </button>
    );
}

/**
 * The small red cross that removes something it sits on, such as a chain slot or a mixer branch.
 * `label` names it; `hint`, if given, is its tooltip instead, and `info` the story it tells.
 */
export function RemoveButton({
    label,
    hint,
    info = 'remove',
    onClick,
}: {
    label: string;
    hint?: string;
    info?: string;
    onClick: ButtonHTMLAttributes<HTMLButtonElement>['onClick'];
}) {
    return (
        <button
            type="button"
            className="slot-remove"
            aria-label={label}
            title={hint ?? label}
            data-info={info}
            onClick={onClick}
        >
            <CloseIcon box={18} />
        </button>
    );
}

/**
 * A chip that selects one of an effect's bands or taps, drawn in its color. `number`, if given,
 * leads it in a colored dot and `detail` trails it in a dimmer face; `off` dims a band that is
 * switched off.
 */
export function BandChip({
    color,
    selected,
    off = false,
    number,
    detail,
    listening = false,
    onClick,
    onContextMenu,
    remove,
    picker,
    children,
}: {
    color: string;
    selected: boolean;
    off?: boolean;
    number?: number;
    detail?: ReactNode;
    /** Marks the band being listened to on its own with headphones. */
    listening?: boolean;
    onClick: () => void;
    onContextMenu?: ButtonHTMLAttributes<HTMLButtonElement>['onContextMenu'];
    /** With it, a small red cross at the chip's end removes the band. */
    remove?: { label: string; onClick: () => void };
    /** A color picker at the chip's start, for the band's color; it shows `number` itself. */
    picker?: ReactNode;
    children: ReactNode;
}) {
    const chip = (
        <button
            type="button"
            className={`band-chip ${selected ? 'on' : ''} ${off ? 'off' : ''} ${listening ? 'listening' : ''}`}
            style={{ '--chip-color': color }}
            onClick={onClick}
            onContextMenu={onContextMenu}
        >
            {number !== undefined && !picker && <span className="band-chip-index">{number}</span>}
            {children}
            {detail !== undefined && <span className="band-chip-frequency">{detail}</span>}
            {listening && <HeadphonesIcon />}
        </button>
    );
    if (!remove && !picker) {
        return chip;
    }
    return (
        <span
            className={`band-chip-item ${picker ? 'with-picker' : ''} ${remove ? 'with-remove' : ''}`}
        >
            {chip}
            {picker && <span className="band-chip-picker">{picker}</span>}
            {remove && (
                <button
                    type="button"
                    className="slot-remove band-chip-remove"
                    aria-label={remove.label}
                    title={remove.label}
                    onClick={remove.onClick}
                >
                    <CloseIcon box={16} />
                </button>
            )}
        </span>
    );
}

/** Headphones: listening to one band on its own. */
export function HeadphonesIcon() {
    return (
        <svg
            className="headphones-icon"
            viewBox="0 0 16 16"
            width="12"
            height="12"
            aria-hidden="true"
        >
            <path
                d="M2.5 11V8.5a5.5 5.5 0 0 1 11 0V11"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
            />
            <rect x="2" y="9.5" width="3" height="4.5" rx="1" fill="currentColor" />
            <rect x="11" y="9.5" width="3" height="4.5" rx="1" fill="currentColor" />
        </svg>
    );
}

/**
 * With a `label`, the toggle shows an icon as its children and the label is its accessible name.
 * `info` names the longer story its hint can tell.
 */
export function Toggle({
    active,
    onChange,
    children,
    title,
    label,
    info,
    color,
    className = '',
}: {
    active: boolean;
    onChange: (active: boolean) => void;
    children: ReactNode;
    title?: string;
    label?: string;
    info?: string;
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
            data-info={info}
            style={color ? { '--toggle-color': color } : undefined}
            onClick={() => onChange(!active)}
        >
            {children}
        </button>
    );
}

/** A row of options, one of them chosen. `info` names the longer story its hints can tell. */
export function Segmented<T extends string | number>({
    value,
    options,
    onChange,
    label,
    hint,
    info,
    color,
    vertical = false,
}: {
    value: T;
    /** With an `icon`, the label becomes the accessible name and `title` the hover hint. */
    options: { value: T; label: string; icon?: ReactNode; title?: string }[];
    onChange: (value: T) => void;
    label?: string;
    /** The hover hint of the whole control, also of options without a `title` of their own. */
    hint?: string;
    info?: string;
    color?: string;
    vertical?: boolean;
}) {
    return (
        <div
            className={`segmented ${vertical ? 'vertical' : ''}`}
            role="radiogroup"
            aria-label={label}
            title={hint}
            data-info={info}
            style={color ? { '--toggle-color': color } : undefined}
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
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
            <path
                d={right ? 'M6 3l5 5-5 5' : 'M10 3 5 8l5 5'}
                fill="none"
                stroke="currentColor"
                strokeWidth="2.8"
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

/** A box with an arrow leaving it, for opening something in a window of its own. */
/**
 * A remove cross, drawn rather than typed: a text "×" sits on the font's baseline and is never
 * quite centered, while these two strokes cross at the middle of their box.
 */
/**
 * A cross `size` pixels wide. With `box`, the icon fills a square that large with the cross in its
 * middle, so it stays centered in a button of that size at any display scale.
 */
export function CloseIcon({ size = 10, box = size }: { size?: number; box?: number }) {
    const half = (8 * box) / size;
    return (
        <svg
            viewBox={`${8 - half} ${8 - half} ${2 * half} ${2 * half}`}
            width={box}
            height={box}
            aria-hidden="true"
        >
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

/** Two sheets, one over the other: copy. */
export function CopyIcon() {
    return (
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
            <rect
                x="5.5"
                y="5.5"
                width="8"
                height="8.5"
                rx="1.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
            />
            <path
                d="M3.5 10.5h-.5A1 1 0 0 1 2 9.5V3a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
            />
        </svg>
    );
}

/** A clipboard: paste. */
export function PasteIcon() {
    return (
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
            <path
                d="M5.5 3H4a1 1 0 0 0-1 1v9.5a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V4a1 1 0 0 0-1-1h-1.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
            />
            <rect
                x="5.5"
                y="1.5"
                width="5"
                height="3"
                rx="1"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
            />
            <path
                d="M5.5 8h5M5.5 11h3.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="round"
            />
        </svg>
    );
}

/** A tick, for an action that just worked. */
export function CheckIcon() {
    return (
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
            <path
                d="m3 8.5 3.2 3.2L13 4.8"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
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

/** A single panel, shown alone. */
export function SinglePanelIcon() {
    return (
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
            <rect
                x="2.2"
                y="2.2"
                width="11.6"
                height="11.6"
                rx="1.1"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
            />
        </svg>
    );
}

/** Panels stacked one above another, as in the side panel. */
export function StackedPanelsIcon() {
    return (
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
            <rect
                x="2.2"
                y="2"
                width="11.6"
                height="5"
                rx="1.1"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
            />
            <rect
                x="2.2"
                y="9"
                width="11.6"
                height="5"
                rx="1.1"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
            />
        </svg>
    );
}

/** Panels standing side by side in a row. */
export function SideBySideIcon() {
    return (
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
            <rect
                x="2"
                y="2.2"
                width="5"
                height="11.6"
                rx="1.1"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
            />
            <rect
                x="9"
                y="2.2"
                width="5"
                height="11.6"
                rx="1.1"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
            />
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
/** A knob turned back to its default, pointing straight up: settings or readings start over. */
export function ResetIcon() {
    return (
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
            <path
                d="M4.2 12.8a5.4 5.4 0 1 1 7.6 0M8 8.4V4.6M6.6 6 8 4.6 9.4 6"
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
    aside,
    className,
    children,
}: {
    title?: string;
    /** Shown before the title, such as a color picker. */
    aside?: ReactNode;
    /** `subpanel` nests the group inside another one. */
    className?: string;
    children: ReactNode;
}) {
    return (
        <div className={className ? `control-group ${className}` : 'control-group'}>
            {title && (
                <div className="control-group-title">
                    {aside}
                    <span>{title}</span>
                </div>
            )}
            <div className="control-group-body">{children}</div>
        </div>
    );
}
