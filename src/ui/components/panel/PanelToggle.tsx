import type { ReactNode } from 'react';
import { IconButton, Toggle } from '../Controls';

/**
 * An on/off button of a panel header, showing only its icon. Plain, it lights the icon in the
 * effect's color while on, as for pinning; with a `tint` it fills with that color instead, as
 * for the switches that change what the panel shows or plays, such as freeze and bypass.
 */
export function PanelToggle({
    pressed,
    onChange,
    label,
    hint,
    info,
    tint,
    className,
    children,
}: {
    pressed: boolean;
    onChange: (pressed: boolean) => void;
    label: string;
    hint?: string;
    info: string;
    tint?: string;
    className?: string;
    children: ReactNode;
}) {
    if (tint) {
        return (
            <Toggle
                active={pressed}
                onChange={onChange}
                color={tint}
                label={label}
                title={hint}
                info={info}
                className={className ? `small ${className}` : 'small'}
            >
                {children}
            </Toggle>
        );
    }
    return (
        <IconButton
            small
            pressed={pressed}
            className="pin-button"
            label={label}
            hint={hint}
            info={info}
            onClick={() => onChange(!pressed)}
        >
            {children}
        </IconButton>
    );
}
