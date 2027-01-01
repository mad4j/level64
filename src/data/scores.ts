import { TOTAL_ROUNDS } from '../game/constants';
import type { KeyValueStore } from './storage';

export interface HighScore {
  name: string;
  score: number;
  round: number;
}

export const MAX_HIGH_SCORES = 10;
const SCORES_KEY = 'level64.scores';
const PROGRESS_KEY = 'level64.progress';

const isHighScore = (value: unknown): value is HighScore => {
  const entry = value as Partial<HighScore> | null;
  return (
    typeof entry?.name === 'string' && Number.isFinite(entry.score) && Number.isFinite(entry.round)
  );
};

export const sanitizeName = (name: string): string =>
  name
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, '')
    .trim()
    .slice(0, 3) || '???';

export class ScoreBoard {
  constructor(private readonly store: KeyValueStore) {}

  list(): HighScore[] {
    const raw = this.store.read(SCORES_KEY);
    return (Array.isArray(raw) ? raw.filter(isHighScore) : [])
      .sort((a, b) => b.score - a.score)
      .slice(0, MAX_HIGH_SCORES);
  }

  best(): number {
    return this.list()[0]?.score ?? 0;
  }

  qualifies(score: number): boolean {
    const list = this.list();
    return score > 0 && (list.length < MAX_HIGH_SCORES || score > list[list.length - 1]!.score);
  }

  add(entry: HighScore): void {
    const list = [...this.list(), { ...entry, name: sanitizeName(entry.name) }]
      .sort((a, b) => b.score - a.score)
      .slice(0, MAX_HIGH_SCORES);
    this.store.write(SCORES_KEY, list);
  }

  /** Furthest round ever reached, used by "continue". */
  reached(): number {
    const round = this.store.read(PROGRESS_KEY);
    return typeof round === 'number' && Number.isInteger(round)
      ? Math.min(TOTAL_ROUNDS, Math.max(1, round))
      : 1;
  }

  recordRound(round: number): void {
    if (round > this.reached()) this.store.write(PROGRESS_KEY, round);
  }
}
