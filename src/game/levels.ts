import { TOTAL_LEVELS, WARP_EVERY } from './constants';
import type { FormationId, LevelDef, SpeciesId } from './types';

const formation = (species: SpeciesId, shape: FormationId, count: number): LevelDef => ({
  kind: 'formation',
  species,
  formation: shape,
  count,
});

const survival = (
  species: SpeciesId,
  seconds: number,
  population: number,
  diagonal: boolean,
): LevelDef => ({ kind: 'survival', species, seconds, population, diagonal });

/** Every combat level brings a new kind of enemy; every fourth level is a warp. */
const COMBAT: readonly LevelDef[] = [
  formation('skywings', 'grid', 20),
  formation('automata', 'lines', 18),
  formation('orbs', 'columns', 18),
  formation('spinners', 'grid', 20),
  formation('balloons', 'grid', 20),
  survival('asteroids', 22, 7, false),
  formation('pistons', 'lines', 16),
  formation('diabolos', 'grid', 20),
  survival('beasts', 22, 6, true),
  formation('devils', 'vee', 17),
  formation('jellyfish', 'grid', 18),
  survival('meteors', 24, 9, true),
  formation('crabs', 'lines', 22),
  formation('bats', 'scatter', 18),
  survival('comets', 24, 9, true),
  formation('saucers', 'ring', 18),
  formation('galleons', 'lines', 18),
  formation('phantoms', 'scatter', 16),
  formation('scorpions', 'lines', 18),
  formation('spores', 'scatter', 14),
  formation('wasps', 'vee', 19),
  formation('drones', 'ring', 20),
  formation('spiders', 'grid', 18),
  formation('skulls', 'scatter', 16),
  formation('amoebas', 'scatter', 12),
  formation('hawks', 'vee', 19),
  formation('sentinels', 'grid', 18),
  formation('vipers', 'chain', 24),
  formation('rotors', 'grid', 20),
  formation('wardens', 'ring', 18),
  formation('elites', 'vee', 19),
];

function buildLevels(): readonly LevelDef[] {
  const levels: LevelDef[] = [];
  let combat = 0;
  let warps = 0;
  for (let level = 1; level < TOTAL_LEVELS; level++) {
    if (level % WARP_EVERY === 0) {
      levels.push({ kind: 'warp', tier: ++warps });
    } else {
      levels.push(COMBAT[combat++]!);
    }
  }
  levels.push({ kind: 'boss', species: 'overlord' });
  return levels;
}

export const LEVELS = buildLevels();

export function levelDef(level: number): LevelDef {
  const def = LEVELS[level - 1];
  if (!def) throw new RangeError(`Level ${level} does not exist`);
  return def;
}

export interface Difficulty {
  speed: number;
  fireInterval: number;
  maxEnemyBullets: number;
  bulletSpeed: number;
  maxDivers: number;
}

export function difficulty(level: number): Difficulty {
  return {
    speed: 0.82 + level * 0.012,
    fireInterval: Math.max(0.4, 1.7 - level * 0.032),
    maxEnemyBullets: Math.min(8, 2 + Math.floor(level / 6)),
    bulletSpeed: 68 + level * 1.5,
    maxDivers: 1 + Math.floor(level / 13),
  };
}

/** First level of the sector containing `level` (sectors are the blocks between warps). */
export function sectorStart(level: number): number {
  return Math.floor((level - 1) / WARP_EVERY) * WARP_EVERY + 1;
}
