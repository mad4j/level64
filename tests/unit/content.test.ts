import { describe, expect, it } from 'vitest';
import { expandRows, SPRITES, type SpriteId } from '../../src/content/sprites';
import { FIELD, TOTAL_ROUNDS } from '../../src/game/constants';
import { formationSlots } from '../../src/game/formations';
import { Rng } from '../../src/engine/rng';
import { ROUNDS, sectorStart } from '../../src/game/rounds';
import { SPECIES } from '../../src/game/species';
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

describe('round table', () => {
  it('has 42 rounds with a warp every fourth one and a boss at the end', () => {
    expect(ROUNDS).toHaveLength(TOTAL_ROUNDS);
    ROUNDS.forEach((def, i) => {
      const round = i + 1;
      if (round === TOTAL_ROUNDS) expect(def.kind).toBe('boss');
      else expect(def.kind === 'warp').toBe(round % 4 === 0);
    });
  });

  it('introduces a different enemy in every combat round', () => {
    const species = ROUNDS.flatMap((def) => (def.kind === 'warp' ? [] : [def.species]));
    expect(new Set(species).size).toBe(species.length);
    for (const id of species) expect(SPECIES[id]).toBeDefined();
  });

  it('places every formation inside the playfield', () => {
    for (const def of ROUNDS) {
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

  it('computes the first round of each sector', () => {
    expect([1, 4, 5, 42].map(sectorStart)).toEqual([1, 1, 5, 41]);
  });
});

describe('warp tunnels', () => {
  const warpRounds = ROUNDS.flatMap((def, i) => (def.kind === 'warp' ? [i + 1] : []));

  it.each(warpRounds)('round %i can be flown without touching the walls', (round) => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const world = new World({ seed });
      world.newGame(round);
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
