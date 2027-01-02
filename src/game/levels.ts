import { TOTAL_LEVELS, WARP_EVERY } from './constants';
import type { FormationId, LevelDef, SpeciesId } from './types';

const formation = (
  species: SpeciesId,
  shape: FormationId,
  count: number,
): Extract<LevelDef, { kind: 'formation' }> => ({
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

const WARP_MAX_TIER = 10;

/** Every combat level brings a new kind of enemy; every eighth level is a warp. */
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
  formation('squids', 'grid', 20),
  formation('moths', 'scatter', 18),
  formation('lanterns', 'lines', 18),
  survival('crystals', 24, 8, false),
  formation('gears', 'grid', 20),
  formation('eyes', 'scatter', 16),
  formation('mantas', 'vee', 17),
  formation('beetles', 'lines', 20),
  survival('mines', 24, 9, false),
  formation('dragonflies', 'lines', 18),
  formation('pyramids', 'columns', 18),
  formation('fungi', 'scatter', 14),
  formation('fangs', 'grid', 18),
  survival('debris', 26, 8, true),
  formation('krakens', 'grid', 18),
  formation('satellites', 'ring', 20),
  formation('golems', 'lines', 17),
  formation('atoms', 'scatter', 16),
  survival('icicles', 26, 10, true),
  formation('tridents', 'grid', 18),
  formation('gargoyles', 'vee', 17),
  formation('pulsars', 'ring', 18),
  survival('flares', 28, 10, true),
  formation('masks', 'scatter', 16),
  formation('reapers', 'grid', 18),
  formation('wardens', 'ring', 18),
  formation('elites', 'vee', 19),
];

function buildLevels(): readonly LevelDef[] {
  const levels: LevelDef[] = [];
  let combat = 0;
  for (let level = 1; level < TOTAL_LEVELS; level++) {
    if (level % WARP_EVERY === 0) {
      // Tiers are spread so that the last tunnel is as tough as WARP_MAX_TIER.
      const tier = Math.round((level / (TOTAL_LEVELS - WARP_EVERY)) * WARP_MAX_TIER);
      levels.push({ kind: 'warp', tier });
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

/**
 * Bonus levels in homage to arcade classics and to a cinema space battle. They are unlocked by collecting gems,
 * picked at random, are not numbered among the game levels and always run at top
 * difficulty.
 */
export const TRIBUTES: readonly LevelDef[] = [
  formation('invaders', 'lines', 34),
  formation('raiders', 'grid', 26),
  { ...formation('centipede', 'chain', 30), obstacles: 24 },
  formation('ghosts', 'grid', 16),
  formation('boulders', 'scatter', 6),
  { kind: 'trench', species: 'reactor', seconds: 24 },
  { kind: 'life', species: 'cells' },
  formation('bubbles', 'columns', 4),
];

export interface Difficulty {
  speed: number;
  fireInterval: number;
  maxEnemyBullets: number;
  bulletSpeed: number;
  maxDivers: number;
}

/** Calculates all enemy difficulty settings for the given level. */
export function difficulty(level: number): Difficulty {
  // Every formula is relative to level 1, so the first level has step 0.
  const step = level - 1;

  const difficulty = {
    // The enemy movement speed increases by 5% per level.
    speed: 1.0 + step * 0.05,
    // Enemy firing becomes faster, down to a minimum interval of 0.4 seconds.
    fireInterval: Math.max(0.4, 1.7 - step * 0.4),
    // Each 6-level step allows up to one additional simultaneous enemy bullet, capped at 8.
    maxEnemyBullets: Math.min(8, 2 + Math.floor(step / 6)),
    // Enemy bullets become slightly faster at every level.
    bulletSpeed: 100 + step,
    // Each 15-level step allows up to one additional diver enemy.
    maxDivers: 1 + Math.floor(step / 15),
  };

  console.log(`Difficulty step for level ${level}: ${step}`);
  console.log(`Difficulty for level ${level}:`, difficulty);

  return difficulty;
}

/** First level of the sector containing `level` (sectors are the blocks between warps). */
export function sectorStart(level: number): number {
  return Math.floor((level - 1) / WARP_EVERY) * WARP_EVERY + 1;
}

/** Level "continue" restarts from: the last warp up to `level`, or the first level. */
export function checkpoint(level: number): number {
  const warps = Math.floor(Math.min(level, TOTAL_LEVELS - 1) / WARP_EVERY);
  return Math.max(1, warps * WARP_EVERY);
}
