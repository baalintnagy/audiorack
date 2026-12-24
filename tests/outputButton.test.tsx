// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createEffect, type Effect } from '../src/shared/effects';
import { OutputButton } from '../src/ui/components/panel/OutputButton';

// React's act() wants to know it runs in a test environment.
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

// The meter draws on a canvas, which jsdom does not have.
vi.mock('../src/ui/components/meters/LevelMeter', () => ({ LevelMeter: () => null }));

let root: Root;
const setParams = vi.fn();

const show = (effect: Effect) =>
    act(() => root.render(<OutputButton effect={effect} setParams={setParams} />));
const button = () => document.querySelector<HTMLButtonElement>('[aria-haspopup]')!;
const popup = () => document.querySelector('[role="dialog"]');
const fader = () => document.querySelector('[role="slider"]')!;
const press = (target: EventTarget, key: string) =>
    act(() => void target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })));

beforeEach(() => {
    setParams.mockClear();
    const container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
});

afterEach(() => {
    act(() => root.unmount());
    document.body.innerHTML = '';
});

describe('output button', () => {
    it('opens the fader, and closes it on a second click, Escape or a press elsewhere', () => {
        show(createEffect('eq') as Effect);
        expect(popup()).toBeNull();
        act(() => button().click());
        expect(popup()).not.toBeNull();
        act(() => button().click());
        expect(popup()).toBeNull();
        act(() => button().click());
        press(window, 'Escape');
        expect(popup()).toBeNull();
        act(() => button().click());
        act(() => void document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })));
        expect(popup()).toBeNull();
    });

    it("sets the output level, and the Utility's gain", () => {
        show(createEffect('reverb') as Effect);
        act(() => button().click());
        press(fader(), 'ArrowUp');
        expect(Object.keys(setParams.mock.lastCall![0])).toEqual(['outputDb']);
        show(createEffect('utility') as Effect);
        press(fader(), 'ArrowUp');
        expect(Object.keys(setParams.mock.lastCall![0])).toEqual(['gainDb']);
    });

    it('is lit while the level is changed, and names it', () => {
        const effect = createEffect('eq');
        show(effect as Effect);
        expect(button().classList.contains('on')).toBe(false);
        effect.params.outputDb = -6;
        show({ ...effect } as Effect);
        expect(button().classList.contains('on')).toBe(true);
        expect(button().title).toContain('6.0 dB');
    });
});
