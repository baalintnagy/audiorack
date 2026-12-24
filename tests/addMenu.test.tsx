// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AddMenu, type AddKind } from '../src/ui/components/AddMenu';

// React's act() wants to know it runs in a test environment.
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

let root: Root;
const onAdd = vi.fn<(kind: AddKind) => void>();
const onChainKey = vi.fn();

function open(variant: 'header' | 'lane') {
    act(() =>
        root.render(
            <div onKeyDown={onChainKey}>
                <AddMenu variant={variant} disabled={false} disabledReason="" onAdd={onAdd} />
            </div>,
        ),
    );
    act(() => document.querySelector<HTMLButtonElement>('[aria-haspopup]')!.click());
}

const menu = () => document.querySelector('[role="menu"]');
const search = () => document.querySelector<HTMLInputElement>('input[type="search"]')!;
const entries = () =>
    [...document.querySelectorAll('[role="menuitem"] strong')].map((item) => item.textContent);

function type(text: string) {
    act(() => {
        // React tracks the value it set, so the new one has to go through the native setter.
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(
            search(),
            text,
        );
        search().dispatchEvent(new Event('input', { bubbles: true }));
    });
}

function press(key: string) {
    act(() => {
        search().dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    });
}

beforeEach(() => {
    onAdd.mockClear();
    onChainKey.mockClear();
    const container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
});

afterEach(() => {
    act(() => root.unmount());
    document.body.innerHTML = '';
});

describe('add menu search', () => {
    it('opens ready to type and finds effects by name, slot name and description', () => {
        open('header');
        expect(document.activeElement).toBe(search());
        type('denoi');
        expect(entries()).toEqual(['Denoiser']);
        type('LOFI');
        expect(entries()).toEqual(['Vinyl & Tape']);
        type('brickwall');
        expect(entries()).toEqual(['Limiter']);
        expect([...document.querySelectorAll('.menu-heading')]).toHaveLength(1);
    });

    it('adds the first match on Enter and starts afresh next time', () => {
        open('header');
        type('denoi');
        press('Enter');
        expect(onAdd).toHaveBeenCalledExactlyOnceWith('denoiser');
        expect(menu()).toBeNull();
        act(() => document.querySelector<HTMLButtonElement>('[aria-haspopup]')!.click());
        expect(search().value).toBe('');
    });

    it('adds nothing on Enter without a match', () => {
        open('header');
        type('qqq');
        expect(menu()?.textContent).toContain('No effects match “qqq”.');
        press('Enter');
        expect(onAdd).not.toHaveBeenCalled();
        expect(menu()).not.toBeNull();
    });

    it('clears the search on the first Escape and closes on the next', () => {
        open('header');
        type('gate');
        press('Escape');
        expect(search().value).toBe('');
        press('Escape');
        expect(menu()).toBeNull();
    });

    it('finds groups only where they can be added', () => {
        open('header');
        type('band split');
        expect(entries()).toContain('Band Split');
        press('Escape');
        press('Escape');
        open('lane');
        type('band split');
        expect(entries()).not.toContain('Band Split');
    });

    it('keeps the keys typed in a branch from the chain around it', () => {
        open('lane');
        press('ArrowLeft');
        press('Home');
        expect(onChainKey).not.toHaveBeenCalled();
    });
});
