import { useEffect, useRef, useState } from 'react';
import { EFFECT_OVERVIEW } from '../hints/info';
import {
    EFFECT_INFO,
    EFFECT_TYPES,
    BAND_SPLIT_INFO,
    PARALLEL_INFO,
    type EffectInfo,
    type EffectType,
} from '../../shared/effects';
import { matchesSearch } from '../../shared/search';
import { useDismiss } from '../useDismiss';
import { PlusIcon } from './icons';
import { MenuSearch } from './MenuSearch';

/** What the add menu can create: an effect, or a parallel group in the main chain. */
export type AddKind = EffectType | 'parallel' | 'bandsplit';

const MENU_WIDTH = 290;

interface MenuEntry {
    kind: AddKind;
    info: Omit<EffectInfo, 'category'>;
}

interface MenuSection {
    heading: string;
    entries: MenuEntry[];
}

function effectSection(heading: string, category: EffectInfo['category']): MenuSection {
    return {
        heading,
        entries: EFFECT_TYPES.filter((type) => EFFECT_INFO[type].category === category).map(
            (type) => ({ kind: type, info: EFFECT_INFO[type] }),
        ),
    };
}

/** The groups of the menu, in order. */
const EFFECT_SECTIONS: MenuSection[] = [
    effectSection('Processors', 'processor'),
    effectSection('Effects', 'effect'),
    effectSection('Analyzers', 'analyzer'),
];

/** Groups do not nest, so only the main chain offers them. */
const ROUTING_SECTION: MenuSection = {
    heading: 'Routing',
    entries: [
        { kind: 'parallel', info: PARALLEL_INFO },
        { kind: 'bandsplit', info: BAND_SPLIT_INFO },
    ],
};

/**
 * The entries that match the search by name, description or the short name on their chain slot,
 * without the groups left empty.
 */
function searchSections(sections: MenuSection[], query: string): MenuSection[] {
    return sections
        .map(({ heading, entries }) => ({
            heading,
            entries: entries.filter(({ info }) =>
                matchesSearch(query, info.label, info.short, info.description),
            ),
        }))
        .filter(({ entries }) => entries.length > 0);
}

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
 * effects. The menu opens with a search field on top, which narrows the list as you type.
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
    const [query, setQuery] = useState('');
    const ref = useRef<HTMLDivElement>(null);
    const searchInput = useRef<HTMLInputElement>(null);
    const open = position !== undefined;
    const setOpen = (value: boolean) => {
        setQuery('');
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
    useDismiss(open, ref, () => setOpen(false));

    // Opens ready to search, without scrolling the chain or the page to the field.
    useEffect(() => {
        if (open) {
            searchInput.current?.focus({ preventScroll: true });
        }
    }, [open]);

    const sections = searchSections(
        variant === 'header' ? [...EFFECT_SECTIONS, ROUTING_SECTION] : EFFECT_SECTIONS,
        query,
    );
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
                    // In a branch the menu sits inside the chain, whose arrow, Home and End keys
                    // would move the selection while typing. Escape still closes the menu.
                    onKeyDown={(event) => {
                        if (event.key !== 'Escape') {
                            event.stopPropagation();
                        }
                    }}
                    // Selecting text in the search must not drag the group around the menu.
                    draggable
                    onDragStart={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                    }}
                >
                    <MenuSearch
                        ref={searchInput}
                        label="Search effects"
                        query={query}
                        onQuery={setQuery}
                        onPickFirst={() => {
                            const first = sections[0]?.entries[0];
                            if (first) {
                                choose(first.kind);
                            }
                        }}
                    />
                    {sections.map(({ heading, entries }) => (
                        <div key={heading} role="group" aria-label={heading}>
                            <div className="menu-heading">{heading}</div>
                            {entries.map(({ kind, info }) => (
                                <MenuItem
                                    key={kind}
                                    label={info.label}
                                    description={info.description}
                                    color={info.color}
                                    subject={kind}
                                    onClick={() => choose(kind)}
                                />
                            ))}
                        </div>
                    ))}
                    {sections.length === 0 && (
                        <div className="menu-empty">No effects match “{query.trim()}”.</div>
                    )}
                </div>
            )}
        </div>
    );
}
