/** JSON persistence that never throws (private mode, quota, corrupted data). */
export interface KeyValueStore {
  read(key: string): unknown;
  write(key: string, value: unknown): void;
}

export function createStore(storage: () => Storage = () => window.localStorage): KeyValueStore {
  return {
    read(key) {
      try {
        const text = storage().getItem(key);
        return text === null ? undefined : (JSON.parse(text) as unknown);
      } catch {
        return undefined;
      }
    },
    write(key, value) {
      try {
        storage().setItem(key, JSON.stringify(value));
      } catch {
        // Persistence is optional: the game keeps working without it.
      }
    },
  };
}
