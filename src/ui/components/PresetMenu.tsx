import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { countEffects, displayOrder } from '../../shared/chain';
import type { RackState } from '../../shared/effects';
import { normalizeRack } from '../../shared/normalize';
import {
    FACTORY_PRESETS,
    MAX_PRESET_NAME,
    moveListItem,
    nextPresetName,
    presetMatches,
    upsertPreset,
} from '../../shared/presets';
import {
    loadUserPresets,
    presetPanelOrder,
    presetPins,
    saveUserPresets,
    type UserPreset,
} from '../../shared/storage';
import { useDismiss } from '../useDismiss';
import { useReorder } from '../useReorder';
import { FileArrowIcon, GripIcon, SaveIcon } from './Controls';

/** A rack as exported to a file, with the side panel pins and custom order when there are any. */
type RackFile = RackState & { pins?: string[]; order?: string[] };

/** How the side panel shows a rack: the items pinned open and its custom panel order. */
export interface PanelLayout {
    pins: string[];
    order: string[];
}

/** Drag data type of a preset being reordered in the menu. */
const PRESET_DRAG_TYPE = 'application/x-audiorack-preset';

/** Height limits of the open menu, and the room it leaves below it in the window. */
const MENU_MAX_HEIGHT = 430;
const MENU_MIN_HEIGHT = 160;
const MENU_MARGIN = 8;

/**
 * Factory presets, user presets and files. Factory presets pin all their items in the side panel
 * in chain order; user presets and files keep the items that were pinned and the custom panel
 * order. Loading one replaces both, and a preset without them clears them. The menu opens with a
 * search field on top, which narrows both lists as you type.
 */
