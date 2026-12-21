/** What the Vinyl & Tape display draws: the record or reels, dust sparks and stereo width. */

import { withAlpha } from '../../graph';
import { drawAxisLabel } from '../shared/effectDisplay';

/** The record turned by `angle`: ridges as bright as its `warp` is deep, a label in `color`. */
export function drawRecord(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    angle: number,
    warp: number,
    color: string,
) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fillStyle = '#0b0c0f';
    ctx.fill();
    ctx.strokeStyle = 'rgb(255 255 255 / 5%)';
    ctx.lineWidth = 1;
    for (let groove = radius * 0.42; groove < radius - 2; groove += 3) {
        ctx.beginPath();
        ctx.arc(0, 0, groove, 0, Math.PI * 2);
        ctx.stroke();
    }
    // The warps: a ridge and a lower one a little later in the turn, as bright as they are high.
    if (warp > 0) {
        [
            { at: 0, share: 1 },
            { at: 0.4, share: 0.45 },
        ].forEach(({ at, share }) => {
            const middle = Math.PI + at * Math.PI * 2;
            ctx.strokeStyle = withAlpha(color, 0.45 * share * warp);
            ctx.lineWidth = radius * 0.56;
            ctx.beginPath();
            ctx.arc(0, 0, radius * 0.7, middle - 0.3, middle + 0.3);
            ctx.stroke();
        });
    }
    // A highlight that shows the turning.
    ctx.strokeStyle = 'rgb(255 255 255 / 14%)';
    ctx.lineWidth = radius * 0.5;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.7, -0.35, 0.35);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.36, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.fillStyle = withAlpha('#000000', 0.35);
    ctx.fillRect(-radius * 0.2, -radius * 0.04, radius * 0.4, radius * 0.08);
    ctx.beginPath();
    ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
    ctx.fillStyle = '#d8dde6';
    ctx.fill();
    ctx.restore();
}

/**
 * The stereo width as a fan from a listener's point, as stereo tools draw it: a single line for
 * mono, opening to a quarter turn at full width and past it as the sides are widened.
 */
export function drawWidth(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    width: number,
    color: string,
) {
    const half = Math.min(Math.PI * 0.45, (width / 100) * (Math.PI / 4));
    const up = -Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.arc(x, y, radius, up - half, up + half);
    ctx.closePath();
    ctx.fillStyle = withAlpha(color, 0.22);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(up - half) * radius, y + Math.sin(up - half) * radius);
    ctx.lineTo(x, y);
    ctx.lineTo(x + Math.cos(up + half) * radius, y + Math.sin(up + half) * radius);
    ctx.stroke();
    drawAxisLabel(ctx, 'L', x - radius * 0.8, y + 2, 'center');
    drawAxisLabel(ctx, 'R', x + radius * 0.8, y + 2, 'center');
}

/** Dust sparks around the needle by their brightness, and a ring for a scratch. */
export function drawSparks(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    sparks: number,
    flash: number,
    radius: number,
    color: string,
) {
    if (sparks > 0.02) {
        ctx.fillStyle = withAlpha('#fff4d6', sparks);
        ctx.shadowColor = color;
        ctx.shadowBlur = 6;
        for (let spark = 0; spark < 8; spark++) {
            const angle = Math.random() * Math.PI * 2;
            const distance = 3 + Math.random() * radius * 0.18;
            ctx.fillRect(x + Math.cos(angle) * distance, y + Math.sin(angle) * distance, 2, 2);
        }
        ctx.shadowBlur = 0;
    }
    if (flash > 0.02) {
        ctx.strokeStyle = withAlpha(color, flash);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(x, y, 4 + (1 - flash) * radius * 0.25, 0, Math.PI * 2);
        ctx.stroke();
    }
}

/** A tape reel turned by `angle`, its tape as full as `wound`, from 0 to 1. */
export function drawReel(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    wound: number,
    angle: number,
    color: string,
) {
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.arc(0, 0, radius * (0.35 + 0.6 * wound), 0, Math.PI * 2);
    ctx.fillStyle = '#3a2a1c';
    ctx.fill();
    ctx.rotate(angle);
    ctx.strokeStyle = withAlpha(color, 0.9);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();
    for (let spoke = 0; spoke < 3; spoke++) {
        const a = (spoke * Math.PI * 2) / 3;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * radius * 0.2, Math.sin(a) * radius * 0.2);
        ctx.lineTo(Math.cos(a) * radius * 0.95, Math.sin(a) * radius * 0.95);
        ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.18, 0, Math.PI * 2);
    ctx.fillStyle = '#d8dde6';
    ctx.fill();
    ctx.restore();
}
