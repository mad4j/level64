import { WARP_EVERY, WORLD_HEIGHT, WORLD_WIDTH } from '../game/constants';
import { SPECIES } from '../game/species';
import type { GameEvent, SpeciesId } from '../game/types';
import type { World } from '../game/world';
import type { Translate } from '../i18n';
import { Background } from './background';
import { Effects } from './effects';
import { Hud } from './hud';
import { Sketch } from './sketch';
import { SpriteCache } from './spriteCache';
import { drawSprite, WorldView } from './worldView';

const MAX_SCALE = 6;
const PARADE: readonly SpeciesId[] = ['skywings', 'devils', 'saucers', 'skulls', 'crabs'];

/** Owns the canvas: sizing, layering and presentation of the world. */
export class Renderer {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly sprites = new SpriteCache();
  private readonly background = new Background();
  private readonly effects: Effects;
  private readonly view: WorldView;
  private readonly hud: Hud;
  private readonly sketch = new Sketch();
  private mono = false;
  private scale = 1;
  private time = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly stage: HTMLElement,
    t: Translate,
  ) {
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D is not supported');
    this.ctx = ctx;
    this.effects = new Effects(t);
    this.view = new WorldView(this.sprites);
    this.hud = new Hud(this.sprites, t);
    this.resize();
  }

  /** Fits the playfield inside the stage, rendering at device resolution. */
  resize(): void {
    const { clientWidth, clientHeight } = this.stage;
    const fit = Math.max(0.5, Math.min(clientWidth / WORLD_WIDTH, clientHeight / WORLD_HEIGHT));
    this.canvas.style.width = `${Math.floor(WORLD_WIDTH * fit)}px`;
    this.canvas.style.height = `${Math.floor(WORLD_HEIGHT * fit)}px`;
    const ratio = window.devicePixelRatio || 1;
    this.scale = Math.min(MAX_SCALE, Math.max(1, Math.ceil(fit * ratio - 0.05)));
    this.canvas.width = WORLD_WIDTH * this.scale;
    this.canvas.height = WORLD_HEIGHT * this.scale;
    this.sprites.setScale(this.scale);
  }

  setMono(mono: boolean): void {
    this.mono = mono;
    this.sprites.setMono(mono);
  }

  handle(event: GameEvent): void {
    this.effects.handle(event);
  }

  reset(): void {
    this.effects.clear();
  }

  /**
   * Draws one frame. Without a world the title backdrop is shown.
   * `dt` is zero while paused so that everything stands still.
   */
  render(world: World | null, dt: number, hiScore: number): void {
    const { ctx, scale } = this;
    this.time += dt;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.imageSmoothingEnabled = false;

    const warping = world?.warp != null && world.phase !== 'intro';
    this.background.update(dt, warping ? 7 : 1);
    this.view.update(dt);
    this.effects.update(dt);

    if (world) this.drawWorld(world, hiScore);
    else {
      this.drawTitle();
      this.applySketch();
    }
  }

  /** The hand-drawn look of the white & grey mode. Text drawn afterwards stays sharp. */
  private applySketch(): void {
    if (this.mono) this.sketch.apply(this.ctx, this.scale, this.time);
  }

  private drawWorld(world: World, hiScore: number): void {
    const { ctx, scale } = this;
    const warping = world.warp != null && world.phase !== 'intro';

    const sector = Math.floor((world.level - 1) / WARP_EVERY);
    const [sx, sy] = this.effects.offset();
    this.background.draw(ctx, sector, scale, warping ? 4 : 0);
    ctx.save();
    ctx.translate(sx, sy);
    this.view.draw(ctx, world, scale);
    this.effects.draw(ctx);
    ctx.restore();
    this.hud.drawFrame(ctx);
    this.applySketch();
    this.hud.draw(ctx, world, hiScore, scale);
  }

  private drawTitle(): void {
    const { ctx, scale } = this;
    this.background.drawTitle(ctx);
    PARADE.forEach((id, i) => {
      const species = SPECIES[id];
      const frame = (Math.floor(this.time * 3 + i) % 2) as 0 | 1;
      const x = ((this.time * 16 + i * 46) % (WORLD_WIDTH + 40)) - 20;
      const y = 14 + Math.sin(this.time * 2 + i * 1.3) * 5;
      const sprite = this.sprites.get(species.sprite, frame, species.palettes[0]!);
      drawSprite(ctx, sprite, x, y, scale);
    });
  }
}
