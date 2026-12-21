import { createContext, useContext } from 'react';

/**
 * The color of the effect whose editor a control sits in. Controls take it unless given a color
 * of their own, such as a band's tint.
 */
export const EffectColorContext = createContext<string | undefined>(undefined);

/** The color a control shows: its own, else that of the effect it belongs to. */
export function useControlColor(own: string | undefined): string | undefined {
    const effect = useContext(EffectColorContext);
    return own ?? effect;
}
