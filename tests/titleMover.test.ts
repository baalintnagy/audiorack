// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { TitleMover } from '../src/ui/hints/titleMover';

let mover: TitleMover | undefined;

/** Lets the mover see what changed in the page. */
const settle = () => Promise.resolve();

function start(markup: string) {
    document.body.innerHTML = markup;
    mover = new TitleMover(document.body, () => {});
    mover.start();
}

afterEach(() => {
    mover?.stop();
    document.body.innerHTML = '';
});

describe('TitleMover', () => {
    it('moves titles into hints, leaving empty titles the browser shows nothing for', () => {
        start(
            '<div id="outer" title="Mode"><button id="b" title="Tape\nGentle">Tape</button></div>',
        );
        const button = document.getElementById('b')!;
        expect(button.getAttribute('title')).toBe('');
        expect(button.getAttribute('data-hint')).toBe('Tape\nGentle');
        expect(document.getElementById('outer')!.getAttribute('title')).toBe('');
    });

    it('names an element only its title named, and takes the name back with the title', async () => {
        start('<button id="icon" title="Bypass all\nTurns everything off"></button>');
        const icon = document.getElementById('icon')!;
        expect(icon.getAttribute('aria-label')).toBe('Bypass all');
        icon.setAttribute('title', 'Enable all');
        await settle();
        expect(icon.getAttribute('aria-label')).toBe('Enable all');
        icon.removeAttribute('title');
        await settle();
        expect(icon.hasAttribute('aria-label')).toBe(false);
        expect(icon.hasAttribute('data-hint')).toBe(false);
    });

    it('leaves the name of an element that has one of its own', () => {
        start(
            '<button id="named" aria-label="Pin" title="Pin this panel"></button><button id="text" title="Hint">Words</button>',
        );
        expect(document.getElementById('named')!.getAttribute('aria-label')).toBe('Pin');
        expect(document.getElementById('text')!.hasAttribute('aria-label')).toBe(false);
    });
});
