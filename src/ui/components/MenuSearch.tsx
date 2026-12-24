import type { KeyboardEvent, Ref } from 'react';

/**
 * The search field on top of a menu, which narrows its list as you type. Enter picks the first
 * match, the down arrow moves into the list, and Escape clears the search before the next one
 * closes the menu.
 */
export function MenuSearch({
    ref,
    label,
    query,
    onQuery,
    onPickFirst,
}: {
    ref: Ref<HTMLInputElement>;
    label: string;
    query: string;
    onQuery: (query: string) => void;
    onPickFirst: () => void;
}) {
    const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key === 'Enter') {
            event.preventDefault();
            onPickFirst();
        } else if (event.key === 'ArrowDown') {
            event.preventDefault();
            event.currentTarget
                .closest('[role="menu"]')
                ?.querySelector<HTMLButtonElement>('[role="menuitem"]')
                ?.focus();
        } else if (event.key === 'Escape' && query) {
            // The first Escape clears the search; the next one closes the menu.
            event.stopPropagation();
            onQuery('');
        }
    };
    return (
        <div className="menu-search">
            <input
                ref={ref}
                type="search"
                placeholder={label}
                aria-label={label}
                title={`${label}\nEnter picks the first match`}
                value={query}
                onChange={(event) => onQuery(event.target.value)}
                onKeyDown={onKeyDown}
            />
        </div>
    );
}
