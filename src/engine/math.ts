export const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

export const distanceSquared = (ax: number, ay: number, bx: number, by: number): number =>
  (ax - bx) ** 2 + (ay - by) ** 2;

/** Axis aligned overlap of two boxes described by centre and half extents. */
export const overlaps = (
  ax: number,
  ay: number,
  ahw: number,
  ahh: number,
  bx: number,
  by: number,
  bhw: number,
  bhh: number,
): boolean => Math.abs(ax - bx) < ahw + bhw && Math.abs(ay - by) < ahh + bhh;
