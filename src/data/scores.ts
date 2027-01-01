import { TOTAL_LEVELS } from '../game/constants';
import type { KeyValueStore } from './storage';

export interface HighScore {
  name: string;
  score: number;
  level: number;
}

export const MAX_HIGH_SCORES = 10;
const SCORES_KEY = 'level64.highscores';
/** Table saved when every score was ten times bigger. */
const LEGACY_SCORES_KEY = 'level64.scores';
const PROGRESS_KEY = 'level64.progress';

/** Scores saved when levels were called rounds still store the number as `round`. */
const upgrade = (value: unknown): unknown => {
  if (typeof value !== 'object' || value === null || !('round' in value)) return value;
  const { round, ...entry } = value;
  return { level: round, ...entry };
};

const isHighScore = (value: unknown): value is HighScore => {
  const entry = value as Partial<HighScore> | null;
  return (
    typeof entry?.name === 'string' && Number.isFinite(entry.score) && Number.isFinite(entry.level)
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
    const saved = this.store.read(SCORES_KEY);
    const raw = saved ?? this.store.read(LEGACY_SCORES_KEY);
    const scale = saved === undefined ? 10 : 1;
    return (Array.isArray(raw) ? raw.map(upgrade).filter(isHighScore) : [])
      .map((entry) => ({ ...entry, score: Math.round(entry.score / scale) }))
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

  /** Furthest level ever reached, used by "continue". */
  reached(): number {
    const level = this.store.read(PROGRESS_KEY);
    return typeof level === 'number' && Number.isInteger(level)
      ? Math.min(TOTAL_LEVELS, Math.max(1, level))
      : 1;
  }

  /** Erases the high score table and the level reached. */
  reset(): void {
    this.store.remove(SCORES_KEY);
    this.store.remove(LEGACY_SCORES_KEY);
    this.store.remove(PROGRESS_KEY);
  }

  recordLevel(level: number): void {
    if (level > this.reached()) this.store.write(PROGRESS_KEY, level);
  }
}
