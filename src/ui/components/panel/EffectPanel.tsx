import { turnOnOff } from '../../format';
import { useEffect } from 'react';
import {
    defaultParams,
    withParams,
    EFFECT_INFO,
    HISTORY_EFFECTS,
    itemColor,
    type Effect,
} from '../../../shared/effects';
import { HistoryGapsContext } from '../../display/history';
import { EffectEditor } from '../../editors';
import { TelemetryContext, useFreezableTelemetry, useTelemetryStore } from '../../telemetry';
import type { RackActions } from '../../useRack';
import { IconButton } from '../Controls';
import { ContinuousIcon, FreezeIcon, ResetIcon } from '../icons';
import type { PanelPlacement } from './placement';
import { PanelToggle } from './PanelToggle';
import { OutputButton } from './OutputButton';
import { PanelHeader } from './PanelHeader';

/**
 * Switches an effect's history displays between leaving a gap for the time they did not see,
 * such as while the page was hidden, and running on without one.
 */
function ContinuousButton({ effect, actions }: { effect: Effect; actions: RackActions }) {
    const continuous = effect.continuous === true;
    return (
        <PanelToggle
            pressed={continuous}
            onChange={(next) => actions.setContinuous(effect.id, next)}
            label="Run the history on without gaps"
            info="continuous"
            hint={`${turnOnOff('Measurement history', continuous)}\n${
                continuous
                    ? 'History runs on without gaps; click to leave a gap for time not shown'
                    : 'History leaves a gap for time not shown; click to run it on without gaps'
            }`}
        >
            <ContinuousIcon continuous={continuous} />
        </PanelToggle>
    );
}

/**
 * An effect's header and editor. An analyzer can be frozen from its header: its editor then gets
 * a telemetry store that holds still, so everything it shows stops on the last readings while
 * the engine, and any measurement such as loudness, carries on. An effect with history displays
 * can also make them run on without gaps from there.
 */
export function EffectPanel({
    effect,
    placement,
    actions,
    frozen,
    onFreeze,
}: {
    effect: Effect;
    placement: PanelPlacement;
    actions: RackActions;
    frozen: boolean;
    onFreeze: (frozen: boolean) => void;
}) {
    const telemetry = useFreezableTelemetry(frozen, effect.id);
    // While this panel shows the effect, the engine measures it in detail.
    const source = useTelemetryStore();
    useEffect(() => source.watch(effect.id), [source, effect.id]);
    return (
        <>
            <PanelHeader item={effect} placement={placement} actions={actions}>
                {HISTORY_EFFECTS.has(effect.type) && (
                    <ContinuousButton effect={effect} actions={actions} />
                )}
                {EFFECT_INFO[effect.type].category === 'analyzer' && (
                    <PanelToggle
                        pressed={frozen}
                        onChange={onFreeze}
                        tint={itemColor(effect)}
                        label="Freeze"
                        info="freeze"
                        hint={`${turnOnOff('Freeze', frozen)}\nHold what the analyzer shows; it keeps measuring`}
                    >
                        <FreezeIcon />
                    </PanelToggle>
                )}
                <IconButton
                    small
                    label="Reset the settings to their defaults"
                    info="resetSettings"
                    onClick={() =>
                        actions.updateEffect(effect.id, (previous) =>
                            withParams(previous, defaultParams(previous.type)),
                        )
                    }
                >
                    <ResetIcon />
                </IconButton>
                {EFFECT_INFO[effect.type].category !== 'analyzer' && (
                    <OutputButton
                        key={effect.id}
                        effect={effect}
                        setParams={(patch) => actions.setParams(effect.id, patch)}
                    />
                )}
            </PanelHeader>
            <TelemetryContext.Provider value={telemetry}>
                <HistoryGapsContext.Provider value={effect.continuous !== true}>
                    <EffectEditor
                        key={effect.id}
                        effect={effect}
                        setParams={(patch) => actions.setParams(effect.id, patch)}
                    />
                </HistoryGapsContext.Provider>
            </TelemetryContext.Provider>
        </>
    );
}
