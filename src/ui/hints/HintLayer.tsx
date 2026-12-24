import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { InfoIcon, DemoIcon } from '../components/icons';
import { describe, type InfoText } from './info';
import { useHints } from './HintsContext';
import { HINT_ATTRIBUTE, TitleMover } from './titleMover';

/**
 * How long the pointer rests on something before its hint shows. Moving on to something else
 * starts the wait again, so sweeping over neighbouring controls shows no hints.
 */
export const SHOW_DELAY_MS = 600;
/**
 * How long a hint stays once the pointer moves on to something else: long enough to cross what
 * lies between a target and its hint on the way to its buttons.
 */
export const SWITCH_GRACE_MS = 150;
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

/** Whether `target` is the switch that turns hints on and off, which keeps its hint either way. */
function isHintsSwitch(target: Element): boolean {
    return target.closest('[data-info="hints"]') !== null;
}

/** Whether `target` has its menu open, which its hint would cover, search field first. */
function hasOpenMenu(target: Element): boolean {
    return target.matches('[aria-haspopup][aria-expanded="true"]');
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
 * Places the hint below its target, or above it when there is no room below, inside the window.
 * An option of a switch keeps the hint clear of the whole switch, so the hint never covers the
 * options next to it, such as those of a switch laid out in rows.
 */
function place(hint: HTMLElement, target: Element) {
    const anchor = target.getBoundingClientRect();
    const span = (target.closest('[role="radiogroup"]') ?? target).getBoundingClientRect();
    const { width, height } = hint.getBoundingClientRect();
    const view = document.documentElement;
    const below = span.bottom + GAP;
    const fitsBelow = below + height <= view.clientHeight - GAP;
    const top = fitsBelow ? below : Math.max(GAP, span.top - GAP - height);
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
 *
 * While hints are turned off only their switch shows its own, and the browser's own tooltips stay
 * away too.
 */
export function HintLayer() {
    const [subject, setSubject] = useState<HintSubject>();
    const [expanded, setExpanded] = useState(false);
    const hintRef = useRef<HTMLDivElement>(null);
    const expandedRef = useRef(false);
    expandedRef.current = expanded;
    const { enabled } = useHints();
    const enabledRef = useRef(enabled);
    enabledRef.current = enabled;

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

        /** Takes the hint away, leaving any wait for the next one running. */
        const dropBubble = () => {
            shown = false;
            setExpanded(false);
            setSubject(undefined);
        };

        /** Takes the hint away, still knowing the element pointed at. */
        const hideBubble = () => {
            clearTimers();
            dropBubble();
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
                // Read when the wait ends: the press that turns hints off also starts one.
                if (!pointed || !(enabledRef.current || isHintsSwitch(pointed))) {
                    return;
                }
                if (hasOpenMenu(pointed)) {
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
            // The shown hint goes after a moment, unless the pointer reaches it, and the new
            // target waits the whole delay of its own.
            if (shown) {
                window.clearTimeout(hideTimer);
                hideTimer = window.setTimeout(dropBubble, SWITCH_GRACE_MS);
            }
            showPointed(SHOW_DELAY_MS);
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
        if (!subject) {
            return;
        }
        const placeHint = () => {
            if (hintRef.current) {
                place(hintRef.current, subject.target);
            }
        };
        placeHint();
        // An opened hint stays while the window or side panel is resized: keep it inside.
        window.addEventListener('resize', placeHint);
        return () => window.removeEventListener('resize', placeHint);
    }, [subject, expanded]);

    if (!subject || (!subject.text && !subject.info)) {
        return null;
    }
    // Turned off from another rack window while a hint is open here.
    if (!enabled && !isHintsSwitch(subject.target)) {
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
