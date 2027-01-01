import type { Rng } from '../engine/rng';
import { FIELD, WORLD_WIDTH } from './constants';
import type { FormationId } from './types';

export interface Slot {
  x: number;
  y: number;
}

const CENTER = WORLD_WIDTH / 2;

function rows(count: number, perRow: number[], top: number, gapX: number, gapY: number): Slot[] {
  const slots: Slot[] = [];
  let row = 0;
  while (slots.length < count) {
    const size = Math.min(perRow[row % perRow.length]!, count - slots.length);
    const start = CENTER - ((size - 1) * gapX) / 2;
    for (let i = 0; i < size; i++) slots.push({ x: start + i * gapX, y: top + row * gapY });
    row++;
  }
  return slots;
}

/** Home positions for `count` enemies in the given shape. All slots stay inside the field. */
export function formationSlots(shape: FormationId, count: number, rng: Rng): Slot[] {
  const top = FIELD.top + 16;
  switch (shape) {
    case 'grid':
      return rows(count, [7, 6], top, 23, 18);
    case 'lines':
      return rows(count, [9, 8], top, 19, 20);
    case 'columns':
      return rows(count, [6], top, 28, 22);
    case 'vee': {
      const slots: Slot[] = [{ x: CENTER, y: top + 54 }];
      for (let i = 1; slots.length < count; i++) {
        const dx = i * 9.5;
        const y = top + 54 - ((i - 1) % 5) * 11 - Math.floor((i - 1) / 5) * 8;
        slots.push({ x: CENTER - dx, y });
        if (slots.length < count) slots.push({ x: CENTER + dx, y });
      }
      return slots;
    }
    case 'ring': {
      const inner = Math.floor(count / 3);
      const outer = count - inner;
      const ring = (n: number, rx: number, ry: number): Slot[] =>
        Array.from({ length: n }, (_, i) => {
          const angle = (i / n) * Math.PI * 2;
          return { x: CENTER + Math.cos(angle) * rx, y: top + 44 + Math.sin(angle) * ry };
        });
      return [...ring(outer, 74, 40), ...ring(inner, 36, 20)];
    }
    case 'scatter': {
      const slots: Slot[] = [];
      let attempts = 0;
      while (slots.length < count) {
        const x = rng.range(FIELD.left + 10, FIELD.right - 10);
        const y = rng.range(top, top + 96);
        const crowded = slots.some((s) => Math.abs(s.x - x) < 16 && Math.abs(s.y - y) < 12);
        // Relax the spacing rule after many attempts so this can never loop forever.
        if (!crowded || attempts++ > 500) slots.push({ x, y });
      }
      return slots;
    }
    case 'chain':
      return Array.from({ length: count }, (_, i) => ({
        x: CENTER + Math.sin(i * 0.45) * 70,
        y: top + (i % 12) * 6,
      }));
  }
}
