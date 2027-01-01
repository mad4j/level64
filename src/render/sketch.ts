import { Rng } from '../engine/rng';

/** Redraws per second of the wobbling lines, like a hand-drawn cartoon. */
const BOIL_RATE = 7;
/** Height (or width) of the strips that are shifted, in world units. */
const STRIP = 3;
/** Largest shift of a strip, in world units. */
const WOBBLE = 0.7;

/**
 * Turns the finished frame into a pencil drawing: wobbly lines and a second faint
 * stroke. Colours are still those before the screen is inverted, so adding light
 * here means adding graphite.
 */
export class Sketch {
  private readonly copy = document.createElement('canvas');

  apply(ctx: CanvasRenderingContext2D, scale: number, time: number): void {
    const { canvas } = ctx;
    const { width, height } = canvas;
    const rng = new Rng(1 + Math.floor(time * BOIL_RATE));
    const strip = STRIP * scale;
    const shift = (): number => Math.round(rng.range(-WOBBLE, WOBBLE) * scale);

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    const pen = this.snapshot(canvas);
    for (let y = 0; y < height; y += strip) {
      ctx.drawImage(pen, 0, y, width, strip, shift(), y, width, strip);
    }
    this.snapshot(canvas);
    for (let x = 0; x < width; x += strip) {
      ctx.drawImage(pen, x, 0, strip, height, x, shift(), strip, height);
    }

    this.snapshot(canvas);
    ctx.globalCompositeOperation = 'lighten';
    ctx.globalAlpha = 0.5;
    ctx.drawImage(pen, scale, Math.round(scale / 2));
    ctx.restore();
  }

  private snapshot(source: HTMLCanvasElement): HTMLCanvasElement {
    const { copy } = this;
    if (copy.width !== source.width || copy.height !== source.height) {
      copy.width = source.width;
      copy.height = source.height;
    }
    copy.getContext('2d')!.drawImage(source, 0, 0);
    return copy;
  }
}
