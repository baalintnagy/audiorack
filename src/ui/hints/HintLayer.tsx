import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { describe, type InfoText } from './info';

/** How long the pointer rests on something before its hint shows. */
export const SHOW_DELAY_MS = 700;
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

/**
 * The element under the pointer that has a hint: one with a `title`, or one that only tells more
 * through `data-info`, such as a row of options whose buttons carry no title of their own.
 */
function hintTarget(node: EventTarget | null): Element | undefined {
    return node instanceof Element
        ? (node.closest('[title], [data-info]') ?? undefined)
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
 * Keeps the browser's own tooltip away from the element whose hint is shown: its `title` is taken
 * off while the pointer is on it, also when React sets a new one meanwhile, and put back after.
 */
class TitleKeeper {
    private element: Element | undefined;
    private title: string | undefined;
    private readonly observer: MutationObserver;

    constructor(onChange: (element: Element, text: string) => void) {
        this.observer = new MutationObserver(() => {
            const title = this.element?.getAttribute('title');
            if (this.element && title !== null && title !== undefined) {
                this.title = title;
                this.element.removeAttribute('title');
                onChange(this.element, title);
            }
        });
    }

    /** Takes the title off `element`, putting back the one of the element before; gives the text. */
    take(element: Element): string | undefined {
        this.release();
        this.element = element;
        this.title = element.getAttribute('title') ?? undefined;
        element.removeAttribute('title');
        this.observer.observe(element, { attributes: true, attributeFilter: ['title'] });
        return this.title;
    }

    /** The element whose title is taken, and that title: what its hint shows. */
    get held(): { element: Element; title: string | undefined } | undefined {
        return this.element && { element: this.element, title: this.title };
    }

    holds(node: EventTarget | null): boolean {
        return this.element !== undefined && node instanceof Node && this.element.contains(node);
    }

    release() {
        this.observer.disconnect();
        if (this.element && this.title !== undefined && !this.element.hasAttribute('title')) {
            this.element.setAttribute('title', this.title);
        }
        this.element = undefined;
        this.title = undefined;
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
 * Shows every `title` in the page as a styled hint. Where the element, or the control it belongs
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

        // Only the hint of the element whose title changed takes the new text: while an opened
        // hint stays, the title held may be another element's.
        const keeper = new TitleKeeper((element, text) =>
            setSubject((current) => (current?.target === element ? { ...current, text } : current)),
        );

        const clearTimers = () => {
            window.clearTimeout(showTimer);
            window.clearTimeout(hideTimer);
        };

        /** Takes the hint away but keeps the browser's tooltip off the element still pointed at. */
        const hideBubble = () => {
            clearTimers();
            shown = false;
            setExpanded(false);
            setSubject(undefined);
        };

        const hide = () => {
            hideBubble();
            keeper.release();
        };

        /** Shows the hint of the element whose title is held, after `delay`. */
        const showHeld = (delay: number) => {
            window.clearTimeout(showTimer);
            showTimer = window.setTimeout(() => {
                const held = keeper.held;
                if (!held) {
                    return;
                }
                window.clearTimeout(hideTimer);
                shown = true;
                setSubject({
                    target: held.element,
                    text: held.title ?? fallbackText(held.element),
                    info: infoOf(held.element),
                });
            }, delay);
        };

        const inHint = (node: EventTarget | null) =>
            node instanceof Node && hintRef.current?.contains(node) === true;

        const onPointerOver = (event: PointerEvent) => {
            if (inHint(event.target)) {
                clearTimers();
                return;
            }
            if (keeper.holds(event.target)) {
                window.clearTimeout(hideTimer);
                return;
            }
            const target = hintTarget(event.target);
            // An opened hint stays put, but the controls passed meanwhile still get no tooltip
            // of the browser's own.
            if (expandedRef.current) {
                if (target) {
                    keeper.take(target);
                }
                return;
            }
            if (!target) {
                if (shown) {
                    window.clearTimeout(hideTimer);
                    hideTimer = window.setTimeout(hide, HIDE_DELAY_MS);
                } else {
                    window.clearTimeout(showTimer);
                    keeper.release();
                }
                return;
            }
            keeper.take(target);
            showHeld(shown ? SWITCH_DELAY_MS : SHOW_DELAY_MS);
        };

        const onPointerOut = (event: PointerEvent) => {
            // Leaving the window altogether.
            if (event.relatedTarget === null && !expandedRef.current) {
                hide();
            }
        };

        // A press hides the hint while the element is used, such as a knob being dragged; the
        // browser's tooltip stays away, and the hint, with any new text, comes back after it.
        const onPointerDown = (event: PointerEvent) => {
            if (!inHint(event.target)) {
                hideBubble();
            }
        };

        const onPointerUp = (event: PointerEvent) => {
            if (!inHint(event.target) && keeper.holds(event.target) && !shown) {
                showHeld(SHOW_DELAY_MS);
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
            keeper.release();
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
