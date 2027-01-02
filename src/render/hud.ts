import { FIELD, RULES, TIMING, WORLD_WIDTH } from '../game/constants';
import { NEON, SPECIES } from '../game/species';
import type { World } from '../game/world';
import type { Translate } from '../i18n';
import { PLAYER_COLORS, drawGem, drawSprite } from './worldView';
import type { SpriteCache } from './spriteCache';
import { font } from './text';

const pad = (value: number, digits: number): string => String(value).padStart(digits, '0');
const CENTER = WORLD_WIDTH / 2;

/** Score bar, progress meters and in-level announcements. */
export class Hud {
  private readonly touch = window.matchMedia('(pointer: coarse)').matches;

  constructor(
    private readonly sprites: SpriteCache,
    private readonly t: Translate,
  ) {}

  draw(ctx: CanvasRenderingContext2D, world: World, hiScore: number, scale: number): void {
    this.drawBar(ctx, world, hiScore, scale);
    this.drawMeters(ctx, world);
    this.drawAnnouncement(ctx, world);
  }

  private drawBar(
    ctx: CanvasRenderingContext2D,
    world: World,
    hiScore: number,
    scale: number,
  ): void {
    const { inventory, level } = world;
    const bar = ctx.createLinearGradient(0, 0, 0, FIELD.top);
    bar.addColorStop(0, '#6d0f2e');
    bar.addColorStop(1, '#2a0418');
    ctx.fillStyle = bar;
    ctx.fillRect(0, 0, WORLD_WIDTH, FIELD.top);

    ctx.textBaseline = 'top';
    ctx.font = font(6);
    ctx.textAlign = 'left';
    ctx.fillStyle = NEON.white;
    ctx.fillText(pad(inventory.score, 6), 4, 2);
    ctx.textAlign = 'center';
    ctx.fillStyle = NEON.yellow;
    ctx.fillText(`HI ${pad(Math.max(hiScore, inventory.score), 6)}`, CENTER, 2);
    ctx.textAlign = 'right';
    ctx.fillStyle = NEON.cyan;
    ctx.fillText(world.bonus ? 'BONUS' : `L${pad(level, 2)}`, WORLD_WIDTH - 4, 2);

    for (let i = 0; i < inventory.phasors; i++) this.drawBolt(ctx, 5 + i * 5.5, 9.5);
    for (let i = 0; i < RULES.gemsPerBonus; i++) {
      // Centred under the high score.
      const x = CENTER + (i - (RULES.gemsPerBonus - 1) / 2) * 7;
      drawGem(ctx, x, 12.5, 2.8, i < inventory.gems);
    }
    const icon = this.sprites.get('shipIcon', 0, PLAYER_COLORS);
    for (let i = 0; i < inventory.spareShips; i++) {
      drawSprite(ctx, icon, WORLD_WIDTH - 8 - i * 8.5, 12.5, scale);
    }
  }

  private drawBolt(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    ctx.fillStyle = NEON.yellow;
    ctx.beginPath();
    ctx.moveTo(x + 2.5, y);
    ctx.lineTo(x, y + 3.6);
    ctx.lineTo(x + 1.8, y + 3.6);
    ctx.lineTo(x + 0.8, y + 6.5);
    ctx.lineTo(x + 4.2, y + 2.4);
    ctx.lineTo(x + 2.3, y + 2.4);
    ctx.lineTo(x + 3.8, y);
    ctx.closePath();
    ctx.fill();
  }

  /** Drawn apart from the rest, as part of the scenery. */
  drawFrame(ctx: CanvasRenderingContext2D): void {
    const w = FIELD.right - FIELD.left;
    const h = FIELD.bottom - FIELD.top;
    ctx.strokeStyle = 'rgba(91, 134, 255, 0.35)';
    ctx.lineWidth = 3;
    ctx.strokeRect(FIELD.left - 1, FIELD.top + 0.5, w + 2, h + 0.5);
    ctx.strokeStyle = NEON.blue;
    ctx.lineWidth = 1;
    ctx.strokeRect(FIELD.left - 1, FIELD.top + 0.5, w + 2, h + 0.5);
  }

