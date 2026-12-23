import { useRef, useState } from 'react';
import { EFFECT_OVERVIEW } from '../hints/info';
import {
    EFFECT_INFO,
    EFFECT_TYPES,
    BAND_SPLIT_INFO,
    PARALLEL_INFO,
    type EffectInfo,
    type EffectType,
} from '../../shared/effects';
import { useDismiss } from '../useDismiss';
import { PlusIcon } from './icons';

/** What the add menu can create: an effect, or a parallel group in the main chain. */
export type AddKind = EffectType | 'parallel' | 'bandsplit';

const MENU_WIDTH = 290;

/** The groups of the menu, in order, with their headings. */
const CATEGORIES: { category: EffectInfo['category']; heading: string }[] = [
    { category: 'processor', heading: 'Processors' },
    { category: 'effect', heading: 'Effects' },
    { category: 'analyzer', heading: 'Analyzers' },
];

function MenuItem({
    label,
    description,
    color,
    subject,
    onClick,
}: {
    label: string;
    description: string;
    color: string;
    /** The effect type or kind of group it adds, whose story its hint tells. */
    subject: string;
    onClick: () => void;
}) {
    return (
        <button
            type="button"
            role="menuitem"
            className="menu-item"
            title={`${label}\n${description}`}
            data-effect={subject}
            data-info={EFFECT_OVERVIEW}
            onClick={onClick}
        >
            <span className="menu-swatch" style={{ background: color }} />
            <span className="menu-item-text">
                <strong>{label}</strong>
                <small>{description}</small>
            </span>
        </button>
    );
}

/**
 * The "+" button. `header` is the button in the app header, which adds to the main chain at
 * the selection; `lane` is the small one at the end of a parallel branch, which only offers
 * effects.
 */
export function AddMenu({
    onAdd,
    disabled,
    disabledReason,
    variant,
}: {
    onAdd: (kind: AddKind) => void;
    disabled: boolean;
    disabledReason: string;
    variant: 'header' | 'lane';
}) {
    // Branches scroll with the chain, so the menu is positioned against the viewport.
    const [position, setPosition] = useState<{ left: number; top: number; maxHeight: string }>();
    const ref = useRef<HTMLDivElement>(null);
    const open = position !== undefined;
    const setOpen = (value: boolean) => {
        const rect = ref.current?.getBoundingClientRect();
        setPosition(
            value && rect
                ? {
                      left: Math.min(rect.left, window.innerWidth - MENU_WIDTH),
                      top: rect.bottom + 6,
                      // Down to the bottom of the window, wherever the button stands.
                      maxHeight: `calc(100vh - ${rect.bottom + 16}px)`,
                  }
                : undefined,
        );
    };
    useDismiss(open, ref, () => setPosition(undefined));
    const choose = (kind: AddKind) => {
        onAdd(kind);
        setOpen(false);
    };
    const title = disabled ? disabledReason : variant === 'lane' ? 'Add to branch' : 'Add effect';
    return (
        <div className={`add-menu add-menu-${variant}`} ref={ref}>
            <button
                type="button"
                className={variant === 'header' ? 'ghost add-button' : 'lane-add'}
                disabled={disabled}
                aria-haspopup="menu"
                aria-expanded={open}
                aria-label={title}
                onClick={(event) => {
                    event.stopPropagation();
                    setOpen(!open);
                }}
                title={title}
                data-info={variant === 'lane' ? 'addToBranch' : 'addEffect'}
            >
                <PlusIcon />
            </button>
            {open && (
                <div
                    className="menu add-menu-list"
                    role="menu"
                    style={position}
                    onClick={(event) => event.stopPropagation()}
                >
                    {CATEGORIES.map(({ category, heading }) => (
                        <div key={category} role="group" aria-label={heading}>
                            <div className="menu-heading">{heading}</div>
                            {EFFECT_TYPES.filter(
                                (type) => EFFECT_INFO[type].category === category,
                            ).map((type) => (
                                <MenuItem
                                    key={type}
                                    label={EFFECT_INFO[type].label}
                                    description={EFFECT_INFO[type].description}
                                    color={EFFECT_INFO[type].color}
                                    subject={type}
                                    onClick={() => choose(type)}
                                />
                            ))}
                        </div>
                    ))}
                    {variant === 'header' && (
                        <div role="group">
                            <div className="menu-heading">Routing</div>
                            <MenuItem
                                label={PARALLEL_INFO.label}
                                description={PARALLEL_INFO.description}
                                color={PARALLEL_INFO.color}
                                subject="parallel"
                                onClick={() => choose('parallel')}
                            />
                            <MenuItem
                                label={BAND_SPLIT_INFO.label}
                                description={BAND_SPLIT_INFO.description}
                                color={BAND_SPLIT_INFO.color}
                                subject="bandsplit"
                                onClick={() => choose('bandsplit')}
                            />
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
