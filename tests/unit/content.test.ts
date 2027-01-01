import { describe, expect, it } from 'vitest';
import { expandRows, SPRITES, type SpriteId } from '../../src/content/sprites';
import { FIELD, TOTAL_LEVELS } from '../../src/game/constants';
import { formationSlots } from '../../src/game/formations';
import { Rng } from '../../src/engine/rng';
import { LEVELS, sectorStart } from '../../src/game/levels';
import { NEON, SPECIES } from '../../src/game/species';
import { luminance, soften } from '../../src/render/tone';
import { World } from '../../src/game/world';
import { botInput, runUntil } from './helpers';

describe('sprites', () => {
  it.each(Object.keys(SPRITES) as SpriteId[])('%s has rectangular frames of equal size', (id) => {
    const frames = [expandRows(SPRITES[id], 0), expandRows(SPRITES[id], 1)];
    const width = frames[0]![0]!.length;
    for (const frame of frames) {
      expect(frame).toHaveLength(frames[0]!.length);
      for (const row of frame) expect(row).toMatch(new RegExp(`^[.#+o-]{${width}}$`));
    }
  });
});

describe('level table', () => {
  it('has 64 levels with a warp every eighth one and a boss at the end', () => {
    expect(TOTAL_LEVELS).toBe(64);
    expect(LEVELS).toHaveLength(TOTAL_LEVELS);
    LEVELS.forEach((def, i) => {
      const level = i + 1;
      if (level === TOTAL_LEVELS) expect(def.kind).toBe('boss');
      else expect(def.kind === 'warp').toBe(level % 8 === 0);
    });
  });

  it('introduces a different enemy in every combat level', () => {
    const species = LEVELS.flatMap((def) => (def.kind === 'warp' ? [] : [def.species]));
    expect(new Set(species).size).toBe(species.length);
    for (const id of species) expect(SPECIES[id]).toBeDefined();
  });

  it('places every formation inside the playfield', () => {
    for (const def of LEVELS) {
      if (def.kind !== 'formation') continue;
      const slots = formationSlots(def.formation, def.count, new Rng(5));
      expect(slots).toHaveLength(def.count);
      for (const { x, y } of slots) {
        expect(x).toBeGreaterThan(FIELD.left);
        expect(x).toBeLessThan(FIELD.right);
        expect(y).toBeGreaterThan(FIELD.top);
        expect(y).toBeLessThan(160);
      }
    }
  });

  it('computes the first level of each sector', () => {
    expect([1, 8, 9, 64].map(sectorStart)).toEqual([1, 1, 9, 57]);
  });
});

describe('warp tunnels', () => {
  const warpLevels = LEVELS.flatMap((def, i) => (def.kind === 'warp' ? [i + 1] : []));

  it.each(warpLevels)('level %i can be flown without touching the walls', (level) => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const world = new World({ seed });
      world.newGame(level);
      const spareShips = world.inventory.spareShips;
      const done = runUntil(
        world,
        () => world.phase === 'clear',
        () => botInput(world),
      );
      expect({ seed, done, lost: spareShips - world.inventory.spareShips }).toMatchObject({
        done: true,
        lost: 0,
      });
    }
  });
});

describe('white and grey mode', () => {
  it('tones down the brightest colours and keeps the order of the shades', () => {
    const shades = ['#000000', NEON.purple, NEON.cyan, NEON.yellow, '#ffffff'].map((color) =>
      luminance(soften(color)),
    );
    expect(soften('#000000')).toBe('#000000');
    expect(shades).toEqual([...shades].sort((a, b) => a - b));
    // The screen is inverted, so this is how dark white ends up: a mid grey.
    expect(1 - shades.at(-1)!).toBeGreaterThan(0.35);
  });
});