  private drawMeters(ctx: CanvasRenderingContext2D, world: World): void {
    const def = world.def;
    if (world.phase !== 'playing') return;
    if (def.kind === 'survival') {
      this.meter(ctx, world.survivalLeft / def.seconds, NEON.green);
    } else if (world.warp) {
      this.meter(ctx, Math.min(1, world.warp.distance / world.warp.track.length), NEON.cyan);
    } else if (def.kind === 'trench' && world.survivalLeft > 0) {
      this.meter(ctx, 1 - world.survivalLeft / def.seconds, NEON.cyan);
    } else if (def.kind === 'boss' || def.kind === 'trench') {
      const boss = world.enemies.find((e) => e.species === def.species);
      if (boss) this.meter(ctx, boss.hp / SPECIES[def.species].hp, NEON.red);
    }
  }

  private meter(ctx: CanvasRenderingContext2D, ratio: number, color: string): void {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.fillRect(40, 20, WORLD_WIDTH - 80, 3);
    ctx.fillStyle = color;
    ctx.fillRect(40, 20, (WORLD_WIDTH - 80) * Math.max(0, ratio), 3);
  }

  private drawAnnouncement(ctx: CanvasRenderingContext2D, world: World): void {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const line = (text: string, y: number, size: number, color: string): void => {
      ctx.font = font(size);
      ctx.fillStyle = '#000000';
      ctx.fillText(text, CENTER + 0.7, y + 0.7);
      ctx.fillStyle = color;
      ctx.fillText(text, CENTER, y);
    };
    const { phase, phaseTime, level } = world;
    const def = world.def;

    if (phase === 'intro' && phaseTime < TIMING.intro - 0.2) {
      if (world.bonus) {
        // Stacked from the bottom up, with "BONUS" much bigger than the other word.
        let y = 157;
        for (const word of this.t('hud.bonus').split(' ').reverse()) {
          const size = word === 'BONUS' ? 22 : 10;
          line(word, y - size / 2, size, NEON.yellow);
          y -= size + 5;
        }
      } else {
        line(this.t('hud.level', { n: level }), 148, 10, NEON.yellow);
      }
      if (def.kind === 'warp') {
        line(this.t('hud.warp'), 164, 8, NEON.cyan);
        line(this.t('hud.warpHint'), 178, 5, NEON.white);
      } else {
        line(SPECIES[def.species].name, 164, 7, NEON.magenta);
        if (def.kind === 'survival') line(this.t('hud.survive'), 178, 6, NEON.green);
        if (world.bonus) line(this.t('hud.bonusHint'), 178, 6, NEON.green);
        if (def.kind === 'boss') line(this.t('hud.boss'), 178, 6, NEON.red);
        if (def.kind === 'trench') line(this.t('hud.trenchHint'), 190, 6, NEON.red);
        if (def.kind === 'life') line(this.t('hud.lifeHint'), 190, 6, NEON.red);
      }
      if (level === 1 && this.touch) line(this.t('hud.drag'), 206, 5, NEON.cyan);
    } else if (phase === 'clear') {
      const { shots, hits } = world.levelStats;
      const title = world.bonus ? 'hud.bonusClear' : 'hud.clear';
      line(this.t(def.kind === 'warp' ? 'hud.warpClear' : title), 110, 8, NEON.green);
      if (def.kind !== 'warp') {
        line(SPECIES[def.species].name, 96, 7, NEON.magenta);
        const percent = shots === 0 ? 0 : Math.round((hits / shots) * 100);
        line(this.t('hud.shots', { n: shots }), 130, 6, NEON.white);
        line(this.t('hud.hits', { n: hits }), 142, 6, NEON.white);
        line(this.t('hud.percent', { n: percent }), 154, 6, NEON.yellow);
      }
    } else if (phase === 'dying') {
      line(
        this.t(world.bonus && !world.lastShipLost ? 'hud.bonusOver' : 'hud.gameOver'),
        128,
        12,
        NEON.red,
      );
    }
  }
}
