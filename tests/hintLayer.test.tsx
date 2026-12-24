// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HintLayer, SHOW_DELAY_MS, SWITCH_GRACE_MS } from '../src/ui/hints/HintLayer';
import { HintsProvider } from '../src/ui/hints/HintsContext';
import { HintsButton } from '../src/ui/components/header/HintsButton';
import { UI_INFO } from '../src/ui/hints/uiInfo';

// React's act() wants to know it runs in a test environment.
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

let container: HTMLDivElement;
let root: Root;

function render(markup: string) {
    container.innerHTML = markup;
    const layer = document.createElement('div');
    document.body.append(layer);
    root = createRoot(layer);
    act(() => root.render(<HintLayer />));
}

function hover(element: Element) {
    act(() => {
        element.dispatchEvent(new PointerEvent('pointerover', { bubbles: true }));
    });
}

function wait(ms: number) {
    act(() => {
        vi.advanceTimersByTime(ms);
    });
}

/** Whether the browser has no title of `element` it could show as its own tooltip. */
function noTooltip(element: Element) {
    return element.getAttribute('title') === '';
}

/** Lets the title mover see what changed in the page. */
async function settle() {
    await act(async () => {
        await Promise.resolve();
    });
}

function hint() {
    return document.querySelector('.hint');
}

beforeEach(() => {
    vi.useFakeTimers();
    container = document.createElement('div');
    document.body.append(container);
});

afterEach(() => {
    act(() => root.unmount());
    document.body.innerHTML = '';
    vi.useRealTimers();
});

