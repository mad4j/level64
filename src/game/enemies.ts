import { spriteSize } from '../content/sprites';
import { SPECIES } from './species';
import type { Enemy, SpeciesId } from './types';

export function createEnemy(
  id: number,
  species: SpeciesId,
  x: number,
  y: number,
  index: number,
): Enemy {
  const def = SPECIES[species];
  const { w, h } = spriteSize(def.sprite);
  return {
    id,
    species,
    x,
    y,
    vx: 0,
    vy: 0,
    homeX: x,
    homeY: y,
    halfW: w / 2 - 0.5,
    halfH: h / 2 - 0.5,
    index,
    age: 0,
    timer: 0,
    mode: 'formation',
    hp: def.hp,
    visible: true,
    palette: index % def.palettes.length,
    flash: 0,
  };
}
