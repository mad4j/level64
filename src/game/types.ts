import type { SpriteId } from '../content/sprites';

export type MovementId =
  | 'flutter'
  | 'wrap'
  | 'columns'
  | 'bounce'
  | 'wobble'
  | 'pump'
  | 'dive'
  | 'lissajous'
  | 'march'
  | 'swarm'
  | 'orbit'
  | 'blink'
  | 'zigzag'
  | 'drift'
  | 'pendulum'
  | 'hunter'
  | 'snake'
  | 'crawl'
  | 'float'
  | 'hop'
  | 'fall'
  | 'chase'
  | 'pursue'
  | 'mounted'
  | 'still'
  | 'boss';

export type AttackId =
  'none' | 'drop' | 'random' | 'diagonal' | 'aimed' | 'spread' | 'burst' | 'ring' | 'boss';

export type FormationId = 'grid' | 'lines' | 'columns' | 'vee' | 'scatter' | 'ring' | 'chain';

export type SpeciesId =
  | 'skywings'
  | 'automata'
  | 'orbs'
  | 'spinners'
  | 'balloons'
  | 'asteroids'
  | 'pistons'
  | 'diabolos'
  | 'beasts'
  | 'devils'
  | 'jellyfish'
  | 'meteors'
  | 'crabs'
  | 'bats'
  | 'comets'
  | 'saucers'
  | 'galleons'
  | 'phantoms'
  | 'scorpions'
  | 'spores'
  | 'wasps'
  | 'drones'
  | 'spiders'
  | 'skulls'
  | 'amoebas'
  | 'amoebites'
  | 'hawks'
  | 'sentinels'
  | 'vipers'
  | 'rotors'
  | 'wardens'
  | 'elites'
  | 'squids'
  | 'moths'
  | 'lanterns'
  | 'gears'
  | 'crystals'
  | 'eyes'
  | 'mantas'
  | 'beetles'
  | 'dragonflies'
  | 'mines'
  | 'pyramids'
  | 'fungi'
  | 'fangs'
  | 'krakens'
  | 'satellites'
  | 'debris'
  | 'golems'
  | 'atoms'
  | 'tridents'
  | 'icicles'
  | 'gargoyles'
  | 'pulsars'
  | 'masks'
  | 'flares'
  | 'reapers'
  | 'broodlings'
  | 'overlord'
  | 'invaders'
  | 'raiders'
  | 'centipede'
  | 'ghosts'
  | 'boulders'
  | 'rocks'
  | 'pebbles'
  | 'bubbles'
  | 'bubblets'
  | 'droplets'
  | 'reactor'
  | 'interceptors'
  | 'turrets'
  | 'cells';

export interface Species {
  readonly name: string;
  readonly sprite: SpriteId;
  /** [primary, secondary] colour pairs; enemies cycle through them. */
  readonly palettes: readonly (readonly [string, string])[];
  readonly movement: MovementId;
  readonly attack: AttackId;
  readonly points: number;
  readonly hp: number;
  /** Explosions throw harmful shrapnel. */
  readonly volatile?: boolean;
  /** Species spawned when one of these is destroyed. */
  readonly splitsInto?: SpeciesId;
  /** Survives being rammed, and the phasor only dents it. */
  readonly armoured?: boolean;
}

export type LevelDef =
  | {
      readonly kind: 'formation';
      readonly species: SpeciesId;
      readonly formation: FormationId;
      readonly count: number;
      /** Mushrooms scattered across the field, which stop the ship's shots. */
      readonly obstacles?: number;
    }
  | {
      readonly kind: 'survival';
      readonly species: SpeciesId;
      readonly seconds: number;
      readonly population: number;
      readonly diagonal: boolean;
    }
  | { readonly kind: 'warp'; readonly tier: number }
  | { readonly kind: 'boss'; readonly species: SpeciesId }
  /** A run along a scrolling channel, ending at a target that has to be destroyed. */
  | { readonly kind: 'trench'; readonly species: SpeciesId; readonly seconds: number }
  /** A colony of cells which evolves by the rules of Conway's Game of Life. */
  | { readonly kind: 'life'; readonly species: SpeciesId };

export interface Enemy {
  id: number;
  species: SpeciesId;
  /** Centre position. */
  x: number;
  y: number;
  vx: number;
  vy: number;
  homeX: number;
  homeY: number;
  halfW: number;
  halfH: number;
  /** Stable index inside the formation, used to offset patterns. */
  index: number;
  age: number;
  timer: number;
  mode: 'formation' | 'attacking' | 'returning';
  hp: number;
  visible: boolean;
  palette: number;
  /** Seconds of the white hit flash left. */
  flash: number;
}

export interface Obstacle {
  x: number;
  y: number;
  hp: number;
}

export interface Projectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Remaining lifetime in seconds (shrapnel only). */
  ttl: number;
}

export interface PlayerState {
  x: number;
  y: number;
  alive: boolean;
  /** Seconds left of the reassembly animation; 0 when the ship is whole. */
  regen: number;
  invulnerable: number;
}

/** Input sampled for a single simulation step. */
export interface InputFrame {
  /** Analogue direction in [-1, 1] from keys or gamepad. */
  moveX: number;
  moveY: number;
  /** Relative pointer drag in world units. */
  dragX: number;
  dragY: number;
  fire: boolean;
  /** Edge-triggered. */
  phasor: boolean;
  /** Edge-triggered. */
  selfDestruct: boolean;
}

export type GameEvent =
  | { type: 'shoot' }
  | { type: 'enemyShoot' }
  | { type: 'hit'; x: number; y: number }
  | { type: 'explode'; x: number; y: number; color: string; big: boolean }
  | { type: 'playerDeath'; x: number; y: number }
  | { type: 'regenerate'; x: number; y: number }
  | { type: 'phasor'; x1: number; y1: number; x2: number; y2: number }
  | { type: 'noPhasor' }
  | { type: 'score'; x: number; y: number; value: number }
  | { type: 'extraShip' }
  /** Points were given instead of a ship or a phasor charge. */
  | { type: 'shipsFull'; points: number }
  | { type: 'phasorsFull'; points: number }
  | { type: 'gem'; x: number; y: number; count: number }
  | { type: 'dive' }
  | { type: 'levelStart'; level: number; kind: LevelDef['kind'] }
  | { type: 'formationArrived' }
  | { type: 'levelClear'; level: number; kind: LevelDef['kind'] }
  /** A wizard run is over, whatever its outcome. */
  | { type: 'wizardDone' }
  | { type: 'gameOver' }
  | { type: 'victory' };
