import type { CompiledTrigger } from "@beets/common";
import { isFunction } from "lodash-es";
import * as Tone from "tone";
import { SampleBuffers } from "@/audio/sample-buffers";

type ScheduleOptions = {
    context?: Tone.BaseContext;
    destination:
        ((trigger: CompiledTrigger) => Tone.InputNode) | Tone.InputNode;
    triggers: CompiledTrigger[];
};

/**
 * Plays SampleTriggers on the Tone transport, with one source per hit so voices
 * can overlap.
 */
class TriggerEngine {
    /** Returns the transport event ids so a track change can cancel them. */
    static schedule(options: ScheduleOptions): number[] {
        const { destination, triggers } = options;
        const context = options.context ?? Tone.getContext();

        return triggers.flatMap((trigger) => {
            const buffer = SampleBuffers.get(trigger.sampleId);

            if (buffer == null) {
                return [];
            }

            const output = isFunction(destination)
                ? destination(trigger)
                : destination;
            const eventId = (
                options.context?.transport ?? Tone.Transport
            ).schedule((time) => {
                // ToneBufferSource has no level of its own, so velocity rides
                // on a gain node that lives and dies with the voice.
                const gain = new Tone.Gain({
                    context,
                    gain: trigger.velocity,
                }).connect(output);
                const source = new Tone.ToneBufferSource({
                    context,
                    // Compilation has already resolved pitch and slice fades.
                    fadeIn: trigger.fadeIn,
                    fadeOut: trigger.fadeOut,
                    playbackRate: trigger.rate,
                    url: buffer,
                }).connect(gain);

                source.onended = (): void => {
                    source.dispose();
                    gain.dispose();
                };

                source.start(time, trigger.offset, trigger.duration);
            }, trigger.time);

            return [eventId];
        });
    }
}

export { TriggerEngine };
