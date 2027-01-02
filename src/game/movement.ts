import { clamp } from '../engine/math';
import type { Rng } from '../engine/rng';
import { FIELD, TRENCH, WORLD_WIDTH } from './constants';
import type { Enemy, MovementId } from './types';

export interface MovementContext {
  dt: number;
  /** Level speed multiplier. */
  speed: number;
  player: { x: number; y: number; alive: boolean };
  rng: Rng;
  /** Returns true if this enemy is allowed to start a dive right now. */
  tryDive: (enemy: Enemy) => boolean;
}

const CENTER = WORLD_WIDTH / 2;
const LOWEST_ROAM = 170;
/** Height of the rows the centipede walks, and distance between its segments. */
const CRAWL_ROW = 12;
const CRAWL_GAP = 9;
const CRAWL_TOP = FIELD.top + 10;
const CRAWL_ROWS = Math.floor((FIELD.bottom - 12 - CRAWL_TOP) / CRAWL_ROW) + 1;

/** Row of the n-th horizontal run: all the way down, then back up. */
function crawlRow(n: number): number {
  const period = 2 * (CRAWL_ROWS - 1);
  const k = n % period;
  return k < CRAWL_ROWS ? k : period - k;
}

/** Fall speed of a crawler that broke off, and speed it rejoins the chain with. */
const ROLL_SPEED = 56;
const REJOIN_SPEED = 150;

/** Pull on the bouncing balls, and the upwards kick they get when they split. */
const HOP_GRAVITY = 140;
const HOP_KICK = 70;

/** Speed that takes a ball back up from the floor: the bigger it is, the higher it goes. */
const leapSpeed = (e: Enemy): number => Math.sqrt(2 * HOP_GRAVITY * (44 + e.halfH * 13));

const ramp = (age: number): number => Math.min(1, age);
const minX = (e: Enemy): number => FIELD.left + e.halfW;
const maxX = (e: Enemy): number => FIELD.right - e.halfW;

function bounceX(e: Enemy): void {
  if (e.x < minX(e)) {
    e.x = minX(e);
    e.vx = Math.abs(e.vx);
  } else if (e.x > maxX(e)) {
    e.x = maxX(e);
    e.vx = -Math.abs(e.vx);
  }
}

function wrapX(e: Enemy): void {
  const left = FIELD.left - e.halfW;
  const right = FIELD.right + e.halfW;
  if (e.x > right) e.x = left;
  else if (e.x < left) e.x = right;
}

const rowDirection = (e: Enemy): 1 | -1 => (Math.round(e.homeY / 20) % 2 === 0 ? 1 : -1);

/** One-off setup of velocities and timers when an enemy is spawned. */
export function initMovement(e: Enemy, movement: MovementId, rng: Rng, diagonal = false): void {
  switch (movement) {
    case 'flutter':
      e.vx = rng.sign() * rng.range(12, 26);
      e.timer = rng.range(0.3, 1.4);
      break;
    case 'bounce':
      e.vx = rng.sign() * 30;
      e.vy = rng.sign() * 9;
      break;
    case 'zigzag':
      e.vx = rowDirection(e) * 30;
      e.vy = 5;
      break;
    case 'drift':
      e.vx = rng.sign() * rng.range(5, 12);
      break;
    case 'swarm':
      e.timer = rng.range(0, 0.8);
      break;
    case 'blink':
      e.timer = (e.index % 5) * 0.55;
      break;
    case 'float': {
      // The smaller the rock, the faster it drifts.
      const pace = Math.sqrt(8 / e.halfW);
      e.vx = rng.sign() * rng.range(9, 24) * pace;
      e.vy = rng.sign() * rng.range(9, 24) * pace;
      break;
    }
    case 'hop':
      // Away from the middle, where the ship starts.
      e.vx = (e.x < CENTER ? -1 : 1) * rng.range(26, 38);
      break;
    case 'fall':
      e.vy = rng.range(34, 62);
      e.vx = diagonal ? rng.range(-30, 30) : 0;
      break;
    default:
      break;
  }
}

/** Sends a freshly split ball off to one side (-1 left, 1 right). */
export function launch(e: Enemy, direction: number): void {
  e.vx = Math.abs(e.vx) * direction;
  e.vy = -HOP_KICK;
}

/** Respawns a falling enemy somewhere above the field. */
export function placeFalling(e: Enemy, rng: Rng, spread: number): void {
  e.x = rng.range(FIELD.left + e.halfW, FIELD.right - e.halfW);
  e.y = FIELD.top - e.halfH - rng.range(0, spread);
}

