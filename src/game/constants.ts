/** Logical resolution of the playfield. Rendering scales this up to the screen. */
export const WORLD_WIDTH = 192;
export const WORLD_HEIGHT = 256;

/** Playable area inside the neon frame (HUD lives above it). */
export const FIELD = {
  left: 3,
  right: WORLD_WIDTH - 3,
  top: 17,
  bottom: WORLD_HEIGHT - 3,
} as const;

export const TOTAL_LEVELS = 64;
export const WARP_EVERY = 8;

export const PLAYER = {
  speed: 100,
  width: 13,
  height: 9,
  /** Collision box is intentionally smaller than the sprite to be forgiving. */
  hitHalfWidth: 4,
  hitHalfHeight: 3,
  spawnX: WORLD_WIDTH / 2,
  spawnY: FIELD.bottom - 12,
  /** Fixed screen height of the ship inside warp tunnels. */
  warpY: 212,
  regenSeconds: 1.6,
  invulnerableSeconds: 1.5,
} as const;

export const WEAPONS = {
  bulletSpeed: 330,
  maxBullets: 2,
  fireInterval: 0.17,
  phasorFreeze: 0.18,
  phasorBossDamage: 6,
} as const;

export const RULES = {
  startingSpareShips: 2,
  startingPhasors: 1,
  bonusEvery: 15_000,
  maxSpareShips: 7,
  maxPhasors: 7,
  /** Points given instead of a ship or a phasor charge earned with a full stock. */
  fullShipBonus: 5_000,
  fullPhasorBonus: 1_000,
  /** Extra points for wiping out a bonus level. */
  tributeClearBonus: 10_000,
  /** Gems needed to play a bonus level. */
  gemsPerBonus: 5,
} as const;

/** The scrolling channel of the trench bonus level. */
export const TRENCH = {
  /** Width of each side wall. */
  wall: 16,
  /** Scroll speed, in world units per second. */
  speed: 60,
  /** The ship cannot fly below this line, which leaves room for its pursuers. */
  lowest: FIELD.bottom - 44,
  /** How far below the ship the pursuers fly, and how far apart. */
  tail: 40,
  spread: 24,
  /** How far ahead of its wingmen the middle pursuer flies. */
  lead: 10,
  /** The pursuers never go above the lower third of the field. */
  ceiling: FIELD.bottom - (FIELD.bottom - FIELD.top) / 3,
  /** Highest line the wingmen hold formation on, however far the ship flies. */
  station: FIELD.bottom - 36,
  /** Average seconds between two attempts of a pursuer to close in. */
  approachEvery: 4,
  approachSpeed: 65,
  /** How far short of the ship an attempt stops. */
  approachGap: 14,
  /** Seconds before a destroyed pursuer is replaced. */
  replaceAfter: 1.5,
  turretEvery: 1.1,
  /** No new turrets in the last seconds of the run. */
  clearRun: 3,
  /** Seconds between two shots of the same enemy. */
  pursuerReload: 2.1,
  turretReload: 1.4,
} as const;

export const GEM = {
  /** Fall speed, in world units per second. */
  speed: 65,
  halfSize: 4,
  /** Range of seconds of play before the gem of a level shows up. */
  minDelay: 1,
  maxDelay: 6,
} as const;

const LIFE_COLUMNS = 24;
const LIFE_PITCH = 7;

/** The grid of the Game of Life bonus level. */
export const LIFE = {
  columns: LIFE_COLUMNS,
  rows: 22,
  pitch: LIFE_PITCH,
  /** Centre of the first cell. */
  left: (WORLD_WIDTH - (LIFE_COLUMNS - 1) * LIFE_PITCH) / 2,
  top: FIELD.top + 12,
  /** Seconds between two generations. */
  generation: 1.2,
} as const;

/** Mushrooms standing between the ship and the enemies of some levels. */
export const OBSTACLE = {
  halfW: 3,
  halfH: 2.5,
  /** Shots needed to clear one. */
  hp: 3,
  /** Grid they are scattered on, clear of the top of the field and of the ship. */
  columns: 15,
  rows: 11,
  left: FIELD.left + 9,
  top: FIELD.top + 52,
  gap: 12,
} as const;

export const TIMING = {
  intro: 2.2,
  clear: 3,
  gameOverDelay: 1.8,
} as const;
