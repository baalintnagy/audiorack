// AudioWorkletGlobalScope declarations missing from lib.dom.
declare const sampleRate: number;
/** The context time, in seconds, at the start of the block being processed. */
declare const currentTime: number;

declare abstract class AudioWorkletProcessor {
    readonly port: MessagePort;
    constructor();
    abstract process(
        inputs: Float32Array[][],
        outputs: Float32Array[][],
        parameters: Record<string, Float32Array>,
    ): boolean;
}

declare function registerProcessor(
    name: string,
    processorCtor: new (options?: AudioWorkletNodeOptions) => AudioWorkletProcessor,
): void;
