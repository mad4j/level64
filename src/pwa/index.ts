import { registerSW } from 'virtual:pwa-register';

interface InstallPromptEvent extends Event {
  prompt(): Promise<unknown>;
}

export interface PwaState {
  /** Set when the browser offers installation. */
  install: (() => void) | null;
  /** Set when a new version is waiting to be activated. */
  update: (() => void) | null;
  /** iOS has no install prompt, so a hint is shown instead. */
  iosHint: boolean;
}

/** Wires up the service worker and the install prompt; `onChange` refreshes the menu. */
export function setupPwa(onChange: () => void): PwaState {
  const standalone = window.matchMedia('(display-mode: standalone), (display-mode: fullscreen)');
  // iPadOS identifies itself as a Mac, but Macs have no touch screen.
  const ios =
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1);
  const state: PwaState = { install: null, update: null, iosHint: ios && !standalone.matches };

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    state.install = () => {
      void (event as InstallPromptEvent).prompt();
      state.install = null;
      onChange();
    };
    onChange();
  });
  window.addEventListener('appinstalled', () => {
    state.install = null;
    onChange();
  });

  const apply = registerSW({
    onNeedRefresh() {
      state.update = () => void apply(true);
      onChange();
    },
  });
  return state;
}

/** Keeps the screen awake while playing, where supported. */
export function createWakeLock(): (active: boolean) => void {
  let sentinel: WakeLockSentinel | null = null;
  let wanted = false;
  return (active) => {
    wanted = active;
    if (!('wakeLock' in navigator)) return;
    if (!active) {
      void sentinel?.release();
      sentinel = null;
      return;
    }
    navigator.wakeLock.request('screen').then(
      (lock) => {
        if (wanted) sentinel = lock;
        else void lock.release();
      },
      () => undefined,
    );
  };
}
