import { css } from '../graph';

/**
 * The scale of a square transfer curve (output level against input level, as on the compressor
 * and the gate): the input runs from `min` dB at the left to 0 dB at the right, the output over
 * the same span up to `top` dB, 0 dB unless the curve rises above full scale, as with a lot of
 * makeup gain.
 */
export function transferScale(min: number, width: number, height: number, top = 0) {
    return {
        top,
        min,
        toX: (db: number) => ((db - min) / -min) * width,
        toY: (db: number) => height - ((db - min - top) / -min) * height,
        xToDb: (x: number) => min + (x / width) * -min,
        yToDb: (y: number) => top + (y / height) * min,
        /** Level change for one pixel of vertical pointer movement. */
        dbPerPixel: -min / height,
    };
}

type TransferScale = ReturnType<typeof transferScale>;

/**
 * Where the output axis of a transfer curve has to end so the curve stays in view: 0 dB, or the
 * curve's loudest output, for a full-scale input, rounded up to the next `step` dB.
 */
export function transferTop(loudestOutputDb: number, step = 6): number {
    return loudestOutputDb > 0 ? Math.ceil(loudestOutputDb / step) * step : 0;
}

/**
 * The grid of a transfer curve: lines every `step` dB from `first` up, with the input levels
 * labeled along the bottom, and the dashed diagonal of unity gain. When the output axis reaches
 * above 0 dB, its levels are labeled along the left as well, so the shifted lines read right.
 */
export function drawTransferGrid(
    ctx: CanvasRenderingContext2D,
    scale: TransferScale,
    width: number,
    height: number,
    first: number,
    step: number,
) {
    ctx.save();
    ctx.strokeStyle = css('--grid');
    ctx.fillStyle = css('--grid-label');
    ctx.font = '10px ui-sans-serif, system-ui, sans-serif';
    ctx.lineWidth = 1;
    for (let db = first; db < 0; db += step) {
        const x = Math.round(scale.toX(db)) + 0.5;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
        ctx.fillText(`${db}`, scale.toX(db) + 2, height - 4);
    }
    for (let db = first + scale.top; db < scale.top; db += step) {
        const y = Math.round(scale.toY(db)) + 0.5;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
        if (scale.top > 0) {
            ctx.fillText(db > 0 ? `+${db}` : `${db}`, 4, y - 2);
        }
    }
    ctx.strokeStyle = css('--grid-strong');
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.moveTo(scale.toX(scale.min), scale.toY(scale.min));
    ctx.lineTo(scale.toX(0), scale.toY(0));
    ctx.stroke();
    ctx.restore();
}
