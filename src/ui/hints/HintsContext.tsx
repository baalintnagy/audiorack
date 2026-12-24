import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { hintsStore } from '../../shared/storage';

interface Hints {
    enabled: boolean;
    setEnabled: (enabled: boolean) => void;
}

const HintsContext = createContext<Hints>({ enabled: true, setEnabled: () => {} });

/** Whether hints show, and how to turn them on and off. */
export function useHints(): Hints {
    return useContext(HintsContext);
}

/** Shares the stored choice between the switch in the header and the layer that shows the hints. */
export function HintsProvider({ children }: { children: ReactNode }) {
    const [enabled, setEnabled] = useState(true);
    /** Whether the switch was used here, which the stored choice must not undo if it loads late. */
    const changed = useRef(false);

    useEffect(() => {
        let live = true;
        void hintsStore.load().then((stored) => {
            if (live && !changed.current) {
                setEnabled(stored);
            }
        });
        const stop = hintsStore.subscribe(setEnabled);
        return () => {
            live = false;
            stop();
        };
    }, []);

    const change = (next: boolean) => {
        changed.current = true;
        setEnabled(next);
        void hintsStore.save(next);
    };

    return <HintsContext value={{ enabled, setEnabled: change }}>{children}</HintsContext>;
}