export function PresetMenu({
    rack,
    layout,
    onLoad,
}: {
    rack: RackState;
    layout: PanelLayout;
    onLoad: (rack: RackState, layout: PanelLayout, name: string) => void;
}) {
    const [open, setOpen] = useState(false);
    const [current, setCurrent] = useState<string>('Custom');
    const [userPresets, setUserPresets] = useState<UserPreset[]>([]);
    const [error, setError] = useState<string>();
    const [naming, setNaming] = useState<string | undefined>(undefined);
    const [query, setQuery] = useState('');
    const ref = useRef<HTMLDivElement>(null);
    const menu = useRef<HTMLDivElement>(null);
    // The preset moved with the keyboard, to give it focus again in its new place.
    const refocus = useRef<string | undefined>(undefined);
    const fileInput = useRef<HTMLInputElement>(null);
    const nameInput = useRef<HTMLInputElement>(null);
    const searchInput = useRef<HTMLInputElement>(null);
    const nameShown = naming !== undefined;

    // Keep the menu within the window: in a short popup or side panel it scrolls instead of
    // running past the bottom edge, where the name field would be out of reach.
    useLayoutEffect(() => {
        const element = menu.current;
        if (!open || !element) {
            return;
        }
        const fit = () => {
            const room = window.innerHeight - element.getBoundingClientRect().top - MENU_MARGIN;
            element.style.maxHeight = `${Math.max(MENU_MIN_HEIGHT, Math.min(MENU_MAX_HEIGHT, room))}px`;
        };
        fit();
        window.addEventListener('resize', fit);
        return () => window.removeEventListener('resize', fit);
    }, [open]);

    // Select the suggested name so typing replaces it. The field stays at the bottom of the menu;
    // focusing it must not scroll the page, which would slide the header out of view.
    // Otherwise the menu opens ready to search.
    useEffect(() => {
        if (nameShown && open) {
            nameInput.current?.focus({ preventScroll: true });
            nameInput.current?.select();
            nameInput.current?.scrollIntoView({ block: 'nearest' });
        } else if (open) {
            searchInput.current?.focus({ preventScroll: true });
        }
    }, [nameShown, open]);

    useEffect(() => {
        void loadUserPresets().then(setUserPresets);
    }, []);

    useEffect(() => {
        const name = refocus.current;
        refocus.current = undefined;
        if (name !== undefined) {
            menu.current
                ?.querySelector<HTMLButtonElement>(`[data-preset="${CSS.escape(name)}"]`)
                ?.focus();
        }
    }, [userPresets]);

    const persist = (presets: UserPreset[]) => {
        setUserPresets(presets);
        void saveUserPresets(presets);
    };

    // Pins of items that are no longer in the rack are left out, and so is an order that
    // places the panels in chain order.
    const currentPins = presetPins(rack, layout.pins);
    const currentOrder = presetPanelOrder(rack, layout.order);
    const saved = {
        ...(currentPins.length > 0 ? { pins: currentPins } : {}),
        ...(currentOrder.length > 0 ? { order: currentOrder } : {}),
    };

    /**
     * Closes the menu and drops an unfinished preset name and the search, so the menu starts
     * afresh next time.
     */
    const close = () => {
        setOpen(false);
        setNaming(undefined);
        setQuery('');
    };

    const load = (next: RackState, nextLayout: PanelLayout, name: string) => {
        onLoad(next, nextLayout, name);
        setCurrent(name);
        close();
    };

    /** Factory presets open with every item pinned, in chain order. */
    const loadFactory = (preset: (typeof FACTORY_PRESETS)[number]) => {
        const next = preset.create();
        load(next, { pins: displayOrder(next.chain), order: [] }, preset.name);
    };

    const loadUser = (preset: UserPreset) =>
        load(preset.rack, { pins: preset.pins ?? [], order: preset.order ?? [] }, preset.name);

    const saveAs = (raw: string) => {
        const name = raw.trim().slice(0, MAX_PRESET_NAME);
        setNaming(undefined);
        if (!name) {
            return;
        }
        const preset: UserPreset = { name, rack, ...saved };
        persist(upsertPreset(userPresets, preset));
        setCurrent(name);
        close();
    };

    useDismiss(open, ref, close);

    // Your presets can be put in any order; the new order is saved straight away.
    const reorder = useReorder(
        userPresets.length,
        (from, to) => {
            const next = moveListItem(userPresets, from, to);
            if (next !== userPresets) {
                persist(next);
            }
        },
        PRESET_DRAG_TYPE,
    );

    // The presets that match the search; yours keep their place in the full list, for reordering,
    // which is off while searching.
    const searching = query.trim() !== '';
    const factory = FACTORY_PRESETS.filter((preset) =>
        presetMatches(query, preset.name, preset.description),
    );
    const yours = userPresets
        .map((preset, index) => ({ preset, index }))
        .filter(({ preset }) => presetMatches(query, preset.name));

    /** Enter loads the first match; the down arrow moves into the list. */
    const onSearchKey = (event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key === 'Enter') {
            event.preventDefault();
            const [first] = factory;
            if (first) {
                loadFactory(first);
            } else if (yours[0]) {
                loadUser(yours[0].preset);
            }
        } else if (event.key === 'ArrowDown') {
            event.preventDefault();
            menu.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
        } else if (event.key === 'Escape' && query) {
            // The first Escape clears the search; the next one closes the menu.
            event.stopPropagation();
            setQuery('');
        }
    };

    const startSaving = () => {
        setNaming(
            nextPresetName(current === 'Custom' ? undefined : current, [
                ...FACTORY_PRESETS.map((preset) => preset.name),
                ...userPresets.map((preset) => preset.name),
            ]),
        );
        setOpen(true);
    };

    const exportRack = () => {
        const file: RackFile = { ...rack, ...saved };
        const blob = new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${current.replace(/[^\w-]+/g, '_') || 'audiorack'}.audiorack.json`;
        link.click();
        URL.revokeObjectURL(url);
        close();
    };

    const importRack = async (file: File) => {
        try {
            const parsed: unknown = JSON.parse(await file.text());
            const next = normalizeRack(parsed);
            const extra =
                typeof parsed === 'object' && parsed !== null
                    ? (parsed as { pins?: unknown; order?: unknown })
                    : {};
            load(
                next,
                { pins: presetPins(next, extra.pins), order: presetPanelOrder(next, extra.order) },
                file.name.replace(/\.audiorack\.json$|\.json$/i, ''),
            );
            setError(undefined);
        } catch (_) {
            setError('That file is not a valid AudioRack preset.');
        }
    };

    return (
        <div className="preset-menu" ref={ref}>
            <button
                type="button"
                className="preset-button"
                aria-haspopup="menu"
                aria-expanded={open}
                onClick={() => (open ? close() : setOpen(true))}
            >
                <span className="preset-caption">Preset</span>
                <span className="preset-name">{current}</span>
                <span className="caret">▾</span>
            </button>
            <div className="preset-actions">
                <button
                    type="button"
                    className="ghost icon"
                    onClick={startSaving}
                    title="Save as a preset"
                    aria-label="Save as a preset"
                >
                    <SaveIcon />
                </button>
                <button
                    type="button"
                    className="ghost icon"
                    onClick={exportRack}
                    title="Export the rack to a file"
                    aria-label="Export the rack to a file"
                >
                    <FileArrowIcon />
                </button>
                <button
                    type="button"
                    className="ghost icon"
                    onClick={() => fileInput.current?.click()}
                    title="Import a rack from a file"
                    aria-label="Import a rack from a file"
                >
                    <FileArrowIcon up />
                </button>
            </div>
            {error && <span className="preset-error">{error}</span>}
            {open && (
                <div className="menu preset-list" role="menu" ref={menu}>
                    <div className="menu-search">
                        <input
                            ref={searchInput}
                            type="search"
                            placeholder="Search presets"
                            aria-label="Search presets"
                            value={query}
                            onChange={(event) => setQuery(event.target.value)}
                            onKeyDown={onSearchKey}
                        />
                    </div>
                    {factory.length > 0 && <div className="menu-heading">Factory</div>}
                    {factory.map((preset) => (
                        <button
                            type="button"
                            role="menuitem"
                            key={preset.name}
                            className="menu-item"
                            onClick={() => loadFactory(preset)}
                        >
                            <span className="menu-item-text">
                                <strong>{preset.name}</strong>
                                <small>{preset.description}</small>
                            </span>
                        </button>
                    ))}
                    {yours.length > 0 && <div className="menu-heading">Yours</div>}
                    {yours.map(({ preset, index }) => (
                        <div
                            className={
                                searching
                                    ? 'menu-item-row'
                                    : `menu-item-row reorderable ${reorder.marker(index)}`
                            }
                            key={preset.name}
                            {...(searching
                                ? {}
                                : {
                                      title: 'Drag to reorder · Alt+↑/↓ to move',
                                      ...reorder.rowProps(index, preset.name),
                                  })}
                        >
                            {!searching && (
                                <span className="drag-grip">
                                    <GripIcon />
                                </span>
                            )}
                            <button
                                type="button"
                                role="menuitem"
                                className="menu-item"
                                data-preset={preset.name}
                                onClick={() => loadUser(preset)}
                                onKeyDown={(event) => {
                                    if (!searching && reorder.keyMove(event, index)) {
                                        refocus.current = preset.name;
                                    }
                                }}
                            >
                                <span className="menu-item-text">
                                    <strong>{preset.name}</strong>
                                    <small>{countEffects(preset.rack.chain)} effects</small>
                                </span>
                            </button>
                            <button
                                type="button"
                                className="ghost danger small"
                                aria-label={`Delete preset ${preset.name}`}
                                onClick={() =>
                                    persist(userPresets.filter((item) => item.name !== preset.name))
                                }
                            >
                                ×
                            </button>
                        </div>
                    ))}
                    {factory.length === 0 && yours.length === 0 && (
                        <div className="menu-empty">No presets match “{query.trim()}”.</div>
                    )}
                    {naming !== undefined && (
                        <form
                            className="menu-save"
                            onSubmit={(event) => {
                                event.preventDefault();
                                saveAs(naming);
                            }}
                        >
                            <input
                                ref={nameInput}
                                aria-label="Preset name"
                                value={naming}
                                maxLength={MAX_PRESET_NAME}
                                onChange={(event) => setNaming(event.target.value)}
                                onKeyDown={(event) =>
                                    event.key === 'Escape' && setNaming(undefined)
                                }
                            />
                            <button
                                type="submit"
                                className="ghost icon"
                                title="Save the preset"
                                aria-label="Save the preset"
                            >
                                <SaveIcon />
                            </button>
                        </form>
                    )}
                </div>
            )}
            <input
                ref={fileInput}
                type="file"
                accept="application/json,.json"
                hidden
                onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) {
                        void importRack(file);
                    }
                    event.target.value = '';
                }}
            />
        </div>
    );
}
