import { RULES } from './constants';

/** Score, spare ships, phasor charges and gems of the current run. */
export class Inventory {
  score = 0;
  spareShips: number = RULES.startingSpareShips;
  phasors: number = RULES.startingPhasors;
  gems = 0;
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

  /** Spends a full set of gems. Returns false when some are still missing. */
  redeemGems(): boolean {
    if (this.gems < RULES.gemsPerBonus) return false;
    this.gems -= RULES.gemsPerBonus;
    return true;
  }

  /** Consumes a spare ship after a death. Returns false when none is left. */
  loseShip(): boolean {
    if (this.spareShips === 0) return false;
    this.spareShips--;
    this.phasors = RULES.startingPhasors;
    return true;
  }
}