/** Swoops towards the player, then comes back in from the top of the field. */
function plunge(e: Enemy, { dt, speed, player }: MovementContext): void {
  e.vx = clamp(e.vx + Math.sign(player.x - e.x) * 70 * dt, -55, 55);
  e.x += e.vx * speed * dt;
  e.y += e.vy * speed * dt;
  bounceX(e);
  if (e.y > FIELD.bottom + e.halfH) {
    e.y = FIELD.top - e.halfH;
    e.mode = 'returning';
  }
}

/** Flies one step towards a point. Returns true, without moving, once it is within reach. */
function flyTo(e: Enemy, x: number, y: number, step: number): boolean {
  const dx = x - e.x;
  const dy = y - e.y;
  const distance = Math.hypot(dx, dy);
  if (distance <= step) return true;
  e.x += (dx / distance) * step;
  e.y += (dy / distance) * step;
  return false;
}

/** Flies back to its place, which may be moving, and takes it again. */
function rejoin(e: Enemy, x: number, y: number, step: number): void {
  if (flyTo(e, x, y, step)) e.mode = 'formation';
}

type Mover = (e: Enemy, ctx: MovementContext) => void;

const MOVERS: Record<MovementId, Mover> = {
  flutter(e, { dt, speed, rng }) {
    e.x += e.vx * speed * dt;
    bounceX(e);
    e.timer -= dt;
    if (e.timer <= 0) {
      if (rng.chance(0.45)) e.vx = -e.vx;
      e.vy = rng.int(-1, 2) * 8;
      e.timer = rng.range(0.4, 1.5);
    }
    const targetY = e.homeY + e.vy;
    e.y += clamp(targetY - e.y, -36 * dt, 36 * dt);
  },

  wrap(e, { dt, speed }) {
    e.x += rowDirection(e) * 24 * speed * dt;
    wrapX(e);
  },

  columns(e, { dt, speed }) {
    const column = Math.round(e.homeX / 28);
    e.y += (column % 2 === 0 ? 1 : -1) * 19 * speed * dt;
    const top = FIELD.top + 9;
    if (e.y > LOWEST_ROAM) e.y = top;
    else if (e.y < top) e.y = LOWEST_ROAM;
  },

  bounce(e, { dt, speed }) {
    e.x += e.vx * speed * dt;
    e.y += e.vy * speed * dt;
    bounceX(e);
    const top = Math.max(FIELD.top + e.halfH, e.homeY - 22);
    const bottom = e.homeY + 22;
    if (e.y < top) {
      e.y = top;
      e.vy = Math.abs(e.vy);
    } else if (e.y > bottom) {
      e.y = bottom;
      e.vy = -Math.abs(e.vy);
    }
  },

  wobble(e, { speed }) {
    const t = e.age * speed;
    e.x = e.homeX + Math.sin(t * 1.3 + e.index) * 10 * ramp(e.age);
    e.y = e.homeY + Math.sin(t * 1.9 + e.index * 2) * 6 * ramp(e.age);
  },

  pump(e, { dt, speed }) {
    const surge = Math.max(0, Math.sin(e.age * 1.2 + e.index * 0.4));
    e.x += rowDirection(e) * (9 + 34 * surge) * speed * dt;
    wrapX(e);
    e.y = e.homeY + Math.max(0, Math.sin(e.age * 2.2 * speed + e.index * 0.9)) * 30 * ramp(e.age);
  },

  march(e, { speed }) {
    const t = e.age * speed;
    const phase = (t / 5) % 1;
    const triangle = phase < 0.25 ? phase * 4 : phase < 0.75 ? 2 - phase * 4 : phase * 4 - 4;
    // Step down nine times, then climb back up.
    const step = Math.floor(t / 2.5) % 18;
    e.x = clamp(e.homeX + triangle * 14, minX(e), maxX(e));
    e.y = e.homeY + (step <= 9 ? step : 18 - step) * 7;
  },

  lissajous(e, { speed }) {
    const t = e.age * speed;
    const amplitude = ramp(e.age);
    e.x = clamp(e.homeX + Math.sin(t * 0.9 + e.index * 0.6) * 22 * amplitude, minX(e), maxX(e));
    e.y = e.homeY + Math.sin(t * 1.8 + e.index * 0.6) * 13 * amplitude;
  },

  swarm(e, { dt, speed, rng }) {
    e.timer -= dt;
    if (e.timer <= 0) {
      const tx = rng.range(minX(e), maxX(e));
      const ty = rng.range(FIELD.top + 10, 150);
      const length = Math.hypot(tx - e.x, ty - e.y) || 1;
      const pace = rng.range(20, 46);
      e.vx = ((tx - e.x) / length) * pace;
      e.vy = ((ty - e.y) / length) * pace;
      e.timer = rng.range(0.5, 1.6);
    }
    e.x += e.vx * speed * dt;
    e.y = clamp(e.y + e.vy * speed * dt, FIELD.top + e.halfH, LOWEST_ROAM);
    bounceX(e);
  },

  orbit(e, { speed }) {
    const cx = CENTER;
    const cy = FIELD.top + 60;
    const dx = e.homeX - cx;
    const dy = e.homeY - cy;
    const outer = Math.abs(dx / 74) ** 2 + Math.abs(dy / 40) ** 2 > 0.5;
    const rx = outer ? 74 : 36;
    const ry = outer ? 40 : 20;
    const angle = Math.atan2(dy / ry, dx / rx) + e.age * speed * (outer ? 0.55 : -0.9);
    const drift = Math.sin(e.age * 0.45) * 14 * ramp(e.age);
    e.x = clamp(cx + Math.cos(angle) * rx + drift, minX(e), maxX(e));
    e.y = cy + Math.sin(angle) * ry + Math.sin(e.age * 0.3) * 24 * ramp(e.age);
  },

  blink(e, { dt, rng }) {
    e.timer -= dt;
    if (e.timer > 0) return;
    if (e.visible) {
      e.visible = false;
      e.timer = rng.range(0.5, 0.9);
    } else {
      e.visible = true;
      e.x = rng.range(minX(e), maxX(e));
      e.y = rng.range(FIELD.top + 10, 150);
      e.timer = rng.range(1.6, 2.8);
    }
  },

  zigzag(e, { dt, speed }) {
    e.x += e.vx * speed * dt;
    e.y += e.vy * speed * dt;
    bounceX(e);
    if (e.y > 200) e.y = FIELD.top + e.halfH;
  },

  drift(e, { dt, speed }) {
    e.x += e.vx * speed * dt;
    bounceX(e);
    const cycle = (e.age * 4 * speed) % 180;
    const sink = cycle < 90 ? cycle : 180 - cycle;
    e.y = e.homeY + sink + Math.sin(e.age * 2 + e.index) * 3 * ramp(e.age);
  },

  pendulum(e, { speed }) {
    const drop = Math.max(0, Math.sin(e.age * 0.9 * speed + e.index * 1.7)) ** 3;
    e.x = clamp(e.homeX + Math.sin(e.age * 1.4 + e.index) * 6 * ramp(e.age), minX(e), maxX(e));
    e.y = e.homeY + drop * 95 * ramp(e.age / 2);
  },

  hunter(e, { dt, speed, player }) {
    const target = clamp(player.x + Math.sin(e.index * 2.4 + e.age * 0.4) * 62, minX(e), maxX(e));
    e.vx = clamp(e.vx + Math.sign(target - e.x) * 45 * dt, -34 * speed, 34 * speed);
    e.x += e.vx * dt;
    bounceX(e);
    const sink = Math.sin(e.age * 0.35) * 18 * ramp(e.age);
    e.y = e.homeY + sink + Math.sin(e.age * 2 + e.index) * 5 * ramp(e.age);
  },

  snake(e, { speed }) {
    const u = e.age * speed - e.index * 0.17;
    e.visible = u > 0;
    const travel = Math.max(0, u);
    e.x = CENTER + Math.sin(travel * 1.15) * 82;
    e.y = FIELD.top + 10 + ((travel * 8.5) % 185);
  },

  /**
   * Side to side across the whole field, stepping one row at every wall. Now and then
   * a segment breaks off and rolls down at the player.
   */
  crawl(e, ctx) {
    const { dt, speed, player, tryDive } = ctx;
    if (e.mode === 'attacking') {
      plunge(e, ctx);
      return;
    }
    const travel = e.age * speed * 52 - e.index * CRAWL_GAP;
    const width = maxX(e) - minX(e);
    const leg = width + CRAWL_ROW;
    const n = Math.floor(Math.max(0, travel) / leg);
    const along = Math.max(0, travel) - n * leg;
    const run = Math.min(along, width);
    const x = n % 2 === 0 ? minX(e) + run : maxX(e) - run;
    const row = crawlRow(n);
    const y = CRAWL_TOP + row * CRAWL_ROW + (along - run) * (crawlRow(n + 1) - row);
    if (e.mode === 'returning') {
      rejoin(e, x, y, REJOIN_SPEED * speed * dt);
      return;
    }
    e.visible = travel > 0;
    e.x = x;
    e.y = y;
    if (e.visible && player.alive && tryDive(e)) {
      e.mode = 'attacking';
      e.vx = clamp((player.x - e.x) * 0.5, -40, 40);
      e.vy = ROLL_SPEED;
    }
  },

  /** Straight drift in any direction, leaving one side and coming back from the other. */
  float(e, { dt, speed }) {
    e.x += e.vx * speed * dt;
    e.y += e.vy * speed * dt;
    wrapX(e);
    if (e.y > FIELD.bottom + e.halfH) e.y = FIELD.top - e.halfH;
    else if (e.y < FIELD.top - e.halfH) e.y = FIELD.bottom + e.halfH;
  },

  /**
   * A ball under gravity, which rebounds off the walls and always leaps as high from the
   * floor. The level speed does not apply: it would make the bounces impossible to read.
   */
  hop(e, { dt }) {
    e.vy += HOP_GRAVITY * dt;
    e.x += e.vx * dt;
    e.y += e.vy * dt;
    bounceX(e);
    const floor = FIELD.bottom - e.halfH;
    if (e.y >= floor) {
      e.y = floor;
      e.vy = -leapSpeed(e);
    }
  },

  fall(e, { dt, speed, rng }) {
    e.x += e.vx * speed * dt;
    e.y += e.vy * speed * dt;
    wrapX(e);
    if (e.y > FIELD.bottom + e.halfH) placeFalling(e, rng, 30);
  },

  dive(e, ctx) {
    const { dt, speed, player, tryDive } = ctx;
    const sway = Math.sin(e.age * 0.9) * 10 * ramp(e.age);
    if (e.mode === 'formation') {
      e.x = e.homeX + sway;
      e.y = e.homeY;
      if (player.alive && tryDive(e)) {
        e.mode = 'attacking';
        e.vx = clamp((player.x - e.x) * 0.5, -40, 40);
        e.vy = 56;
      }
    } else if (e.mode === 'attacking') {
      plunge(e, ctx);
    } else {
      rejoin(e, e.homeX + sway, e.homeY, 62 * speed * dt);
    }
  },

  chase(e, { dt, speed, player }) {
    const dx = player.x - e.x;
    const dy = player.y - e.y;
    const distance = Math.hypot(dx, dy) || 1;
    // Each one has its own pace and weaves, so the pack does not merge into one.
    const pace = (11 + (e.index % 4) * 4) * speed;
    const weave = Math.sin(e.age * 2 + e.index) * 24 * speed;
    e.x = clamp(e.x + ((dx / distance) * pace + weave) * dt, minX(e), maxX(e));
    e.y += (dy / distance) * pace * dt;
  },

  /**
   * A wedge on the ship's tail, the middle one ahead. An attacker flies to the point
   * held in `homeX` and `homeY`, then falls back into place.
   */
  pursue(e, { dt, player }) {
    if (e.mode === 'attacking') {
      if (flyTo(e, e.homeX, e.homeY, TRENCH.approachSpeed * dt)) e.mode = 'returning';
      return;
    }
    const reach = TRENCH.wall + TRENCH.spread + e.halfW;
    const center = clamp(player.x, FIELD.left + reach, FIELD.right - reach);
    const x = center + (e.index - 1) * TRENCH.spread;
    const line = Math.max(player.y + TRENCH.tail, TRENCH.station);
    const y = line - (e.index === 1 ? TRENCH.lead : 0);
    if (e.mode === 'returning') {
      rejoin(e, x, y, TRENCH.approachSpeed * dt);
    } else {
      e.x += clamp(x - e.x, -55 * dt, 55 * dt);
      e.y += clamp(y - e.y, -70 * dt, 70 * dt);
    }
    // Out of the way of a ship falling back on it.
    e.y = Math.max(e.y, player.y + TRENCH.tail * 0.6);
  },

  /** Fixed to the trench: scrolls with it, down to its resting line. */
  mounted(e, { dt }) {
    e.y = Math.min(e.homeY, e.y + TRENCH.speed * dt);
  },

  still() {
    // Cells never move: the colony changes by births and deaths.
  },

  boss(e, { speed }) {
    const t = e.age * speed;
    e.x = CENTER + Math.sin(t * 0.55) * 66 * ramp(e.age);
    e.y = e.homeY + Math.sin(t * 1.25) * 9 * ramp(e.age);
  },
};

export function moveEnemy(e: Enemy, movement: MovementId, ctx: MovementContext): void {
  MOVERS[movement](e, ctx);
}
