import { describe, expect, it } from 'vitest';
import {
  FIELD,
  LIFE,
  OBSTACLE,
  PLAYER,
  RULES,
  TIMING,
  TOTAL_LEVELS,
  TRENCH,
  WEAPONS,
  WORLD_WIDTH,
} from '../../src/game/constants';
import { TRIBUTES } from '../../src/game/levels';
import { nextGeneration, seedColony } from '../../src/game/life';
import { SPECIES } from '../../src/game/species';
import type { Enemy, InputFrame } from '../../src/game/types';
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

  it('releases broodlings from the Overlord', () => {
    const world = new World({ seed: 1, invulnerable: true });
    world.newGame(TOTAL_LEVELS);
    const released = runUntil(world, () => world.enemies.length > 1, undefined, 30);
    expect(released).toBe(true);
    expect(world.enemies.map((e) => e.species)).toEqual(['overlord', 'broodlings']);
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

  it('loses the collected gems when the ship is destroyed', () => {
    const world = playing();
    world.inventory.gems = 4;
    world.update(STEP, { ...idle, selfDestruct: true });
    expect(world.inventory.gems).toBe(0);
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

  it('awards an extra ship, but no phasor, every bonus threshold', () => {
    const world = playing();
    const { spareShips, phasors } = world.inventory;
    expect(world.inventory.addScore(RULES.bonusEvery * 2)).toEqual({ ships: 2, converted: 0 });
    expect(world.inventory.spareShips).toBe(spareShips + 2);
    expect(world.inventory.phasors).toBe(phasors);
  });

  it('awards the first extra ship at 8000 points', () => {
    const world = playing();
    expect(world.inventory.addScore(7_999)).toEqual({ ships: 0, converted: 0 });
    expect(world.inventory.addScore(1)).toEqual({ ships: 1, converted: 0 });
  });

  it('turns a ship earned with a full fleet into points', () => {
    const world = playing();
    world.inventory.spareShips = RULES.maxSpareShips;
    expect(world.inventory.addScore(RULES.bonusEvery)).toEqual({ ships: 0, converted: 1 });
    expect(world.inventory.spareShips).toBe(RULES.maxSpareShips);
    expect(world.inventory.score).toBe(RULES.bonusEvery + RULES.fullShipBonus);
  });

  it('turns a phasor charge earned with a full stock into points', () => {
    const world = playing();
    world.inventory.phasors = RULES.maxPhasors;
    world.startLevel(2);
    expect(world.inventory.phasors).toBe(RULES.maxPhasors);
    expect(world.inventory.score).toBe(RULES.fullPhasorBonus);
    expect(world.drainEvents()).toContainEqual({
      type: 'phasorsFull',
      points: RULES.fullPhasorBonus,
    });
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

  const clearLevel = (world: World): void => {
    world.enemies.length = 0;
    const { level, bonus } = world;
    const advanced = runUntil(
      world,
      () => world.level !== level || world.bonus !== bonus,
      () => {
        world.enemies.length = 0;
        return idle;
      },
    );
    expect(advanced, `failed to clear ${world.def.kind} level`).toBe(true);
    expect(runUntil(world, () => world.phase === 'playing')).toBe(true);
  };

  /** Keeps the ship under the falling gem until it is caught. */
  const catchGem = (world: World): boolean => {
    const { gems } = world.inventory;
    return runUntil(
      world,
      () => world.inventory.gems > gems,
      () => {
        if (world.gem) world.player.x = world.gem.x;
        return idle;
      },
      30,
    );
  };

  it('drops one gem per level, and loses it if not caught', () => {
    const world = new World({ seed: 5, invulnerable: true });
    world.newGame();
    runUntil(world, () => world.gem !== null);
    world.player.x = world.gem!.x < 96 ? 180 : 10;
    runUntil(world, () => world.gem === null);
    for (let i = 0; i < 600; i++) world.update(STEP, idle);
    expect(world.gem).toBeNull();
    expect(world.inventory.gems).toBe(0);
  });

  it('still drops the gem when the level is cleared early, and waits for it', () => {
    const world = playing();
    world.enemies.length = 0;
    world.update(STEP, idle);
    expect(world.phase).toBe('clear');
    for (let t = 0; t < TIMING.clear + 0.1; t += STEP) world.update(STEP, idle);
    expect({ level: world.level, phase: world.phase }).toEqual({ level: 1, phase: 'clear' });
    expect(catchGem(world)).toBe(true);
    expect({ level: world.level, gems: world.inventory.gems }).toEqual({ level: 2, gems: 1 });
  });

  it('drops no gem in warp tunnels or bonus levels', () => {
    const world = new World({ seed: 5, invulnerable: true });
    const noGem = (): boolean =>
      !runUntil(
        world,
        () => world.gem !== null,
        () => idle,
        10,
      );
    world.newGame(8);
    expect(noGem()).toBe(true);
    world.startLevel(8, TRIBUTES[0]);
    expect(noGem()).toBe(true);
  });

  it('plays a tribute level every 5 gems without numbering it', () => {
    const world = new World({ seed: 2, invulnerable: true });
    world.newGame();
    runUntil(world, () => world.phase === 'playing');
    for (const turn of [0, 1]) {
      world.inventory.gems = RULES.gemsPerBonus - 1;
      expect(catchGem(world)).toBe(true);
      const { level } = world;
      clearLevel(world);
      expect({ turn, level: world.level, bonus: world.bonus }).toEqual({
        turn,
        level,
        bonus: true,
      });
      expect(TRIBUTES).toContain(world.def);
      expect(world.inventory.gems).toBe(0);
      clearLevel(world);
      expect({ level: world.level, bonus: world.bonus }).toEqual({
        level: level + 1,
        bonus: false,
      });
    }
  });

  it('can start from any bonus level, then goes on with the game', () => {
    TRIBUTES.forEach((tribute, i) => {
      const world = new World({ seed: 1 });
      world.newGame(1, i);
      expect({ bonus: world.bonus, def: world.def }).toEqual({ bonus: true, def: tribute });
      runUntil(world, () => world.phase === 'playing');
      world.update(STEP, { ...idle, selfDestruct: true });
      runUntil(world, () => !world.bonus);
      expect({ level: world.level, bonus: world.bonus }).toEqual({ level: 2, bonus: false });
    });
  });

  it('picks the bonus level at random', () => {
    const picked = new Set(
      Array.from({ length: 40 }, (_, seed) => {
        const world = new World({ seed, invulnerable: true });
        world.newGame();
        runUntil(world, () => world.phase === 'playing');
        world.inventory.gems = RULES.gemsPerBonus;
        clearLevel(world);
        return world.def;
      }),
    );
    expect(picked).toEqual(new Set(TRIBUTES));
  });

  it.each([
    ['level', null],
    ['bonus level', 0],
  ])('ends a fully armed wizard run after its %s', (_, bonus) => {
    const world = new World({ seed: 1, invulnerable: true });
    world.newGame(3, bonus, true);
    expect(world.inventory.spareShips).toBe(RULES.maxSpareShips);
    expect(world.inventory.phasors).toBe(RULES.maxPhasors);

    runUntil(world, () => world.phase === 'playing');
    world.enemies.length = 0;
    const events: string[] = [];
    for (let i = 0; i < 1200; i++) {
      world.update(STEP, idle);
      events.push(...world.drainEvents().map((e) => e.type));
    }
    expect(events.filter((type) => type === 'wizardDone')).toHaveLength(1);
    expect(events).not.toContain('levelStart');
    expect(world.phase).toBe('over');
  });

  it('ends a wizard run, without a game over, when the last ship is lost', () => {
    const world = new World({ seed: 1 });
    world.newGame(1, null, true);
    runUntil(world, () => world.phase === 'playing');
    world.inventory.spareShips = 0;
    world.update(STEP, { ...idle, selfDestruct: true });
    const events: string[] = [];
    for (let i = 0; i < 200; i++) {
      world.update(STEP, idle);
      events.push(...world.drainEvents().map((e) => e.type));
    }
    expect(events).toContain('wizardDone');
    expect(events).not.toContain('gameOver');
  });

  it('splits the asteroids of the tribute twice before they are gone', () => {
    const world = new World({ seed: 1, invulnerable: true });
    const asteroids = TRIBUTES.findIndex((d) => 'species' in d && d.species === 'boulders');
    world.newGame(1, asteroids);
    runUntil(world, () => world.phase === 'playing');
    const large = world.enemies.length;
    const destroyed: Record<string, number> = {};
    while (world.enemies.length > 0) {
      const before = [...world.enemies];
      world.inventory.phasors = 1;
      // Keep the target in sight of the phasor.
      before[0]!.x = 96;
      before[0]!.y = 100;
      world.update(STEP, { ...idle, phasor: true });
      world.freeze = 0;
      for (const { species } of before.filter((e) => !world.enemies.includes(e))) {
        destroyed[species] = (destroyed[species] ?? 0) + 1;
      }
    }
    expect(destroyed).toEqual({ boulders: large, rocks: large * 2, pebbles: large * 4 });
  });

  const startPang = (): World => {
    const world = new World({ seed: 1, invulnerable: true });
    const pang = TRIBUTES.findIndex((d) => 'species' in d && d.species === 'bubbles');
    world.newGame(1, pang);
    runUntil(world, () => world.phase === 'playing');
    return world;
  };

  it('hangs the Pang balls on screen before the level starts, out of reach of the guns', () => {
    const world = new World({ seed: 1, invulnerable: true });
    world.newGame(
      1,
      TRIBUTES.findIndex((d) => 'species' in d && d.species === 'bubbles'),
    );
    const places = (): number[][] => world.enemies.map((e) => [e.x, e.y]);
    const start = places();
    expect(start).toHaveLength(4);
    for (const e of world.enemies) {
      expect(e.x - e.halfW).toBeGreaterThan(FIELD.left);
      expect(e.x + e.halfW).toBeLessThan(FIELD.right);
      expect(e.y - e.halfH).toBeGreaterThan(FIELD.top);
    }
    while (world.phase === 'intro') {
      expect(places()).toEqual(start);
      world.update(STEP, { ...idle, fire: true, phasor: true });
    }
    expect(world.inventory.phasors).toBe(RULES.startingPhasors);
  });

  it('bounces the Pang balls off the floor, always to the same height', () => {
    const world = startPang();
    const ball = world.enemies[0]!;
    const peaks: number[] = [];
    let lowest = 0;
    let rising = false;
    for (let i = 0; i < 900; i++) {
      const before = ball.y;
      world.update(STEP, idle);
      lowest = Math.max(lowest, ball.y);
      if (rising && ball.y > before) peaks.push(before);
      rising = ball.y < before;
    }
    expect(lowest).toBe(FIELD.bottom - ball.halfH);
    expect(peaks.length).toBeGreaterThan(2);
    expect(Math.max(...peaks) - Math.min(...peaks)).toBeLessThan(3);
  });

  it('splits a Pang ball into two smaller ones flying apart, of the same colour', () => {
    const world = startPang();
    const ball = world.enemies[0]!;
    world.enemies = [ball];
    ball.x = 96;
    ball.y = 100;
    world.update(STEP, { ...idle, phasor: true });
    const [left, right] = world.enemies;
    expect(world.enemies.map((e) => e.species)).toEqual(['bubblets', 'bubblets']);
    expect([left!.palette, right!.palette]).toEqual([ball.palette, ball.palette]);
    expect(left!.vx).toBeLessThan(0);
    expect(right!.vx).toBeGreaterThan(0);
    expect(Math.max(left!.vy, right!.vy)).toBeLessThan(0);
  });

  it('walks the centipede row by row, unlike the vipers', () => {
    const world = new World({ seed: 1, invulnerable: true });
    const centipede = TRIBUTES.findIndex((d) => 'species' in d && d.species === 'centipede');
    world.newGame(1, centipede);
    runUntil(world, () => world.phase === 'playing');
    const head = world.enemies[0]!;
    const rows = new Set<number>();
    for (let i = 0; i < 600; i++) {
      world.update(STEP, idle);
      rows.add(Math.round(head.y));
    }
    // Ten seconds cover a few runs, each on its own row.
    expect([27, 39, 51, 63].every((y) => rows.has(y))).toBe(true);
  });

  const startCentipede = (): World => {
    const world = new World({ seed: 1, invulnerable: true });
    const centipede = TRIBUTES.findIndex((d) => 'species' in d && d.species === 'centipede');
    world.newGame(1, centipede);
    runUntil(world, () => world.phase === 'playing');
    return world;
  };

  it('stops shots with the mushrooms of the centipede until they are shot down', () => {
    const world = startCentipede();
    expect(world.obstacles).toHaveLength(24);
    const target = { x: 96, y: 189, hp: OBSTACLE.hp };
    world.obstacles = [target];
    world.enemies = world.enemies.slice(-1);
    world.player.x = target.x;
    runUntil(
      world,
      () => world.obstacles.length === 0,
      () => ({ ...idle, fire: true }),
      5,
    );
    expect(world.obstacles).toEqual([]);
    expect(target.hp).toBe(0);
    expect(world.levelStats.hits).toBe(0);
  });

  it('rolls centipede segments down at the ship, which then rejoin the chain', () => {
    const world = startCentipede();
    let rolling: Enemy | undefined;
    runUntil(world, () => {
      rolling = world.enemies.find((e) => e.mode === 'attacking');
      return rolling !== undefined;
    });
    const start = rolling!.y;
    expect(runUntil(world, () => rolling!.mode === 'returning', undefined, 10)).toBe(true);
    expect(start).toBeLessThan(world.player.y);
    expect(runUntil(world, () => rolling!.mode === 'formation', undefined, 10)).toBe(true);
  });

  it('plays no tribute after a warp without enough gems', () => {
    const world = new World({ seed: 2, invulnerable: true });
    world.newGame(8);
    runUntil(
      world,
      () => world.level === 9 || world.bonus,
      () => botInput(world),
    );
    expect({ level: world.level, bonus: world.bonus }).toEqual({ level: 9, bonus: false });
  });

  it.each(TRIBUTES.map((def, i) => [i, def] as const))(
    'costs no ship when tribute %i is lost, and moves on',
    (_, def) => {
      // A warp level, and never the last level of the game, however many tributes there are.
      const level = 8;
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

  it('goes on with the game when a bonus level is lost with no spare ship', () => {
    const world = new World({ seed: 1 });
    world.newGame(1, 0);
    runUntil(world, () => world.phase === 'playing');
    world.inventory.spareShips = 0;
    world.update(STEP, { ...idle, selfDestruct: true });
    runUntil(world, () => !world.bonus);
    expect({ level: world.level, phase: world.phase }).toEqual({ level: 2, phase: 'intro' });
  });

  it.each(TRIBUTES.map((def, i) => [i, def] as const))('rewards clearing tribute %i', (_, def) => {
    const world = new World({ seed: 4, invulnerable: true });
    world.newGame(8);
    world.startLevel(8, def);
    const cleared = runUntil(
      world,
      () => world.phase === 'clear',
      () => {
        if (def.kind !== 'formation' || def.species !== 'ghosts') return botInput(world);
        world.inventory.phasors = RULES.maxPhasors;
        return { ...idle, phasor: true };
      },
    );
    expect(cleared).toBe(true);
    expect(world.inventory.score).toBeGreaterThan(RULES.tributeClearBonus);
  });
});

describe('trench bonus level', () => {
  const trench = (): World => {
    const world = new World({ seed: 1, invulnerable: true });
    world.newGame(
      1,
      TRIBUTES.findIndex((def) => def.kind === 'trench'),
    );
    runUntil(world, () => world.phase === 'playing');
    return world;
  };

  it('keeps three pursuers behind the ship, firing at it from there', () => {
    const world = trench();
    const margin = TRENCH.wall + PLAYER.width / 2;
    let shotFromBehind = false;
    for (let i = 0; i < 600; i++) {
      // Weave all over the trench.
      const moveX = Math.floor(i / 90) % 2 === 0 ? -1 : 1;
      const moveY = Math.floor(i / 120) % 2 === 0 ? -1 : 1;
      world.update(STEP, { ...idle, moveX, moveY });
      const { x, y } = world.player;
      expect(x).toBeGreaterThanOrEqual(FIELD.left + margin);
      expect(x).toBeLessThanOrEqual(FIELD.right - margin);
      expect(y).toBeLessThanOrEqual(TRENCH.lowest);
      const pursuers = world.enemies.filter((e) => e.species === 'interceptors');
      expect(pursuers).toHaveLength(3);
      for (const pursuer of pursuers) expect(pursuer.y).toBeGreaterThan(y);
      shotFromBehind ||= world.enemyShots.some((s) => s.vx === 0 && s.vy < 0 && s.y > y);
    }
    expect(shotFromBehind).toBe(true);
  });

  it('keeps the pursuers in a wedge within the lower third of the field', () => {
    const world = trench();
    const pursuers = (): Enemy[] => world.enemies.filter((e) => e.species === 'interceptors');
    const [left, middle, right] = pursuers();
    expect(left!.y).toBe(right!.y);
    expect(middle!.y).toBe(left!.y - TRENCH.lead);

    // Fly all the way up and stay there.
    for (let i = 0; i < 900; i++) {
      world.update(STEP, { ...idle, moveY: -1 });
      for (const e of pursuers()) {
        expect(e.y - e.halfH).toBeGreaterThanOrEqual(TRENCH.ceiling);
      }
    }
  });

  it('now and then sends one pursuer closer, then takes it back', () => {
    const world = trench();
    const attackers = (): Enemy[] => world.enemies.filter((e) => e.mode === 'attacking');
    const up = (): InputFrame => ({ ...idle, moveY: -1 });
    expect(runUntil(world, () => attackers().length > 0, up, 10)).toBe(true);
    expect(attackers()).toHaveLength(1);
    const [attacker] = attackers();

    expect(runUntil(world, () => attacker!.mode === 'returning', up, 5)).toBe(true);
    expect(attacker!.y).toBeLessThan(TRENCH.station - TRENCH.lead - 10);

    expect(runUntil(world, () => attacker!.mode === 'formation', up, 5)).toBe(true);
    const line = TRENCH.station - (attacker!.index === 1 ? TRENCH.lead : 0);
    expect(runUntil(world, () => Math.abs(attacker!.y - line) < 2, up, 1)).toBe(true);
  });

  it('replaces a destroyed pursuer shortly after', () => {
    const world = trench();
    const pursuers = (): Enemy[] => world.enemies.filter((e) => e.species === 'interceptors');
    world.inventory.phasors = 1;
    world.enemies = pursuers();
    world.update(STEP, { ...idle, phasor: true });
    expect(pursuers()).toHaveLength(2);

    for (let t = 0; t < TRENCH.replaceAfter - 0.1; t += STEP) world.update(STEP, idle);
    expect(pursuers()).toHaveLength(2);
    expect(runUntil(world, () => pursuers().length === 3, undefined, 0.5)).toBe(true);
    expect(new Set(pursuers().map((e) => e.index))).toEqual(new Set([0, 1, 2]));

    // It comes up from below the field and takes its place in the wedge.
    const replacement = pursuers().at(-1)!;
    expect(replacement.y).toBeGreaterThan(FIELD.bottom);
    expect(runUntil(world, () => replacement.mode === 'formation', undefined, 3)).toBe(true);
    expect(replacement.y).toBeLessThan(FIELD.bottom);
  });

  it('fires at the ship from turrets on both sides', () => {
    const world = trench();
    const sides = new Set<number>();
    let shotFromSide = false;
    const seen = runUntil(
      world,
      () => {
        for (const e of world.enemies) {
          if (e.species === 'turrets') sides.add(Math.sign(e.x - WORLD_WIDTH / 2));
        }
        shotFromSide ||= world.enemyShots.some((s) => s.vx !== 0);
        return sides.size === 2 && shotFromSide;
      },
      () => idle,
      20,
    );
    expect(seen).toBe(true);
  });

  it('is passed only by destroying the reactor at the end', () => {
    const world = trench();
    for (let t = 0; t < 40; t += STEP) world.update(STEP, idle);
    expect(world.phase).toBe('playing');
    const reactor = world.enemies.find((e) => e.species === 'reactor')!;
    expect(reactor).toMatchObject({ y: FIELD.top + 24, hp: SPECIES.reactor.hp });
    // The trench is over, so the scenery stands still.
    const distance = world.trench!.distance;
    world.update(STEP, idle);
    expect(world.trench!.distance).toBe(distance);

    // The phasor only dents it.
    const pursuers = world.enemies.filter((e) => e !== reactor);
    world.enemies = [reactor];
    world.inventory.phasors = 1;
    world.update(STEP, { ...idle, phasor: true });
    expect(reactor.hp).toBe(SPECIES.reactor.hp - WEAPONS.phasorBossDamage);

    world.enemies.push(...pursuers);
    const cleared = runUntil(
      world,
      () => world.phase === 'clear',
      () => botInput(world),
      20,
    );
    expect(cleared).toBe(true);
    expect(world.enemies).toHaveLength(0);
  });
});

describe('game of life bonus level', () => {
  const at = (column: number, row: number): number => row * LIFE.columns + column;

  const colony = (): World => {
    const world = new World({ seed: 1, invulnerable: true });
    world.newGame(
      1,
      TRIBUTES.findIndex((def) => def.kind === 'life'),
    );
    runUntil(world, () => world.phase === 'playing');
    return world;
  };

  const cells = (world: World): Set<number> => new Set(world.enemies.map((e) => e.index));

  it('follows the rules of Conway, without wrapping around the edges', () => {
    const across = new Set([at(4, 5), at(5, 5), at(6, 5)]);
    const down = new Set([at(5, 4), at(5, 5), at(5, 6)]);
    expect(nextGeneration(across)).toEqual(down);
    expect(nextGeneration(down)).toEqual(across);
    const edge = new Set([at(0, 4), at(0, 5), at(0, 6)]);
    expect(nextGeneration(edge)).toEqual(new Set([at(0, 5), at(1, 5)]));
  });

  it('moves on to the next generation at a steady pace', () => {
    const world = colony();
    expect(cells(world)).toEqual(new Set(seedColony()));
    for (let t = 0; t < LIFE.generation + STEP; t += STEP) world.update(STEP, idle);
    expect(cells(world)).toEqual(nextGeneration(new Set(seedColony())));
  });

  it('never dies out by itself', () => {
    const world = colony();
    for (let t = 0; t < 120; t += STEP) world.update(STEP, idle);
    expect(world.phase).toBe('playing');
    expect(world.enemies.length).toBeGreaterThan(0);
  });
});
