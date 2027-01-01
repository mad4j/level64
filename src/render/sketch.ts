/**
 * Turns the finished frame into a pencil drawing by adding a second faint stroke.
 * Colours are still those before the screen is inverted, so adding light here
 * means adding graphite.
 */
export class Sketch {
  private readonly copy = document.createElement('canvas');

  apply(ctx: CanvasRenderingContext2D, scale: number): void {
    const { canvas } = ctx;

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const pen = this.snapshot(canvas);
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
