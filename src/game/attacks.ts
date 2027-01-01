import type { Rng } from '../engine/rng';
import { FIELD } from './constants';
import type { AttackId, Enemy, Projectile } from './types';

export interface AttackPlan {
  bullets: Projectile[];
  /** Enemy that should keep firing for a few more shots. */
  burst?: { enemyId: number; remaining: number };
}

const shot = (x: number, y: number, vx: number, vy: number): Projectile => ({
  x,
  y,
  vx,
  vy,
  ttl: 10,
});

/** Bullet leaving `from` towards a target at the given speed. */
export function aimedShot(from: Enemy, tx: number, ty: number, speed: number): Projectile {
  const dx = tx - from.x;
  const dy = ty - from.y;
  const length = Math.hypot(dx, dy) || 1;
  return shot(from.x, from.y + from.halfH, (dx / length) * speed, (dy / length) * speed);
}

const angled = (e: Enemy, angle: number, speed: number): Projectile =>
  shot(e.x, e.y + e.halfH, Math.sin(angle) * speed, Math.cos(angle) * speed);

/** Only enemies that are on screen and above the player may open fire. */
export function canShoot(e: Enemy, playerY: number): boolean {
  return (
    e.visible && e.y > FIELD.top && e.y < playerY - 24 && e.x > FIELD.left && e.x < FIELD.right
  );
}

export function planAttack(
  attack: AttackId,
  enemies: readonly Enemy[],
  player: { x: number; y: number },
  speed: number,
  rng: Rng,
  volley: number,
): AttackPlan {
  const ready = enemies.filter((e) => canShoot(e, player.y));
  if (attack === 'none' || ready.length === 0) return { bullets: [] };
  const shooter = rng.pick(ready);

  switch (attack) {
    case 'drop': {
      const above = ready.find((e) => Math.abs(e.x - player.x) < 9);
      if (above) return { bullets: [angled(above, 0, speed)] };
      return { bullets: rng.chance(0.4) ? [angled(shooter, 0, speed)] : [] };
    }
    case 'random':
      return { bullets: [angled(shooter, 0, speed)] };
    case 'diagonal': {
      const dx = player.x - shooter.x;
      const angle = Math.abs(dx) < 12 ? 0 : Math.sign(dx) * (Math.PI / 5);
      return { bullets: [angled(shooter, angle, speed)] };
    }
    case 'aimed':
      return { bullets: [aimedShot(shooter, player.x, player.y, speed)] };
    case 'spread':
      return { bullets: [-0.38, 0, 0.38].map((a) => angled(shooter, a, speed * 0.9)) };
    case 'burst':
      return {
        bullets: [angled(shooter, 0, speed * 1.15)],
        burst: { enemyId: shooter.id, remaining: 2 },
      };
    case 'ring':
      return {
        bullets: Array.from({ length: 6 }, (_, i) =>
          angled(shooter, (i / 6) * Math.PI * 2 + Math.PI / 6, speed * 0.75),
        ),
      };
    case 'boss': {
      const boss = enemies.find((e) => e.species === 'overlord');
      if (!boss) return { bullets: [] };
      if (volley % 3 === 2) {
        return {
          bullets: [aimedShot(boss, player.x, player.y, speed * 1.1)],
          burst: { enemyId: boss.id, remaining: 3 },
        };
      }
      const offset = volley % 2 === 0 ? 0 : 0.16;
      return {
        bullets: [-0.65, -0.32, 0, 0.32, 0.65].map((a) => angled(boss, a + offset, speed * 0.85)),
      };
    }
  }
}
