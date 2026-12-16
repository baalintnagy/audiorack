import { useEffect, useRef, useState } from 'react';
import { copiedStackStore, type CopiedStack } from '../shared/storage';

/** How long a copy or paste button shows that it worked, in ms. */
const DONE_MS = 1200;

/**
 * The stack copied in any rack window, kept at hand so pasting needs no wait (switching to the
 * side panel has to happen within the click), and the copy and paste actions, each marked done
 * for a moment after it ran so its button can show it.
 */
export function useCopiedStack() {
    const [stack, setStack] = useState<CopiedStack>();
    const [done, setDone] = useState<'copy' | 'paste'>();
    const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

    useEffect(() => {
        let live = true;
        void copiedStackStore.load().then((loaded) => {
            if (live) {
                setStack(loaded);
            }
        });
        const stop = copiedStackStore.subscribe(setStack);
        return () => {
            live = false;
            stop();
            clearTimeout(timer.current);
        };
    }, []);

    const mark = (action: 'copy' | 'paste') => {
        setDone(action);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setDone(undefined), DONE_MS);
    };

    return {
        available: stack !== undefined,
        done,
        copy(next: CopiedStack) {
            setStack(next);
            mark('copy');
            return copiedStackStore.save(next);
        },
        /** The copied stack to apply, marking the paste done; `undefined` if there is none. */
        paste(): CopiedStack | undefined {
            if (stack) {
                mark('paste');
            }
            return stack;
        },
    };
}
