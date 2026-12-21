import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { describe, type InfoText } from './info';

/** How long the pointer rests on something before its hint shows. */
export const SHOW_DELAY_MS = 1000;
/**
 * How long the pointer rests on something else while a hint shows before the hint moves there:
 * long enough to cross what lies between a target and its hint on the way to its buttons.
 */
const SWITCH_DELAY_MS = 150;
/**
 * Whether an effect's stories offer the audio demo button. Off until the demo popup exists; which
 * controls get a demo is still worked out (`InfoText.demo`).
 */
const DEMO_BUTTON = false;
/** How long a hint lingers after the pointer leaves, so the pointer can reach its buttons. */
const HIDE_DELAY_MS = 250;
/** Gap between a hint and what it describes, and the least room it keeps from the window edges. */
const GAP = 6;

/** What a hint describes: the element, its short text and, if it has one, its longer story. */
interface HintSubject {
    target: Element;
    text: string;
    info?: InfoText;
}

/** Where an element's hint text is kept once its `title` is taken: see {@link TitleMover}. */
const HINT_ATTRIBUTE = 'data-hint';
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
 * The element under the pointer that has a hint: one with a title, or one that only tells more
 * through `data-info`, such as a row of options whose buttons carry no title of their own.
 */
function hintTarget(node: EventTarget | null): Element | undefined {
    return node instanceof Element
        ? (node.closest(`[${HINT_ATTRIBUTE}], [data-info]`) ?? undefined)
        : undefined;
}

/** The longer story of an element: its own `data-info` or a surrounding control's, in its context. */
function infoOf(target: Element): InfoText | undefined {
    const key = target.closest('[data-info]')?.getAttribute('data-info');
    if (!key) {
        return undefined;
    }
    const subject = target.closest('[data-effect]')?.getAttribute('data-effect') ?? undefined;
    return describe(key, subject);
}

/** Text for an element with a story but no title: its accessible name, or its words if a button. */
function fallbackText(target: Element): string {
    const label = target.getAttribute('aria-label');
    if (label) {
        return label;
    }
    return target instanceof HTMLButtonElement ? (target.textContent?.trim() ?? '') : '';
}

/**
 * Keeps the browser's own tooltip out of the page: every `title`, as soon as React sets it, moves
 * to `data-hint`, which the hint shows, and an empty title stays in its place. An empty title shows
 * no tooltip and keeps the browser from showing the title of an element around it instead. Taking
 * titles off only on hover is too late: the browser reads the title as the pointer arrives. An
 * element its title named, such as an icon button, is named by its hint instead.
 */
