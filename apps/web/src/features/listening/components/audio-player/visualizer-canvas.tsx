import { chakra } from "@chakra-ui/react";
import { useCallback, useEffect, useRef } from "react";
import * as Tone from "tone";

type VisualizerCanvasProps = {
    isPlaying: boolean;
};

const FFT_SIZE = 256;

const BAR_COUNT = 48;

const BAR_GAP = 2;

const BAR_MIN_HEIGHT = 2;

const IDLE_BAR_HEIGHT = 3;

const SMOOTHING = 0.82;

function VisualizerCanvas(props: VisualizerCanvasProps) {
    const { isPlaying } = props;
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const analyserRef = useRef<AnalyserNode | null>(null);
    const rafRef = useRef<number>(0);
    const smoothedRef = useRef<Float32Array | null>(null);

    useEffect(() => {
        const canvas = canvasRef.current;

        if (canvas == null) {
            return;
        }

        const ctx = canvas.getContext("2d");

        if (ctx != null) {
            drawIdle(ctx, canvas.width, canvas.height);
        }
    }, []);

    useEffect(() => {
        const rawContext = Tone.getContext().rawContext as AudioContext;
        const analyser = rawContext.createAnalyser();

        analyser.fftSize = FFT_SIZE;
        analyser.smoothingTimeConstant = SMOOTHING;
        analyserRef.current = analyser;

        Tone.getDestination().connect(analyser);

        return () => {
            try {
                Tone.getDestination().disconnect(analyser);
            } catch {
                // already disconnected
            }

            analyserRef.current = null;
        };
    }, []);

    const draw = useCallback(() => {
        const canvas = canvasRef.current;
        const analyser = analyserRef.current;

        if (canvas == null || analyser == null) {
            return;
        }

        const ctx = canvas.getContext("2d");

        if (ctx == null) {
            return;
        }

        const binCount = analyser.frequencyBinCount;
        const freq = new Uint8Array(binCount);

        analyser.getByteFrequencyData(freq);

        if (
            smoothedRef.current == null ||
            smoothedRef.current.length !== binCount
        ) {
            smoothedRef.current = new Float32Array(binCount);
        }

        const smoothed = smoothedRef.current;

        for (let binIndex = 0; binIndex < binCount; binIndex++) {
            smoothed[binIndex] = Math.max(
                freq[binIndex],
                smoothed[binIndex] * 0.92
            );
        }

        drawBars(ctx, canvas.width, canvas.height, smoothed, true);
        // eslint-disable-next-line react-hooks/immutability -- The next frame reuses the same callback and refs.
        rafRef.current = requestAnimationFrame(draw);
    }, []);

    useEffect(() => {
        const cleanup = () => {
            cancelAnimationFrame(rafRef.current);
        };

        if (isPlaying) {
            rafRef.current = requestAnimationFrame(draw);

            return cleanup;
        }

        cancelAnimationFrame(rafRef.current);

        const canvas = canvasRef.current;
        const ctx = canvas?.getContext("2d");

        if (canvas == null || ctx == null) {
            return;
        }

        // Decay bars down to idle state
        const decay = () => {
            const smoothed = smoothedRef.current;

            if (smoothed == null) {
                drawIdle(ctx, canvas.width, canvas.height);

                return;
            }

            let anyActive = false;

            for (let binIndex = 0; binIndex < smoothed.length; binIndex++) {
                if (smoothed[binIndex] > 1) {
                    smoothed[binIndex] *= 0.9;
                    anyActive = true;
                } else {
                    smoothed[binIndex] = 0;
                }
            }

            if (anyActive) {
                drawBars(ctx, canvas.width, canvas.height, smoothed, true);
                rafRef.current = requestAnimationFrame(decay);
            } else {
                drawIdle(ctx, canvas.width, canvas.height);
            }
        };

        rafRef.current = requestAnimationFrame(decay);

        return cleanup;
    }, [draw, isPlaying]);

    return (
        <chakra.canvas
            aria-label="Audio frequency visualization"
            height="100px"
            htmlHeight={100}
            htmlWidth={380}
            ref={canvasRef}
            role="img"
            width="100%"
        />
    );
}

function drawBars(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    values: Float32Array | null,
    mirror: boolean
) {
    const halfHeight = height / 2;
    const count = Math.min(BAR_COUNT, values?.length ?? BAR_COUNT);
    const barWidth = Math.max(1, (width - BAR_GAP * (count - 1)) / count);

    ctx.clearRect(0, 0, width, height);

    for (let barIndex = 0; barIndex < count; barIndex++) {
        const normalized = values != null ? values[barIndex] / 255 : 0;
        const barHeight = Math.max(
            BAR_MIN_HEIGHT,
            normalized * (halfHeight - 2)
        );
        const xPosition = barIndex * (barWidth + BAR_GAP);

        if (mirror) {
            ctx.fillStyle = "#000";
            ctx.fillRect(
                xPosition,
                halfHeight - barHeight,
                barWidth,
                barHeight
            );
            ctx.fillStyle = "rgba(0, 0, 0, 0.4)";
            ctx.fillRect(xPosition, halfHeight, barWidth, barHeight);
        } else {
            ctx.fillStyle = "rgba(0, 0, 0, 0.25)";
            ctx.fillRect(
                xPosition,
                halfHeight - barHeight / 2,
                barWidth,
                barHeight
            );
        }
    }
}

function drawIdle(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number
) {
    const halfHeight = height / 2;
    const barWidth = Math.max(
        1,
        (width - BAR_GAP * (BAR_COUNT - 1)) / BAR_COUNT
    );

    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = "rgba(0, 0, 0, 0.18)";

    for (let barIndex = 0; barIndex < BAR_COUNT; barIndex++) {
        const xPosition = barIndex * (barWidth + BAR_GAP);

        ctx.fillRect(
            xPosition,
            halfHeight - IDLE_BAR_HEIGHT / 2,
            barWidth,
            IDLE_BAR_HEIGHT
        );
    }
}

export { VisualizerCanvas };
export type { VisualizerCanvasProps };
