import {
    EFFECT_INFO,
    SPECS,
    isBandSplit,
    isEffectType,
    isParallelGroup,
    type ChainItem,
    type EffectType,
    type NumberSpec,
    type SpecKey,
} from '../../shared/effects';
import { CONTROL_INFO, EFFECT_TEXTS } from './effectInfo';
import { SPEC_INFO } from './specInfo';
import { UI_INFO } from './uiInfo';

/** The longer story of a control or part of the page, and whether it has an audio demo. */
export interface InfoText {
    text: string;
    demo: boolean;
}

/** The `data-info` key of an effect's overview, as on its panel title and in the add menu. */
export const EFFECT_OVERVIEW = 'effect';
/** The `data-info` key of an effect's main display. */
export const EFFECT_DISPLAY = 'display';

function isSpecKey(key: string): key is SpecKey {
    return Object.hasOwn(SPECS, key);
}

const SPEC_KEYS = new Map<NumberSpec, SpecKey>(
    Object.entries(SPECS).flatMap(([key, spec]): [NumberSpec, SpecKey][] =>
        isSpecKey(key) ? [[spec, key]] : [],
    ),
);

/** The `data-info` key of a knob or fader set by `spec`: the spec's own key, if it is one. */
export function specInfoKey(spec: NumberSpec): string | undefined {
    return SPEC_KEYS.get(spec);
}

/**
 * The `data-effect` of an item's panel or chain slot, which tells the hints of the controls in it
 * whose they are: the effect's type, or the kind of group.
 */
export function infoSubject(item: ChainItem): string {
    if (isParallelGroup(item)) {
        return isBandSplit(item) ? 'bandsplit' : 'parallel';
    }
    return item.type;
}

/** Whether a control of `effect` changes the sound, so a demo can let it be heard. */
function audible(effect: EffectType): boolean {
    return EFFECT_INFO[effect].category !== 'analyzer';
}

/** The story an effect tells of `key`: its overview, its display or one of its controls. */
function effectText(effect: EffectType, key: string): InfoText | undefined {
    const texts = EFFECT_TEXTS[effect];
    if (key === EFFECT_OVERVIEW) {
        return { text: texts.overview, demo: audible(effect) };
    }
    if (key === EFFECT_DISPLAY) {
        return { text: texts.display, demo: false };
    }
    const own = texts.controls?.[key];
    const shared = CONTROL_INFO[key] ?? (isSpecKey(key) ? SPEC_INFO[key] : undefined);
    const text = own ?? shared;
    return text === undefined ? undefined : { text, demo: audible(effect) };
}

/**
 * The story of the element marked with `key` in `subject`, the type of the effect or group whose
 * panel it is in, if any: an effect's own words first, then those shared by every effect's
 * controls, then those of the page around the effects.
 */
export function describe(key: string, subject: string | undefined): InfoText | undefined {
    if (subject && isEffectType(subject)) {
        const text = effectText(subject, key);
        if (text) {
            return text;
        }
    }
    const text =
        (subject ? UI_INFO[`${subject}.${key}`] : undefined) ??
        UI_INFO[key] ??
        CONTROL_INFO[key] ??
        (isSpecKey(key) ? SPEC_INFO[key] : undefined);
    return text === undefined ? undefined : { text, demo: false };
}
