import { clamp } from '../engine/math';
import type { InputFrame } from '../game/types';

type Action = 'left' | 'right' | 'up' | 'down' | 'fire' | 'phasor' | 'selfDestruct';

const KEY_BINDINGS: Readonly<Record<string, Action>> = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  Space: 'fire',
  KeyZ: 'fire',
  KeyJ: 'fire',
  F1: 'fire',
  KeyX: 'phasor',
  KeyK: 'phasor',
  ShiftLeft: 'phasor',
  ShiftRight: 'phasor',
  F2: 'phasor',
  Backspace: 'selfDestruct',
};

const PAUSE_KEYS = new Set(['KeyP', 'Escape']);
const MUTE_KEYS = new Set(['KeyM', 'F9', 'F10']);
const DEAD_ZONE = 0.22;
/** Fastest the ship may follow a finger, in world units per second. */
const MAX_DRAG_SPEED = 420;

/** Fields that consume the keyboard. Sliders and buttons leave shortcuts working. */
export const isTextField = (target: EventTarget | null): boolean =>
  target instanceof HTMLInputElement && target.type === 'text';

export interface InputOptions {
  /** True while a level is being played (and keys must not scroll the page). */
  isActive: () => boolean;
  sensitivity: () => number;
  autoFire: () => boolean;
  /** World units covered by one CSS pixel. */
  worldPerPixel: () => number;
  onPause: () => void;
  onMute: () => void;
  /** Gamepad navigation of the menus. */
  onMenu: (action: 'up' | 'down' | 'select') => void;
}

/** Merges keyboard, pointer and gamepad into one InputFrame per simulation step. */
export class InputController {
  private readonly held = new Set<string>();
  private fireHeld = false;
  private phasorQueued = false;
  private selfDestructQueued = false;
  private dragX = 0;
  private dragY = 0;
  private pointer: { id: number; x: number; y: number; mouse: boolean } | null = null;
  private usingTouch = window.matchMedia('(pointer: coarse)').matches;
  private pad = { x: 0, y: 0, fire: false, phasor: false, pause: false };

  constructor(
    surface: HTMLElement,
    private readonly options: InputOptions,
  ) {
    window.addEventListener('keydown', (e) => {
      this.onKeyDown(e);
    });
    window.addEventListener('keyup', (e) => this.held.delete(e.code));
    window.addEventListener('blur', () => {
      this.reset();
    });

    surface.addEventListener('pointerdown', (e) => {
      if (!options.isActive()) return;
      e.preventDefault();
      this.usingTouch = e.pointerType === 'touch';
      if (this.pointer) {
        this.phasorQueued = true;
        return;
      }
      if (e.button === 2) {
        this.phasorQueued = true;
        return;
      }
      surface.setPointerCapture(e.pointerId);
      this.pointer = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        mouse: e.pointerType === 'mouse',
      };
    });
    surface.addEventListener('pointermove', (e) => {
      const pointer = this.pointer;
      if (pointer?.id !== e.pointerId) return;
      if (pointer.mouse) {
        // A second mouse button arrives as a move event, not as a new pointer.
        if (e.button === 2 && (e.buttons & 2) !== 0) this.phasorQueued = true;
        if ((e.buttons & 1) === 0) {
          this.pointer = null;
          return;
        }
      }
      const ratio = options.worldPerPixel() * options.sensitivity();
      this.dragX += (e.clientX - pointer.x) * ratio;
      this.dragY += (e.clientY - pointer.y) * ratio;
      pointer.x = e.clientX;
      pointer.y = e.clientY;
    });
    const release = (e: PointerEvent): void => {
      if (this.pointer?.id === e.pointerId) this.pointer = null;
    };
    surface.addEventListener('pointerup', release);
    surface.addEventListener('pointercancel', release);
    surface.addEventListener('contextmenu', (e) => {
      e.preventDefault();
    });
  }

  /** Holds or releases the on-screen fire button. */
  holdFire(held: boolean): void {
    this.fireHeld = held;
  }

  /** Fires a phasor on the next step (used by the on-screen button). */
  queuePhasor(): void {
    this.phasorQueued = true;
  }

  reset(): void {
    this.held.clear();
    this.fireHeld = false;
    this.phasorQueued = false;
    this.selfDestructQueued = false;
    this.dragX = 0;
    this.dragY = 0;
    this.pointer = null;
  }

  /** Reads the gamepad; call once per rendered frame. */
  poll(): void {
    const gamepad = navigator.getGamepads().find((g) => g !== null);
    if (!gamepad) {
      this.pad = { x: 0, y: 0, fire: false, phasor: false, pause: false };
      return;
    }
    const pressed = (index: number): boolean => gamepad.buttons[index]?.pressed ?? false;
    const axis = (index: number): number => {
      const value = gamepad.axes[index] ?? 0;
      return Math.abs(value) < DEAD_ZONE ? 0 : value;
    };
    const phasor = pressed(1) || pressed(2);
    const pause = pressed(9);
    if (phasor && !this.pad.phasor) this.phasorQueued = true;
    if (pause && !this.pad.pause) this.options.onPause();
    const x = axis(0) + (pressed(15) ? 1 : 0) - (pressed(14) ? 1 : 0);
    const y = axis(1) + (pressed(13) ? 1 : 0) - (pressed(12) ? 1 : 0);
    if (y < -0.5 && this.pad.y >= -0.5) this.options.onMenu('up');
    if (y > 0.5 && this.pad.y <= 0.5) this.options.onMenu('down');
    if (pressed(0) && !this.pad.fire) this.options.onMenu('select');
    this.pad = { x, y, fire: pressed(0), phasor, pause };
  }

  /** Returns the input for one simulation step and consumes one-shot actions. */
  sample(dt: number): InputFrame {
    const actions = new Set(Array.from(this.held, (code) => KEY_BINDINGS[code]));
    const limit = MAX_DRAG_SPEED * dt;
    const dragX = clamp(this.dragX, -limit, limit);
    const dragY = clamp(this.dragY, -limit, limit);
    // Keep a little backlog so quick swipes are not lost, but never drift.
    this.dragX = clamp(this.dragX - dragX, -limit * 4, limit * 4);
    this.dragY = clamp(this.dragY - dragY, -limit * 4, limit * 4);

    const frame: InputFrame = {
      moveX: Number(actions.has('right')) - Number(actions.has('left')) + this.pad.x,
      moveY: Number(actions.has('down')) - Number(actions.has('up')) + this.pad.y,
      dragX,
      dragY,
      fire:
        actions.has('fire') ||
        this.fireHeld ||
        this.pad.fire ||
        (this.pointer?.mouse ?? false) ||
        (this.usingTouch && this.options.autoFire()),
      phasor: this.phasorQueued,
      selfDestruct: this.selfDestructQueued,
    };
    this.phasorQueued = false;
    this.selfDestructQueued = false;
    return frame;
  }

  private onKeyDown(event: KeyboardEvent): void {
    if (isTextField(event.target)) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (PAUSE_KEYS.has(event.code)) {
      event.preventDefault();
      if (!event.repeat) this.options.onPause();
      return;
    }
    if (MUTE_KEYS.has(event.code)) {
      event.preventDefault();
      if (!event.repeat) this.options.onMute();
      return;
    }
    const action = KEY_BINDINGS[event.code];
    if (!action || !this.options.isActive()) return;
    event.preventDefault();
    this.usingTouch = false;
    this.held.add(event.code);
    if (event.repeat) return;
    if (action === 'phasor') this.phasorQueued = true;
    if (action === 'selfDestruct') this.selfDestructQueued = true;
  }
}
