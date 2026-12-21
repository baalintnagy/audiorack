import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { useControlColor } from './effectColor';
import { CloseIcon, HeadphonesIcon } from './icons';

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
    title,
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
    /** The chip's hint: what it stands for, then how to use it. */
    title: string;
    children: ReactNode;
}) {
    const chip = (
        <button
            type="button"
            className={`band-chip ${selected ? 'on' : ''} ${off ? 'off' : ''} ${listening ? 'listening' : ''}`}
            style={{ '--chip-color': color }}
            onClick={onClick}
            onContextMenu={onContextMenu}
            title={title}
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
    color: ownColor,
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
    const color = useControlColor(ownColor);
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
    color: ownColor,
    vertical = false,
}: {
    value: T;
    /** With an `icon`, the label becomes the accessible name and `title` the hover hint. */
    options: { value: T; label: string; icon?: ReactNode; title: string }[];
    onChange: (value: T) => void;
    label?: string;
    /** The hover hint of the whole control, also of options without a `title` of their own. */
    hint?: string;
    info?: string;
    color?: string;
    vertical?: boolean;
}) {
    const color = useControlColor(ownColor);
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

/** Controls set one above another, centered beside the knobs of their group. */
export function Stack({ className = '', children }: { className?: string; children: ReactNode }) {
    return <div className={`stack ${className}`.trim()}>{children}</div>;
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
