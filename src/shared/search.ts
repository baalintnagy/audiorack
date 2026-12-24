/** Searching a menu by what is typed. */

/** Text compared without regard to case, accents or punctuation, so "lofi" finds "Lo-Fi". */
function searchable(text: string): string {
    return text
        .normalize('NFD')
        .replace(/[^\p{L}\p{N}\s]/gu, '')
        .toLowerCase();
}

/**
 * Whether a menu entry matches what was typed to search for it: every word typed appears somewhere
 * in its texts, such as its name and description, in any order and without regard to case,
 * accents or punctuation. An empty search matches every entry.
 */
export function matchesSearch(query: string, ...texts: string[]): boolean {
    const haystack = searchable(texts.join(' '));
    return searchable(query)
        .split(/\s+/)
        .filter(Boolean)
        .every((word) => haystack.includes(word));
}
