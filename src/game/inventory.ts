import { RULES } from './constants';

/** Score, spare ships and phasor charges of the current run. */
export class Inventory {
  score = 0;
  spareShips: number = RULES.startingSpareShips;
  phasors: number = RULES.startingPhasors;
  private nextBonus: number = RULES.bonusEvery;

  /** Adds points and returns how many bonus ships were earned by doing so. */
  addScore(points: number): number {
    this.score += points;
    let earned = 0;
    while (this.score >= this.nextBonus) {
      this.nextBonus += RULES.bonusEvery;
      this.spareShips = Math.min(RULES.maxSpareShips, this.spareShips + 1);
      this.addPhasor();
      earned++;
    }
    return earned;
  }

  addPhasor(): void {
    this.phasors = Math.min(RULES.maxPhasors, this.phasors + 1);
  }

  /** Consumes a spare ship after a death. Returns false when none is left. */
  loseShip(): boolean {
    if (this.spareShips === 0) return false;
    this.spareShips--;
    this.phasors = RULES.startingPhasors;
    return true;
  }
}
