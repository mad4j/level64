import { clamp } from '../engine/math';
import type { Rng } from '../engine/rng';
import { FIELD, PLAYER, WORLD_WIDTH } from './constants';

/** Vertical distance in world units between two samples of the tunnel. */
export const WARP_STEP = 4;
const WARP_SECONDS = 13;
const START_ROWS = 40;
const END_ROWS = 28;

export interface WarpTrack {
  /** Tunnel centre for every WARP_STEP of distance travelled. */
  readonly centers: readonly number[];
  readonly halfWidth: number;
  /** Forward speed in world units per second. */
  readonly speed: number;
  readonly length: number;
}

/**
 * Builds a winding tunnel. The slope is limited so that the ship can always keep
 * up: sideways movement needed never exceeds 60% of the ship's top speed.
 */
export function generateWarp(level: number, rng: Rng): WarpTrack {
  const speed = 52 + level * 7;
  const halfWidth = Math.max(13.5, 27 - level * 1.4);
  const maxSlope = ((PLAYER.speed * WARP_STEP) / speed) * 0.6;
  const low = FIELD.left + halfWidth + 4;
  const high = FIELD.right - halfWidth - 4;
  const bodyRows = Math.round((WARP_SECONDS * speed) / WARP_STEP);

  const centers = Array.from({ length: START_ROWS }, () => WORLD_WIDTH / 2);
  let center = WORLD_WIDTH / 2;
  let direction = rng.sign();
  while (centers.length < START_ROWS + bodyRows) {
    const rows = rng.int(4, Math.max(5, 11 - level));
    const slope = direction * maxSlope * rng.range(0.35 + Math.min(level, 8) * 0.05, 1);
    for (let i = 0; i < rows; i++) {
      center = clamp(center + slope, low, high);
      centers.push(center);
    }
    direction =
      center >= high
        ? -1
        : center <= low
          ? 1
          : rng.chance(0.75)
            ? (-direction as 1 | -1)
            : direction;
  }
  for (let i = 0; i < END_ROWS; i++) centers.push(center);

  // A moving average rounds off the corners (and can only make slopes gentler).
  const smooth = centers.map((_, i) => {
    const window = centers.slice(Math.max(0, i - 2), i + 3);
    return window.reduce((sum, value) => sum + value, 0) / window.length;
  });

  return {
    centers: smooth,
    halfWidth,
    speed,
    length: (centers.length - END_ROWS / 2) * WARP_STEP,
  };
}

/** Tunnel centre at an arbitrary distance (linear interpolation). */
export function warpCenterAt(track: WarpTrack, distance: number): number {
  const position = clamp(distance / WARP_STEP, 0, track.centers.length - 1);
  const index = Math.floor(position);
  const a = track.centers[index]!;
  const b = track.centers[Math.min(index + 1, track.centers.length - 1)]!;
  return a + (b - a) * (position - index);
}

/** True if a ship at horizontal position `x` touches the tunnel walls. */
export function hitsWall(track: WarpTrack, distance: number, x: number): boolean {
  const clearance = track.halfWidth - PLAYER.hitHalfWidth;
  return [-PLAYER.hitHalfHeight, 0, PLAYER.hitHalfHeight].some(
    (offset) => Math.abs(x - warpCenterAt(track, distance + offset)) > clearance,
  );
}
