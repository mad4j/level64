import { describe, expect, it } from 'vitest';
import { PLAYER, RULES, TOTAL_LEVELS } from '../../src/game/constants';
import { tributeAfter, TRIBUTES } from '../../src/game/levels';
import { World } from '../../src/game/world';
import { botInput, idle, runUntil, STEP } from './helpers';

const playing = (seed = 1, level = 1): World => {
  const world = new World({ seed });
  world.newGame(level);
  runUntil(world, () => world.phase === 'playing');
  return world;
};

describe('World', () => {
  it('can be completed from level 1 to the Overlord', () => {
    const world = new World({ seed: 7, invulnerable: true });
    world.newGame();
    const visited = new Set<number>();
    const won = runUntil(
      world,
      () => {
        visited.add(world.level);
        return world.phase === 'victory';
      },
      () => botInput(world),
      60 * 60,
    );
    expect({ won, level: world.level }).toEqual({ won: true, level: TOTAL_LEVELS });
    expect(visited.size).toBe(TOTAL_LEVELS);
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

  it('does not count shots once the level is cleared', () => {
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
    const world = playing(3, 6);
    const population = world.enemies.length;
    world.inventory.phasors = 1;
    world.enemies[0]!.y = 100;
    world.update(STEP, { ...idle, phasor: true });
    expect(world.enemies).toHaveLength(population);
    expect(world.inventory.score).toBeGreaterThan(0);
  });

  it('plays a tribute level after a warp without numbering it', () => {
    const world = new World({ seed: 2, invulnerable: true });
    world.newGame(8);
    runUntil(
      world,
      () => world.bonus,
      () => botInput(world),
    );
    expect({ level: world.level, def: world.def }).toEqual({ level: 8, def: TRIBUTES[0] });
    runUntil(
      world,
      () => !world.bonus,
      () => botInput(world),
    );
    expect(world.level).toBe(9);
  });

  it.each(TRIBUTES.map((def, i) => [i, def] as const))(
    'costs no ship when tribute %i is lost, and moves on',
    (i, def) => {
      const level = (i + 1) * 8;
      const world = new World({ seed: 1 });
      world.newGame(level);
      world.startLevel(level, def);
      runUntil(world, () => world.phase === 'playing');
      const { spareShips, phasors } = world.inventory;

      world.update(STEP, { ...idle, selfDestruct: true });
      expect(world.player.alive).toBe(false);
      runUntil(world, () => !world.bonus);

      expect(world.level).toBe(level + 1);
      expect(world.inventory.spareShips).toBe(spareShips);
      expect(world.inventory.phasors).toBe(phasors + 1);
    },
  );

  it.each(TRIBUTES.map((def, i) => [i, def] as const))('rewards clearing tribute %i', (_, def) => {
    const world = new World({ seed: 4, invulnerable: true });
    world.newGame(8);
    world.startLevel(8, def);
    const cleared = runUntil(
      world,
      () => world.phase === 'clear',
      () => botInput(world),
    );
    expect(cleared).toBe(true);
    expect(world.inventory.score).toBeGreaterThan(RULES.tributeClearBonus);
  });

  it('schedules tributes after every warp, but not after the last level', () => {
    expect([8, 16, 24, 32, 40].map(tributeAfter)).toEqual([...TRIBUTES, TRIBUTES[0]]);
    expect([7, 9, TOTAL_LEVELS].map(tributeAfter)).toEqual([null, null, null]);
  });
});
