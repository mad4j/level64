import { expandRows, SPRITES, type SpriteId } from '../content/sprites';
import { mix, soften } from './tone';

/** Extra transparent border, in art pixels, that holds the neon glow. */
const PADDING = 4;

export interface CachedSprite {
  readonly image: HTMLCanvasElement;
  /** Size in world units, including the glow border. */
  readonly w: number;
  readonly h: number;
}

function createCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

/** Rasterises sprite art once per (frame, colours, scale) with a baked-in glow. */
export class SpriteCache {
  private readonly cache = new Map<string, CachedSprite>();
  private scale = 1;
  private mono = false;

  setScale(scale: number): void {
    if (scale === this.scale) return;
    this.scale = scale;
    this.cache.clear();
  }

  /** The white & grey mode inverts the screen: bright colours must be toned down. */
  setMono(mono: boolean): void {
    if (mono === this.mono) return;
    this.mono = mono;
    this.cache.clear();
  }

  get(id: SpriteId, frame: 0 | 1, colors: readonly [string, string], flash = false): CachedSprite {
    const key = `${id}|${frame}|${colors[0]}|${colors[1]}|${flash ? 1 : 0}`;
    let sprite = this.cache.get(key);
    if (!sprite) {
      sprite = this.render(id, frame, colors, flash);
      this.cache.set(key, sprite);
    }
    return sprite;
  }

  private render(
    id: SpriteId,
    frame: 0 | 1,
    [primary, secondary]: readonly [string, string],
    flash: boolean,
  ): CachedSprite {
    const rows = expandRows(SPRITES[id], frame);
    const s = this.scale;
    const width = rows[0]!.length;
    const height = rows.length;
    const w = width + PADDING * 2;
    const h = height + PADDING * 2;

    const sharp = createCanvas(w * s, h * s);
    const pen = sharp.getContext('2d')!;
    const tone = (color: string): string => (this.mono ? soften(color) : color);
    const colors: Record<string, string> = {
      '#': tone(primary),
      '+': tone(secondary),
      o: tone(mix(primary, 255, 0.75)),
      '-': tone(mix(primary, 0, 0.55)),
    };
    rows.forEach((row, y) => {
      Array.from(row).forEach((char, x) => {
        const color = colors[char];
        if (!color) return;
        pen.fillStyle = flash ? '#ffffff' : color;
        pen.fillRect((x + PADDING) * s, (y + PADDING) * s, s, s);
      });
    });

    const image = createCanvas(w * s, h * s);
    const ctx = image.getContext('2d')!;
    ctx.shadowColor = flash ? '#ffffff' : tone(primary);
    ctx.shadowBlur = s * 3;
    ctx.drawImage(sharp, 0, 0);
    ctx.shadowBlur = 0;
    ctx.drawImage(sharp, 0, 0);
    return { image, w, h };
  }
}
