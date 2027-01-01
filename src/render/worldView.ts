import { expandRows, SPRITES } from '../content/sprites';
import { Rng } from '../engine/rng';
import { FIELD, GEM, PLAYER, TRENCH } from '../game/constants';
import { NEON, SPECIES } from '../game/species';
import type { World } from '../game/world';
import { warpCenterAt } from '../game/warp';
import type { SpriteCache, CachedSprite } from './spriteCache';

export const PLAYER_COLORS = ['#e8f4ff', NEON.cyan] as const;

/** Mushroom colours, by hits left. */
const OBSTACLE_COLORS = [
  [NEON.red, NEON.white],
  [NEON.yellow, NEON.white],
  [NEON.green, NEON.white],
] as const;
/** Radians per second of a centipede segment rolling down. */
const ROLL_SPIN = 12;

/** Random directions used to scatter the ship's pixels while it reassembles. */
const SHARDS = (() => {
  const rng = new Rng(13);
  return expandRows(SPRITES.player, 0).flatMap((row, y) =>
    Array.from(row).flatMap((char, x) =>
      char === '.'
        ? []
        : [{ x: x - 6, y: y - 4, angle: rng.range(0, Math.PI * 2), reach: rng.range(14, 46) }],
    ),
  );
})();

export function drawSprite(
  ctx: CanvasRenderingContext2D,
  sprite: CachedSprite,
  x: number,
  y: number,
  scale: number,
  zoom = 1,
): void {
  const w = sprite.w * zoom;
  const h = sprite.h * zoom;
  // Snap to device pixels to keep the pixel art crisp while it moves.
  const left = Math.round((x - w / 2) * scale) / scale;
  const top = Math.round((y - h / 2) * scale) / scale;
  ctx.drawImage(sprite.image, left, top, w, h);
}

/** A diamond, filled once collected (or while falling), outlined otherwise. */
export function drawGem(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  filled = true,
): void {
  ctx.beginPath();
  ctx.moveTo(x, y - size);
  ctx.lineTo(x + size, y);
  ctx.lineTo(x, y + size);
  ctx.lineTo(x - size, y);
  ctx.closePath();
  if (filled) {
    ctx.fillStyle = NEON.green;
    ctx.fill();
  }
  ctx.strokeStyle = filled ? NEON.white : NEON.green;
  ctx.lineWidth = 0.6;
  ctx.stroke();
}

export class WorldView {
  private time = 0;

  constructor(private readonly sprites: SpriteCache) {}

  update(dt: number): void {
    this.time += dt;
  }

  draw(ctx: CanvasRenderingContext2D, world: World, scale: number): void {
    ctx.save();
    ctx.beginPath();
    ctx.rect(FIELD.left, FIELD.top, FIELD.right - FIELD.left, FIELD.bottom - FIELD.top);
    ctx.clip();
    if (world.warp) this.drawTunnel(ctx, world);
    if (world.trench) this.drawTrench(ctx, world.trench.distance);
    this.drawObstacles(ctx, world, scale);
    this.drawEnemies(ctx, world, scale);
    this.drawProjectiles(ctx, world);
    if (world.gem) {
      const pulse = Math.sin(this.time * 8) * 0.5;
      drawGem(ctx, world.gem.x, world.gem.y, GEM.halfSize + pulse);
    }
    this.drawPlayer(ctx, world, scale);
    ctx.restore();
  }

  private drawObstacles(ctx: CanvasRenderingContext2D, world: World, scale: number): void {
    for (const { x, y, hp } of world.obstacles) {
      const sprite = this.sprites.get('toadstool', 0, OBSTACLE_COLORS[hp - 1]!);
      drawSprite(ctx, sprite, x, y, scale);
    }
  }

  private drawEnemies(ctx: CanvasRenderingContext2D, world: World, scale: number): void {
    for (const enemy of world.enemies) {
      if (!enemy.visible) continue;
      const species = SPECIES[enemy.species];
      const frame = (Math.floor(this.time * 4 + enemy.index * 0.35) % 2) as 0 | 1;
      const colors = species.palettes[enemy.palette]!;
      const sprite = this.sprites.get(species.sprite, frame, colors, enemy.flash > 0);
      if (species.movement === 'crawl' && enemy.mode === 'attacking') {
        ctx.save();
        ctx.translate(enemy.x, enemy.y);
        ctx.rotate(enemy.age * ROLL_SPIN * (Math.sign(enemy.vx) || 1));
        drawSprite(ctx, sprite, 0, 0, scale);
        ctx.restore();
        continue;
      }
      drawSprite(ctx, sprite, enemy.x, enemy.y, scale);
    }
  }

  private drawProjectiles(ctx: CanvasRenderingContext2D, world: World): void {
    ctx.globalCompositeOperation = 'lighter';
    for (const shot of world.playerShots) {
      ctx.fillStyle = 'rgba(46, 230, 255, 0.35)';
      ctx.fillRect(shot.x - 1.5, shot.y - 3, 3, 9);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(shot.x - 0.5, shot.y - 3, 1, 6);
    }
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 30);
    for (const shot of world.enemyShots) {
      ctx.fillStyle = 'rgba(255, 61, 242, 0.8)';
      ctx.beginPath();
      ctx.arc(shot.x, shot.y, 2.4 + pulse * 0.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = pulse > 0.5 ? '#ffffff' : NEON.yellow;
      ctx.fillRect(shot.x - 1.2, shot.y - 1.2, 2.4, 2.4);
    }
    ctx.fillStyle = NEON.orange;
    for (const piece of world.shrapnel) ctx.fillRect(piece.x - 1, piece.y - 1, 2, 2);
    ctx.globalCompositeOperation = 'source-over';
  }

