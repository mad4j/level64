import { describe, expect, it } from 'vitest';
import { MAX_HIGH_SCORES, ScoreBoard } from '../../src/data/scores';
import { defaultSettings, loadSettings, saveSettings } from '../../src/data/settings';
import { createStore } from '../../src/data/storage';
import { TOTAL_LEVELS } from '../../src/game/constants';

const memoryStorage = (initial: Record<string, string> = {}): Storage => {
  const data = new Map(Object.entries(initial));
  return {
    get length() {
      return data.size;
    },
    clear: () => {
      data.clear();
    },
    key: (index) => [...data.keys()][index] ?? null,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
};

const storeFor = (storage = memoryStorage()) => createStore(() => storage);

describe('storage', () => {
  it('ignores corrupted data and unavailable storage', () => {
    expect(storeFor(memoryStorage({ key: '{oops' })).read('key')).toBeUndefined();

    const blocked = createStore(() => {
      throw new Error('SecurityError');
    });
    expect(blocked.read('key')).toBeUndefined();
    expect(() => {
      blocked.write('key', 1);
    }).not.toThrow();
  });
});

describe('score board', () => {
  it('keeps only the best entries, sorted, with clean initials', () => {
    const board = new ScoreBoard(storeFor());
    for (let i = 1; i <= MAX_HIGH_SCORES + 2; i++) {
      board.add({ name: 'm<d4j', score: i * 100, level: i });
    }

    const list = board.list();
    expect(list).toHaveLength(MAX_HIGH_SCORES);
    expect(list[0]).toEqual({ name: 'MD4', score: 1200, level: 12 });
    expect(board.best()).toBe(1200);
    expect(board.qualifies(300)).toBe(false);
    expect(board.qualifies(301)).toBe(true);
  });

  it('never accepts an empty score and discards malformed entries', () => {
    const board = new ScoreBoard(
      storeFor(memoryStorage({ 'level64.scores': '[null, 3, {"name": "A"}]' })),
    );
    expect(board.list()).toEqual([]);
    expect(board.qualifies(0)).toBe(false);
  });

  it('divides by ten the scores saved with the old scale, only once', () => {
    const storage = memoryStorage({ 'level64.scores': '[{"name":"OLD","score":5000,"level":7}]' });
    const board = new ScoreBoard(storeFor(storage));
    expect(board.best()).toBe(500);

    board.add({ name: 'NEW', score: 900, level: 9 });
    expect(board.list().map((entry) => entry.score)).toEqual([900, 500]);

    board.reset();
    expect(board.list()).toEqual([]);
  });

  it('keeps scores saved when levels were called rounds', () => {
    const board = new ScoreBoard(
      storeFor(memoryStorage({ 'level64.scores': '[{"name":"OLD","score":5000,"round":7}]' })),
    );
    expect(board.list()).toEqual([{ name: 'OLD', score: 500, level: 7 }]);

    board.add({ name: 'NEW', score: 900, level: 9 });
    expect(board.list()).toEqual([
      { name: 'NEW', score: 900, level: 9 },
      { name: 'OLD', score: 500, level: 7 },
    ]);
  });

  it('only moves the continue point forward, within the game', () => {
    const board = new ScoreBoard(storeFor());
    board.recordLevel(9);
    board.recordLevel(3);
    expect(board.reached()).toBe(9);
    board.recordLevel(999);
    expect(board.reached()).toBe(TOTAL_LEVELS);
  });
});

describe('settings', () => {
  it('round-trips and repairs invalid values', () => {
    const store = storeFor();
    saveSettings(store, { ...defaultSettings(['it-IT']), sound: false, mono: true, volume: 9 });

    const loaded = loadSettings(store, ['en-US']);
    expect(loaded).toMatchObject({ sound: false, mono: true, volume: 1, language: 'it' });

    store.write('level64.settings', { volume: 'loud', language: 'xx' });
    expect(loadSettings(store, ['en-US'])).toEqual(defaultSettings(['en-US']));
  });
});

describe('reset', () => {
  it('erases high scores and the level reached', () => {
    const board = new ScoreBoard(storeFor());
    board.add({ name: 'ABC', score: 100, level: 2 });
    board.recordLevel(9);
    board.reset();
    expect(board.list()).toEqual([]);
    expect(board.reached()).toBe(1);
  });
});
