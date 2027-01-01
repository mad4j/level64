import type { World } from '../../src/game/world';
import type { InputFrame } from '../../src/game/types';
import { warpCenterAt } from '../../src/game/warp';

export const STEP = 1 / 60;

export const idle: InputFrame = {
  moveX: 0,
  moveY: 0,
  dragX: 0,
  dragY: 0,
  fire: false,
  phasor: false,
  selfDestruct: false,
};

/** A naive autopilot: follows the tunnel in warps, otherwise chases and shoots. */
export function botInput(world: World): InputFrame {
  const { player, warp } = world;
  if (warp) {
    const target = warpCenterAt(warp.track, warp.distance + 5);
    const offset = target - player.x;
    return { ...idle, moveX: Math.abs(offset) < 1 ? 0 : Math.sign(offset) };
  }
  const targets = world.enemies.filter((e) => e.visible && e.y > 20 && e.y < player.y);
  const [target] = targets.sort((a, b) => Math.abs(a.x - player.x) - Math.abs(b.x - player.x));
  const offset = target ? target.x - player.x : 0;
  return { ...idle, moveX: Math.abs(offset) < 2 ? 0 : Math.sign(offset), fire: true };
}

/** Steps the world until `done` returns true. Returns false on timeout. */
export function runUntil(
  world: World,
  done: () => boolean,
  input: () => InputFrame = () => idle,
  maxSeconds = 600,
): boolean {
  for (let i = 0; i < maxSeconds / STEP; i++) {
    if (done()) return true;
    world.update(STEP, input());
    world.drainEvents();
  }
  return done();
}