  private drawPlayer(ctx: CanvasRenderingContext2D, world: World, scale: number): void {
    const p = world.player;
    if (!p.alive) return;

    if (p.regen > 0) {
      const spread = p.regen / PLAYER.regenSeconds;
      for (const shard of SHARDS) {
        const distance = shard.reach * spread * spread;
        ctx.fillStyle = spread > 0.35 ? NEON.cyan : '#e8f4ff';
        ctx.fillRect(
          p.x + shard.x + Math.cos(shard.angle) * distance - 0.5,
          p.y + shard.y + Math.sin(shard.angle) * distance - 0.5,
          1,
          1,
        );
      }
      return;
    }

    if (p.invulnerable > 0) {
      ctx.strokeStyle = NEON.cyan;
      ctx.lineWidth = 0.5;
      ctx.globalAlpha = 0.35 + 0.35 * Math.sin(this.time * 20);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Flickering engine exhaust.
    const flame = (world.warp ? 7 : 3) + Math.sin(this.time * 45) * 1.5;
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = 'rgba(255, 154, 61, 0.8)';
    ctx.fillRect(p.x - 1.5, p.y + 4, 3, flame);
    ctx.fillStyle = NEON.yellow;
    ctx.fillRect(p.x - 0.5, p.y + 4, 1, flame * 0.7);
    ctx.globalCompositeOperation = 'source-over';

    drawSprite(ctx, this.sprites.get('player', 0, PLAYER_COLORS), p.x, p.y, scale);
  }

  /** A rusty channel seen from above, with its walls along the sides. */
  private drawTrench(ctx: CanvasRenderingContext2D, distance: number): void {
    const { left, right, top, bottom } = FIELD;
    const { wall } = TRENCH;
    const height = bottom - top;
    const floor = right - left - wall * 2;

    ctx.fillStyle = '#160d08';
    ctx.fillRect(left, top, right - left, height);
    ctx.fillStyle = '#3a1f10';
    ctx.fillRect(left, top, wall, height);
    ctx.fillRect(right - wall, top, wall, height);

    // Seams between the plates, rushing past.
    ctx.strokeStyle = 'rgba(255, 154, 61, 0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let y = top + (distance % 24); y < bottom; y += 24) {
      ctx.moveTo(left, y);
      ctx.lineTo(right, y);
    }
    for (let i = 1; i < 4; i++) {
      const x = left + wall + (floor * i) / 4;
      ctx.moveTo(x, top);
      ctx.lineTo(x, bottom);
    }
    ctx.stroke();

    // A lit vent on some of the plates, moving down with them.
    ctx.fillStyle = 'rgba(255, 225, 77, 0.35)';
    for (let row = Math.floor(distance / 48); top + distance - row * 48 < bottom; row--) {
      const y = top + distance - row * 48;
      const plate = Math.abs(row * 7) % 4;
      ctx.fillRect(left + wall + (floor * (plate + 0.5)) / 4 - 4, y + 8, 8, 2);
    }

    ctx.fillStyle = NEON.orange;
    ctx.fillRect(left + wall - 1, top, 1, height);
    ctx.fillRect(right - wall, top, 1, height);
  }

  private drawTunnel(ctx: CanvasRenderingContext2D, world: World): void {
    const { track, distance } = world.warp!;
    const shipY = world.player.y;
    const samples: { y: number; left: number; right: number }[] = [];
    for (let y = FIELD.top; y <= FIELD.bottom + 3; y += 3) {
      const center = warpCenterAt(track, distance + shipY - y);
      samples.push({ y, left: center - track.halfWidth, right: center + track.halfWidth });
    }

    const wall = (edge: number, side: 'left' | 'right'): void => {
      ctx.beginPath();
      ctx.moveTo(edge, FIELD.top);
      for (const s of samples) ctx.lineTo(s[side], s.y);
      ctx.lineTo(edge, FIELD.bottom + 3);
      ctx.closePath();
      ctx.fillStyle = 'rgba(58, 8, 90, 0.92)';
      ctx.fill();
    };
    wall(FIELD.left, 'left');
    wall(FIELD.right, 'right');

    // Ribs rushing past on the walls give the sense of speed.
    const offset = distance % 20;
    ctx.strokeStyle = 'rgba(185, 107, 255, 0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let y = FIELD.top + offset; y < FIELD.bottom; y += 20) {
      const center = warpCenterAt(track, distance + shipY - y);
      ctx.moveTo(FIELD.left, y - 9);
      ctx.lineTo(center - track.halfWidth - 2, y);
      ctx.moveTo(FIELD.right, y - 9);
      ctx.lineTo(center + track.halfWidth + 2, y);
    }
    ctx.stroke();

    for (const side of ['left', 'right'] as const) {
      ctx.beginPath();
      for (const s of samples) ctx.lineTo(s[side], s.y);
      ctx.strokeStyle = 'rgba(46, 230, 255, 0.35)';
      ctx.lineWidth = 3.5;
      ctx.stroke();
      ctx.strokeStyle = NEON.cyan;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
}
