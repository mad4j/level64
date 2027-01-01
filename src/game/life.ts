/** Conway's Game of Life on a bounded grid, whose cells are numbered row by row. */
import { LIFE } from './constants';

/**
 * The starting colony, made of the classics: two gliders, blinkers, a pulsar, a toad,
 * a beacon, blocks and beehives.
 */
const COLONY = [
  '.#....................#.',
  '..#..................#..',
  '###..................###',
  '........................',
  '.......###...###........',
  '........................',
  '.....#....#.#....#......',
  '.....#....#.#....#......',
  '.....#....#.#....#......',
  '.......###...###........',
  '........................',
  '.......###...###........',
  '.....#....#.#....#......',
  '.....#....#.#....#......',
  '.....#....#.#....#......',
  '........................',
  '.......###...###........',
  '........................',
  '..##......###.......##..',
  '.#..#....###.......#..#.',
  '..##................##..',
  '........................',
];

export function seedColony(): number[] {
  return COLONY.flatMap((line, row) =>
    Array.from(line).flatMap((char, column) => (char === '#' ? [row * LIFE.columns + column] : [])),
  );
}

/** Applies rule B3/S23: a cell is born with 3 neighbours and survives with 2 or 3. */
export function nextGeneration(alive: ReadonlySet<number>): Set<number> {
  const neighbours = new Map<number, number>();
  for (const cell of alive) {
    const column = cell % LIFE.columns;
    const row = Math.floor(cell / LIFE.columns);
    for (let y = Math.max(0, row - 1); y <= Math.min(LIFE.rows - 1, row + 1); y++) {
      for (let x = Math.max(0, column - 1); x <= Math.min(LIFE.columns - 1, column + 1); x++) {
        const other = y * LIFE.columns + x;
        if (other !== cell) neighbours.set(other, (neighbours.get(other) ?? 0) + 1);
      }
    }
  }
  const next = new Set<number>();
  for (const [cell, count] of neighbours) {
    if (count === 3 || (count === 2 && alive.has(cell))) next.add(cell);
  }
  return next;
}
