import { RULES } from './constants';

/** Score, spare ships, phasor charges and gems of the current run. */
export class Inventory {
  score = 0;
  spareShips: number = RULES.startingSpareShips;
  phasors: number = RULES.startingPhasors;
  gems = 0;
  private nextBonus: number = RULES.bonusEvery;

  /**
   * Adds points and returns how many bonus ships were earned by doing so. Those not fitting in a
   * full fleet are `converted` into more points, which may in turn earn further ones.
   */
  addScore(points: number): { ships: number; converted: number } {
    this.score += points;
    let ships = 0;
    let converted = 0;
    while (this.score >= this.nextBonus) {
      this.nextBonus += RULES.bonusEvery;
      if (this.spareShips < RULES.maxSpareShips) {
        this.spareShips++;
        ships++;
      } else {
        this.score += RULES.fullShipBonus;
        converted++;
      }
    }
    return { ships, converted };
  }

  /** Returns false when there is no room for another charge. */
  addPhasor(): boolean {
    if (this.phasors >= RULES.maxPhasors) return false;
    this.phasors++;
    return true;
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
