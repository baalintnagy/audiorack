/** Moving titles out of the browser's reach, into hints the hint layer shows. */

/** Where an element's hint text is kept once its `title` is taken: see {@link TitleMover}. */
export const HINT_ATTRIBUTE = 'data-hint';
/** Marks an `aria-label` the title mover set, to name an element its title used to name. */
const HINT_LABEL_ATTRIBUTE = 'data-hint-label';

/**
 * Names `element` by the first line of its hint, as its title did, unless something else names it:
 * a label of its own or its text. `hint` undefined takes the name it gave away again.
 */
function nameByHint(element: Element, hint: string | undefined) {
    const ours = element.hasAttribute(HINT_LABEL_ATTRIBUTE);
    if (hint === undefined) {
        if (ours) {
            element.removeAttribute('aria-label');
            element.removeAttribute(HINT_LABEL_ATTRIBUTE);
        }
        return;
    }
    const named =
        (element.hasAttribute('aria-label') && !ours) ||
        element.hasAttribute('aria-labelledby') ||
        (element.textContent?.trim() ?? '') !== '';
    if (named) {
        return;
    }
    element.setAttribute('aria-label', hint.split('\n')[0]);
    element.setAttribute(HINT_LABEL_ATTRIBUTE, '');
}

/**
 * Keeps the browser's own tooltip out of the page: every `title`, as soon as React sets it, moves
 * to `data-hint`, which the hint shows, and an empty title stays in its place. An empty title shows
 * no tooltip and keeps the browser from showing the title of an element around it instead. Taking
 * titles off only on hover is too late: the browser reads the title as the pointer arrives. An
 * element its title named, such as an icon button, is named by its hint instead.
 */
export class TitleMover {
    private readonly observer: MutationObserver;

    /** `onChange` hears of every element whose hint text changed or went away. */
    constructor(
        private readonly root: Element,
        onChange: (element: Element) => void,
    ) {
        this.observer = new MutationObserver((records) => {
            for (const record of records) {
                if (record.type === 'attributes' && record.target instanceof Element) {
                    if (this.move(record.target)) {
                        onChange(record.target);
                    }
                } else {
                    record.addedNodes.forEach((node) => this.moveAll(node));
                }
            }
        });
    }

    start() {
        this.moveAll(this.root);
        this.observer.observe(this.root, {
            subtree: true,
            childList: true,
            attributes: true,
            attributeFilter: ['title'],
        });
    }

    stop() {
        this.observer.disconnect();
    }

    private moveAll(node: Node) {
        if (!(node instanceof Element)) {
            return;
        }
        this.move(node);
        node.querySelectorAll('[title]').forEach((element) => this.move(element));
    }

    /** Moves the title of `element` to its hint text; tells whether that text changed. */
    private move(element: Element): boolean {
        const title = element.getAttribute('title');
        // React took the title away: so goes the hint text.
        if (title === null) {
            const had = element.hasAttribute(HINT_ATTRIBUTE);
            element.removeAttribute(HINT_ATTRIBUTE);
            nameByHint(element, undefined);
            return had;
        }
        // The empty title left in its place, or one that asks for no hint.
        if (title === '') {
            return false;
        }
        element.setAttribute(HINT_ATTRIBUTE, title);
        element.setAttribute('title', '');
        nameByHint(element, title);
        return true;
    }
}
