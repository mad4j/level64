import { detectLanguage, LANGUAGES, type Language } from '../i18n';
import type { KeyValueStore } from './storage';

export interface Settings {
  sound: boolean;
  music: boolean;
  /** 0..1 */
  volume: number;
  crt: boolean;
  /** White background with shades of grey. */
  mono: boolean;
  vibration: boolean;
  autoFire: boolean;
  /** Finger-to-ship movement ratio. */
  sensitivity: number;
  language: Language;
}

const KEY = 'level64.settings';

export const defaultSettings = (languages: readonly string[]): Settings => ({
  sound: true,
  music: true,
  volume: 0.7,
  crt: true,
  mono: false,
  vibration: true,
  autoFire: true,
  sensitivity: 1.25,
  language: detectLanguage(languages),
});

const number = (value: unknown, min: number, max: number, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;

const flag = (value: unknown, fallback: boolean): boolean =>
  typeof value === 'boolean' ? value : fallback;

/** Loads settings, ignoring anything missing or malformed. */
export function loadSettings(store: KeyValueStore, languages: readonly string[]): Settings {
  const defaults = defaultSettings(languages);
  const raw = store.read(KEY);
  const data = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  return {
    sound: flag(data.sound, defaults.sound),
    music: flag(data.music, defaults.music),
    volume: number(data.volume, 0, 1, defaults.volume),
    crt: flag(data.crt, defaults.crt),
    mono: flag(data.mono, defaults.mono),
    vibration: flag(data.vibration, defaults.vibration),
    autoFire: flag(data.autoFire, defaults.autoFire),
    sensitivity: number(data.sensitivity, 0.75, 2, defaults.sensitivity),
    language: LANGUAGES.find((l) => l === data.language) ?? defaults.language,
  };
}

export const saveSettings = (store: KeyValueStore, settings: Settings): void => {
  store.write(KEY, settings);
};