class TitleMover {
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

/** Places the hint below its target, or above it when there is no room below, inside the window. */
function place(hint: HTMLElement, target: Element) {
    const anchor = target.getBoundingClientRect();
    const { width, height } = hint.getBoundingClientRect();
    const view = document.documentElement;
    const below = anchor.bottom + GAP;
    const fitsBelow = below + height <= view.clientHeight - GAP;
    const top = fitsBelow ? below : Math.max(GAP, anchor.top - GAP - height);
    const centered = anchor.left + anchor.width / 2 - width / 2;
    const left = Math.min(Math.max(GAP, centered), view.clientWidth - width - GAP);
    hint.style.top = `${Math.round(top)}px`;
    hint.style.left = `${Math.round(left)}px`;
}

/**
 * Shows every `title` in the page as a styled hint, never as the browser's own tooltip. Where the element, or the control it belongs
 * to, names a story with `data-info`, an info button opens a few sentences on what it does and
 * what it is good for. An opened hint stays until a press elsewhere or Escape, so it can be read at
 * leisure.
 */
export function HintLayer() {
    const [subject, setSubject] = useState<HintSubject>();
    const [expanded, setExpanded] = useState(false);
    const hintRef = useRef<HTMLDivElement>(null);
    const expandedRef = useRef(false);
    expandedRef.current = expanded;

    useEffect(() => {
        let showTimer: number | undefined;
        let hideTimer: number | undefined;
        let shown = false;

        /** The element under the pointer whose hint shows or is about to. */
        let pointed: Element | undefined;
        const textOf = (element: Element) =>
            element.getAttribute(HINT_ATTRIBUTE) ?? fallbackText(element);

        // Only the hint of the element whose title changed takes the new text.
        const mover = new TitleMover(document.documentElement, (element) =>
            setSubject((current) =>
                current?.target === element ? { ...current, text: textOf(element) } : current,
            ),
        );
        mover.start();

        const clearTimers = () => {
            window.clearTimeout(showTimer);
            window.clearTimeout(hideTimer);
        };

        /** Takes the hint away, still knowing the element pointed at. */
        const hideBubble = () => {
            clearTimers();
            shown = false;
            setExpanded(false);
            setSubject(undefined);
        };

        const hide = () => {
            hideBubble();
            pointed = undefined;
        };

        const holds = (node: EventTarget | null) =>
            pointed !== undefined && node instanceof Node && pointed.contains(node);

        /** Shows the hint of the element pointed at, after `delay`. */
        const showPointed = (delay: number) => {
            window.clearTimeout(showTimer);
            showTimer = window.setTimeout(() => {
                if (!pointed) {
                    return;
                }
                window.clearTimeout(hideTimer);
                shown = true;
                setSubject({ target: pointed, text: textOf(pointed), info: infoOf(pointed) });
            }, delay);
        };

        const inHint = (node: EventTarget | null) =>
            node instanceof Node && hintRef.current?.contains(node) === true;

        const onPointerOver = (event: PointerEvent) => {
            if (inHint(event.target)) {
                clearTimers();
                return;
            }
            if (holds(event.target)) {
                window.clearTimeout(hideTimer);
                return;
            }
            // An opened hint stays put.
            if (expandedRef.current) {
                return;
            }
            const target = hintTarget(event.target);
            if (!target) {
                if (shown) {
                    window.clearTimeout(hideTimer);
                    hideTimer = window.setTimeout(hide, HIDE_DELAY_MS);
                } else {
                    window.clearTimeout(showTimer);
                    pointed = undefined;
                }
                return;
            }
            pointed = target;
            showPointed(shown ? SWITCH_DELAY_MS : SHOW_DELAY_MS);
        };

        const onPointerOut = (event: PointerEvent) => {
            // Leaving the window altogether.
            if (event.relatedTarget === null && !expandedRef.current) {
                hide();
            }
        };

        // A press hides the hint while the element is used, such as a knob being dragged, and the
        // hint, with any new text, comes back after it.
        const onPointerDown = (event: PointerEvent) => {
            if (!inHint(event.target)) {
                hideBubble();
            }
        };

        const onPointerUp = (event: PointerEvent) => {
            if (!inHint(event.target) && holds(event.target) && !shown) {
                showPointed(SHOW_DELAY_MS);
            }
        };

        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                hideBubble();
            }
        };

        const onScroll = (event: Event) => {
            if (!inHint(event.target)) {
                hideBubble();
            }
        };

        document.addEventListener('pointerover', onPointerOver, true);
        document.addEventListener('pointerout', onPointerOut, true);
        document.addEventListener('pointerdown', onPointerDown, true);
        document.addEventListener('pointerup', onPointerUp, true);
        document.addEventListener('keydown', onKeyDown, true);
        document.addEventListener('scroll', onScroll, true);
        window.addEventListener('blur', hide);
        return () => {
            clearTimers();
            mover.stop();
            document.removeEventListener('pointerover', onPointerOver, true);
            document.removeEventListener('pointerout', onPointerOut, true);
            document.removeEventListener('pointerdown', onPointerDown, true);
            document.removeEventListener('pointerup', onPointerUp, true);
            document.removeEventListener('keydown', onKeyDown, true);
            document.removeEventListener('scroll', onScroll, true);
            window.removeEventListener('blur', hide);
        };
    }, []);

    useLayoutEffect(() => {
        if (subject && hintRef.current) {
            place(hintRef.current, subject.target);
        }
    }, [subject, expanded]);

    if (!subject || (!subject.text && !subject.info)) {
        return null;
    }
    const [heading, ...rest] = (subject.text || 'More about this').split('\n');
    // A hint never stops at a bare name: without lines of its own, it opens its story.
    const body = rest.join('\n') || subject.info?.text.split(/(?<=[.!?])\s+/u)[0];
    const info = subject.info;
    return (
        <div
            ref={hintRef}
            className={`hint ${expanded ? 'expanded' : ''}`}
            role="tooltip"
            // A press in the hint is no press outside the menu it may describe an entry of.
            onMouseDown={(event) => event.stopPropagation()}
        >
            <div className="hint-row">
                {info && (
                    <button
                        type="button"
                        className={`hint-button ${expanded ? 'on' : ''}`}
                        aria-expanded={expanded}
                        aria-label={expanded ? 'Show less' : 'Tell me more'}
                        onClick={() => setExpanded(!expanded)}
                    >
                        <InfoIcon />
                    </button>
                )}
                <div className="hint-text">
                    {body ? <strong>{heading}</strong> : heading}
                    {body && <span className="hint-body">{body}</span>}
                </div>
            </div>
            {info && expanded && (
                <div className="hint-more">
                    <p>{info.text}</p>
                    {DEMO_BUTTON && info.demo && (
                        <button
                            type="button"
                            className="hint-demo"
                            disabled
                            aria-label="Hear a demo (coming soon)"
                        >
                            <DemoIcon />
                            <span>Demo</span>
                            <span className="hint-soon">soon</span>
                        </button>
                    )}
                </div>
            )}
        </div>
    );
}

/** A lowercase i in a ring: there is more to read. */
function InfoIcon() {
    return (
        <svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true">
            <circle cx="8" cy="8" r="6.2" fill="none" stroke="currentColor" strokeWidth="1.4" />
            <path d="M8 7.2v4.3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            <circle cx="8" cy="4.9" r="1" fill="currentColor" />
        </svg>
    );
}

/** A speaker sounding: hear what it does. */
function DemoIcon() {
    return (
        <svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true">
            <path d="M2 6h2.5L8 3v10L4.5 10H2z" fill="currentColor" />
            <path
                d="M10.5 5.5a3.5 3.5 0 0 1 0 5M12.3 3.7a6 6 0 0 1 0 8.6"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="round"
            />
        </svg>
    );
}