describe('HintLayer', () => {
    it('shows a title as a styled hint after a pause, without the browser tooltip', () => {
        render(
            '<button id="b" title="Bypass\nTurns off this effect and keeps its settings.">x</button>',
        );
        const button = document.getElementById('b')!;
        expect(noTooltip(button)).toBe(true);
        hover(button);
        expect(hint()).toBeNull();
        wait(SHOW_DELAY_MS);
        expect(hint()?.textContent).toContain('Bypass');
        expect(hint()?.querySelector('.hint-body')?.textContent).toBe(
            'Turns off this effect and keeps its settings.',
        );
        expect(hint()?.querySelector('.hint-button')).toBeNull();
    });

    it('gives a bare name the first sentence of its story', () => {
        render('<button id="b" title="Bypass" data-info="bypassAll">x</button>');
        hover(document.getElementById('b')!);
        wait(SHOW_DELAY_MS);
        expect(hint()?.querySelector('.hint-text strong')?.textContent).toBe('Bypass');
        expect(hint()?.querySelector('.hint-body')?.textContent).toBe(
            UI_INFO.bypassAll.split(/(?<=[.!?])\s+/u)[0],
        );
    });

    it('hides on a press, keeps the browser tooltip away, and comes back after it', async () => {
        render('<button id="b" title="Turn Pin On">x</button>');
        const button = document.getElementById('b')!;
        hover(button);
        wait(SHOW_DELAY_MS);
        act(() => {
            button.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
        });
        expect(hint()).toBeNull();
        button.setAttribute('title', 'Turn Pin Off');
        await settle();
        expect(noTooltip(button)).toBe(true);
        act(() => {
            button.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
        });
        wait(SHOW_DELAY_MS);
        expect(hint()?.textContent).toContain('Turn Pin Off');
    });

    it('leaves no title the browser could show, before the pointer even arrives', async () => {
        render(
            '<div id="outer" title="Mode"><div id="plain"><button id="b" title="Vinyl">x</button></div></div>',
        );
        const outer = document.getElementById('outer')!;
        const button = document.getElementById('b')!;
        expect(noTooltip(outer)).toBe(true);
        expect(noTooltip(button)).toBe(true);
        expect(document.getElementById('plain')!.hasAttribute('title')).toBe(false);
        hover(button);
        wait(SHOW_DELAY_MS);
        expect(hint()?.textContent).toContain('Vinyl');

        const added = document.createElement('span');
        added.innerHTML = '<i title="Added later"></i>';
        outer.append(added);
        await settle();
        expect(noTooltip(added.firstElementChild!)).toBe(true);
    });

    it('waits the whole delay again for each control the pointer moves on to', () => {
        render('<button id="a" title="Bypass">a</button><button id="b" title="Solo">b</button>');
        hover(document.getElementById('a')!);
        wait(SHOW_DELAY_MS);
        expect(hint()?.textContent).toContain('Bypass');
        hover(document.getElementById('b')!);
        wait(SWITCH_GRACE_MS);
        expect(hint()).toBeNull();
        wait(SHOW_DELAY_MS - SWITCH_GRACE_MS - 1);
        expect(hint()).toBeNull();
        wait(1);
        expect(hint()?.textContent).toContain('Solo');
    });

    it('keeps the hint of a button away while its menu is open', () => {
        render(
            '<button id="b" title="Presets" aria-haspopup="menu" aria-expanded="true">x</button>',
        );
        const button = document.getElementById('b')!;
        hover(button);
        wait(SHOW_DELAY_MS);
        expect(hint()).toBeNull();
        button.setAttribute('aria-expanded', 'false');
        hover(container);
        hover(button);
        wait(SHOW_DELAY_MS);
        expect(hint()?.textContent).toContain('Presets');
    });

    it('shows no hints while the pointer sweeps over controls', () => {
        render('<button id="a" title="Bypass">a</button><button id="b" title="Solo">b</button>');
        for (let pass = 0; pass < 4; pass++) {
            hover(document.getElementById(pass % 2 === 0 ? 'a' : 'b')!);
            wait(SHOW_DELAY_MS - 100);
        }
        expect(hint()).toBeNull();
    });

    it('keeps the hint when the pointer crosses a control on its way to it', () => {
        render('<button id="a" title="Bypass">a</button><button id="b" title="Solo">b</button>');
        hover(document.getElementById('a')!);
        wait(SHOW_DELAY_MS);
        hover(document.getElementById('b')!);
        wait(SWITCH_GRACE_MS - 50);
        hover(hint()!);
        wait(SHOW_DELAY_MS * 2);
        expect(hint()?.textContent).toContain('Bypass');
    });

    it('hides once the pointer leaves the window, still without a tooltip', () => {
        render('<button id="b" title="Bypass">x</button>');
        const button = document.getElementById('b')!;
        hover(button);
        wait(SHOW_DELAY_MS);
        act(() => {
            button.dispatchEvent(
                new PointerEvent('pointerout', { bubbles: true, relatedTarget: null }),
            );
        });
        expect(hint()).toBeNull();
        expect(noTooltip(button)).toBe(true);
    });

    it('forgets the hint text when the title is taken away', async () => {
        render('<button id="b" title="Pin">x</button><p id="away">away</p>');
        const button = document.getElementById('b')!;
        button.removeAttribute('title');
        await settle();
        hover(button);
        wait(SHOW_DELAY_MS);
        expect(hint()).toBeNull();
    });

    it('opens the story of an effect control, with no demo button yet, and keeps it open', () => {
        render(
            '<section data-effect="saturator"><div id="k" title="Drive" data-info="satDriveDb">knob</div></section><p id="away">away</p>',
        );
        hover(document.getElementById('k')!);
        wait(SHOW_DELAY_MS);
        expect(hint()?.querySelector('.hint-body')?.textContent).toBe(
            'How hard the band is driven into the saturation curve.',
        );
        const more = hint()?.querySelector<HTMLButtonElement>('.hint-button');
        expect(more).toBeTruthy();
        act(() => more!.click());
        expect(hint()?.querySelector('.hint-more p')?.textContent).toMatch(/drive/i);
        expect(hint()?.querySelector('.hint-more button')).toBeNull();
        hover(document.getElementById('away')!);
        wait(1000);
        expect(hint()?.querySelector('.hint-more')).toBeTruthy();
    });

    it('keeps the browser tooltip off other controls while an opened hint stays', () => {
        render(
            '<button id="a" title="Bypass" data-info="bypassAll">a</button><button id="b" title="Pin">b</button>',
        );
        const first = document.getElementById('a')!;
        const second = document.getElementById('b')!;
        hover(first);
        wait(SHOW_DELAY_MS);
        act(() => hint()!.querySelector<HTMLButtonElement>('.hint-button')!.click());
        hover(second);
        wait(1000);
        expect(noTooltip(second)).toBe(true);
        expect(hint()?.textContent).toContain('Bypass');
        act(() => {
            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        });
        expect(hint()).toBeNull();
        expect(noTooltip(second)).toBe(true);
    });

    it('keeps the browser tooltip away when the title changes while shown', async () => {
        render('<button id="b" title="Turn Bypass On">x</button>');
        const button = document.getElementById('b')!;
        hover(button);
        wait(SHOW_DELAY_MS);
        button.setAttribute('title', 'Turn Bypass Off');
        await settle();
        expect(noTooltip(button)).toBe(true);
        expect(hint()?.textContent).toContain('Turn Bypass Off');
    });

    it('shows only the hint of its switch while turned off, and brings them back', async () => {
        vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
        render('<button id="b" title="Bypass">x</button>');
        act(() =>
            root.render(
                <HintsProvider>
                    <HintsButton />
                    <HintLayer />
                </HintsProvider>,
            ),
        );
        const button = document.getElementById('b')!;
        const toggle = document.querySelector<HTMLButtonElement>('[aria-label="Hints"]')!;
        const press = async () => {
            hover(toggle);
            act(() => {
                toggle.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
                toggle.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
                toggle.click();
            });
            await settle();
            wait(SHOW_DELAY_MS);
        };
        expect(toggle.getAttribute('aria-pressed')).toBe('true');

        await press();
        expect(toggle.getAttribute('aria-pressed')).toBe('false');
        expect(hint()?.textContent).toContain('Turn Hints On');
        hover(button);
        wait(SHOW_DELAY_MS);
        expect(hint()).toBeNull();
        expect(noTooltip(button)).toBe(true);

        await press();
        hover(button);
        wait(SHOW_DELAY_MS);
        expect(hint()?.textContent).toContain('Bypass');
        vi.unstubAllGlobals();
    });

    it('keeps the hint of a switch option clear of the whole switch', () => {
        render(
            '<div role="radiogroup" id="group">' +
                '<button id="a" title="Tube">Tube</button><button id="b" title="Hard">Hard</button>' +
                '</div>',
        );
        // A switch in two rows: Tube on top, Hard below it.
        const boxes: Record<string, DOMRect> = {
            group: new DOMRect(0, 100, 80, 40),
            a: new DOMRect(0, 100, 40, 20),
            b: new DOMRect(0, 120, 40, 20),
        };
        const original = Element.prototype.getBoundingClientRect;
        Element.prototype.getBoundingClientRect = function (this: Element) {
            return boxes[this.id] ?? new DOMRect(0, 0, 100, 30);
        };
        const view = document.documentElement;
        const topOfHint = (windowHeight: number) => {
            Object.defineProperty(view, 'clientHeight', {
                value: windowHeight,
                configurable: true,
            });
            hover(document.getElementById('a')!);
            wait(SHOW_DELAY_MS);
            const top = Number.parseFloat((hint() as HTMLElement).style.top);
            hover(container);
            wait(SHOW_DELAY_MS);
            return top;
        };
        try {
            // Below the whole switch where there is room, else above it: never over Hard.
            expect(topOfHint(600)).toBeGreaterThanOrEqual(140);
            expect(topOfHint(160) + 30).toBeLessThanOrEqual(100);
        } finally {
            Element.prototype.getBoundingClientRect = original;
            Reflect.deleteProperty(view, 'clientHeight');
        }
    });

    it('stays clear of the window edge when the window gets narrower', () => {
        render('<button id="a" title="Bypass">B</button>');
        const original = Element.prototype.getBoundingClientRect;
        Element.prototype.getBoundingClientRect = function (this: Element) {
            return this.id === 'a' ? new DOMRect(360, 10, 30, 20) : new DOMRect(0, 0, 100, 30);
        };
        const view = document.documentElement;
        const setWidth = (value: number) =>
            Object.defineProperty(view, 'clientWidth', { value, configurable: true });
        const rightOfHint = () => Number.parseFloat((hint() as HTMLElement).style.left) + 100;
        try {
            setWidth(400);
            hover(document.getElementById('a')!);
            wait(SHOW_DELAY_MS);
            expect(rightOfHint()).toBeLessThanOrEqual(396);

            setWidth(300);
            act(() => {
                window.dispatchEvent(new Event('resize'));
            });
            expect(rightOfHint()).toBeLessThanOrEqual(296);
        } finally {
            Element.prototype.getBoundingClientRect = original;
            Reflect.deleteProperty(view, 'clientWidth');
        }
    });
});
