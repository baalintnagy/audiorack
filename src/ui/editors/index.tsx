import type { Effect, EffectParamsMap } from '../../shared/effects';
import { EffectColorContext } from '../components/effectColor';
import { OutputStrip } from '../components/panel/OutputStrip';
import { itemColor } from '../../shared/effects';
import { BassBoostEditor } from './BassBoostEditor';
import { ChorusEditor } from './ChorusEditor';
import { CompressorEditor } from './CompressorEditor';
import { DeesserEditor } from './DeesserEditor';
import { DelayEditor } from './DelayEditor';
import { DenoiserEditor } from './DenoiserEditor';
import { DistortionEditor } from './DistortionEditor';
import { EqEditor } from './eq/EqEditor';
import { FilterEditor } from './FilterEditor';
import { GateEditor } from './GateEditor';
import { LevelerEditor } from './LevelerEditor';
import { LimiterEditor } from './LimiterEditor';
import { LoudnessEditor } from './LoudnessEditor';
import { MultibandEditor } from './MultibandEditor';
import { PhaserEditor } from './PhaserEditor';
import { PitchEditor } from './PitchEditor';
import { ReverbEditor } from './ReverbEditor';
import { SaturatorEditor } from './SaturatorEditor';
import { SpectrogramEditor } from './SpectrogramEditor';
import { SpectrumEditor } from './SpectrumEditor';
import { StereoEditor } from './stereo/StereoEditor';
import { StereoizerEditor } from './stereo/StereoizerEditor';
import { TransientEditor } from './transient/TransientEditor';
import { UtilityEditor } from './UtilityEditor';
import { VinylEditor } from './vinyl/VinylEditor';

/** The editor of `effect` and its output fader, whose controls take the effect's color. */
export function EffectEditor({
    effect,
    setParams,
}: {
    effect: Effect;
    setParams: (patch: Partial<EffectParamsMap[Effect['type']]>) => void;
}) {
    const color = itemColor(effect);
    return (
        <EffectColorContext.Provider value={color}>
            <div className="editor-row">
                {editorOf(effect, setParams, color)}
                <OutputStrip effect={effect} setParams={setParams} />
            </div>
        </EffectColorContext.Provider>
    );
}

function editorOf(
    effect: Effect,
    setParams: (patch: Partial<EffectParamsMap[Effect['type']]>) => void,
    color: string,
) {
    switch (effect.type) {
        case 'eq':
            return <EqEditor effect={effect} setParams={setParams} color={color} />;
        case 'compressor':
            return <CompressorEditor effect={effect} setParams={setParams} color={color} />;
        case 'limiter':
            return <LimiterEditor effect={effect} setParams={setParams} color={color} />;
        case 'leveler':
            return <LevelerEditor effect={effect} setParams={setParams} color={color} />;
        case 'multiband':
            return <MultibandEditor effect={effect} setParams={setParams} color={color} />;
        case 'saturator':
            return <SaturatorEditor effect={effect} setParams={setParams} color={color} />;
        case 'gate':
            return <GateEditor effect={effect} setParams={setParams} color={color} />;
        case 'transient':
            return <TransientEditor effect={effect} setParams={setParams} color={color} />;
        case 'denoiser':
            return <DenoiserEditor effect={effect} setParams={setParams} color={color} />;
        case 'loudness':
            return <LoudnessEditor effect={effect} setParams={setParams} color={color} />;
        case 'filter':
            return <FilterEditor effect={effect} setParams={setParams} color={color} />;
        case 'deesser':
            return <DeesserEditor effect={effect} setParams={setParams} color={color} />;
        case 'utility':
            return <UtilityEditor effect={effect} setParams={setParams} color={color} />;
        case 'bassboost':
            return <BassBoostEditor effect={effect} setParams={setParams} color={color} />;
        case 'spectrum':
            return <SpectrumEditor effect={effect} setParams={setParams} color={color} />;
        case 'spectrogram':
            return <SpectrogramEditor effect={effect} setParams={setParams} color={color} />;
        case 'stereo':
            return <StereoEditor effect={effect} setParams={setParams} color={color} />;
        case 'reverb':
            return <ReverbEditor effect={effect} setParams={setParams} color={color} />;
        case 'delay':
            return <DelayEditor effect={effect} setParams={setParams} color={color} />;
        case 'chorus':
            return <ChorusEditor effect={effect} setParams={setParams} color={color} />;
        case 'phaser':
            return <PhaserEditor effect={effect} setParams={setParams} color={color} />;
        case 'stereoizer':
            return <StereoizerEditor effect={effect} setParams={setParams} color={color} />;
        case 'pitch':
            return <PitchEditor effect={effect} setParams={setParams} color={color} />;
        case 'distortion':
            return <DistortionEditor effect={effect} setParams={setParams} color={color} />;
        case 'vinyl':
            return <VinylEditor effect={effect} setParams={setParams} color={color} />;
    }
}
