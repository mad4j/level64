import { describe, expect, it } from 'vitest';
import { PLAYER, RULES, TOTAL_ROUNDS } from '../../src/game/constants';
import { World } from '../../src/game/world';
import { botInput, idle, runUntil, STEP } from './helpers';

const playing = (seed = 1, round = 1): World => {
  const world = new World({ seed });
  world.newGame(round);
  runUntil(world, () => world.phase === 'playing');
  return world;
};

describe('World', () => {
  it('can be completed from round 1 to the Overlord', () => {
    const world = new World({ seed: 7, invulnerable: true });
    world.newGame();
    const visited = new Set<number>();
    const won = runUntil(
      world,
      () => {
        visited.add(world.round);
        return world.phase === 'victory';
      },
      () => botInput(world),
      60 * 60,
    );
    expect({ won, round: world.round }).toEqual({ won: true, round: TOTAL_ROUNDS });
    expect(visited.size).toBe(TOTAL_ROUNDS);
  });

  it('ends the game once every ship is lost', () => {
    const world = playing();
    const destroy = (): void => {
      world.update(STEP, { ...idle, selfDestruct: true });
    };
    for (let ship = 0; ship <= RULES.startingSpareShips; ship++) {
      runUntil(world, () => world.player.regen === 0);
      destroy();
    }
    expect(world.player.alive).toBe(false);
    const events: string[] = [];
    for (let i = 0; i < 200; i++) {
      world.update(STEP, idle);
      events.push(...world.drainEvents().map((e) => e.type));
    }
    expect(events.filter((type) => type === 'gameOver')).toHaveLength(1);
    expect(world.phase).toBe('over');
  });

  it('resets phasor charges and keeps the ship on its lane while regenerating', () => {
    const world = playing();
    world.inventory.phasors = 5;
    world.update(STEP, { ...idle, selfDestruct: true });
    expect(world.inventory.phasors).toBe(RULES.startingPhasors);
    expect(world.inventory.spareShips).toBe(RULES.startingSpareShips - 1);

    const { x, y } = world.player;
    world.update(STEP, { ...idle, moveX: 1, moveY: -1, fire: true });
    expect(world.player.x).toBeGreaterThan(x);
    expect(world.player.y).toBe(y);
    expect(world.playerShots).toHaveLength(0);
  });

  it('spends a phasor charge to vaporise one enemy', () => {
    const world = playing();
    const before = world.enemies.length;
    world.update(STEP, { ...idle, phasor: true });
    expect(world.enemies).toHaveLength(before - 1);
    expect(world.inventory.phasors).toBe(0);
    expect(world.freeze).toBeGreaterThan(0);

    world.freeze = 0;
    world.drainEvents();
    world.update(STEP, { ...idle, phasor: true });
    expect(world.drainEvents().map((e) => e.type)).toContain('noPhasor');
    expect(world.enemies).toHaveLength(before - 1);
  });

  it('does not count shots once the round is cleared', () => {
    const world = playing();
    world.enemies.length = 0;
    world.update(STEP, idle);
    const { shots } = world.totalStats;
    for (let i = 0; i < 60; i++) world.update(STEP, { ...idle, fire: true });
    expect(world.phase).toBe('clear');
    expect(world.totalStats.shots).toBe(shots);
  });

  it('awards an extra ship and phasor every bonus threshold', () => {
    const world = playing();
    const { spareShips, phasors } = world.inventory;
    expect(world.inventory.addScore(RULES.bonusEvery * 2)).toBe(2);
    expect(world.inventory.spareShips).toBe(spareShips + 2);
    expect(world.inventory.phasors).toBe(phasors + 2);
  });

  it('never lets the ship leave the playfield', () => {
    const world = playing();
    world.update(STEP, { ...idle, dragX: -10_000, dragY: 10_000 });
    expect(world.player.x).toBeGreaterThanOrEqual(PLAYER.width / 2);
    expect(world.player.y).toBeLessThan(256);
  });

  it('keeps survival waves alive until the timer runs out', () => {
    const world = playing(3, 7);
    const population = world.enemies.length;
    world.inventory.phasors = 1;
    world.enemies[0]!.y = 100;
    world.update(STEP, { ...idle, phasor: true });
    expect(world.enemies).toHaveLength(population);
    expect(world.inventory.score).toBeGreaterThan(0);
  });
});
