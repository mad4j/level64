import { Music, type Track } from '../audio/music';
import { playSound } from '../audio/sfx';
import { Synth } from '../audio/synth';
import { ScoreBoard } from '../data/scores';
import { defaultSettings, loadSettings, saveSettings, type Settings } from '../data/settings';
import { createStore } from '../data/storage';
import { startLoop } from '../engine/loop';
import { WORLD_WIDTH } from '../game/constants';
import type { GameEvent, LevelDef } from '../game/types';
import { World } from '../game/world';
import { translator, type Translate } from '../i18n';
import { InputController, isTextField } from '../input/controller';
import { createWakeLock, setupPwa, type PwaState } from '../pwa';
import { Renderer } from '../render/renderer';
import { moveFocus, renderScreen, type ScreenContext, type ScreenId } from '../ui/screens';

const query = (selector: string): HTMLElement => {
  const element = document.querySelector<HTMLElement>(selector);
  if (!element) throw new Error(`Missing element ${selector}`);
  return element;
};

/** Connects the simulation to the screen, speakers, controls and menus. */
export class App {
  private readonly root = query('#app');
  private readonly overlay = query('#overlay');
  private readonly store = createStore();
  private readonly scores = new ScoreBoard(this.store);
  private readonly settings: Settings = loadSettings(this.store, navigator.languages);
  private readonly t: Translate = translator(() => this.settings.language);
  private readonly synth = new Synth();
  private readonly music = new Music(this.synth);
  private readonly world = new World();
  private readonly renderer: Renderer;
  private readonly input: InputController;
  private readonly pwa: PwaState;
  private readonly wakeLock = createWakeLock();
  private screen: ScreenId = 'title';
  private history: ScreenId[] = [];
  private recordPending = false;
  /** Test runs from the hidden level selector leave no trace in scores and progress. */
  private wizard = false;

  constructor() {
    const stage = query('#stage');
    const canvas = query('#screen') as HTMLCanvasElement;
    this.renderer = new Renderer(canvas, stage, this.t);
    this.input = new InputController(query('#game'), {
      isActive: () => this.screen === 'playing',
      sensitivity: () => this.settings.sensitivity,
      autoFire: () => this.settings.autoFire,
      worldPerPixel: () => WORLD_WIDTH / (canvas.clientWidth || WORLD_WIDTH),
      onPause: () => {
        this.togglePause();
      },
      onMute: () => {
        const audible = this.settings.sound || this.settings.music;
        this.change({ sound: !audible, music: !audible });
      },
      onMenu: (action) => {
        if (this.screen === 'playing') return;
        if (action === 'select') (document.activeElement as HTMLElement | null)?.click();
        else moveFocus(this.overlay, action === 'down' ? 1 : -1);
      },
    });
    this.pwa = setupPwa(() => {
      if (this.screen === 'title') this.render();
    });

    this.bindControls();
    this.bindPage(stage);
    this.applySettings();
    this.show('title');
    startLoop(
      (dt) => {
        this.step(dt);
      },
      (dt) => {
        this.draw(dt);
      },
    );
  }

  private bindControls(): void {
    const pause = query('#btn-pause');
    const phasor = query('#btn-phasor');
    const fire = query('#btn-fire');
    for (const control of [pause, phasor, fire]) {
      control.addEventListener('pointerdown', (event) => {
        event.stopPropagation();
        event.preventDefault();
        if (control === phasor) this.input.queuePhasor();
        if (control === fire) this.input.holdFire(true);
      });
    }
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      fire.addEventListener(type, () => {
        this.input.holdFire(false);
      });
    }
    pause.addEventListener('click', () => {
      this.togglePause();
    });
  }

  private bindPage(stage: HTMLElement): void {
    const unlock = (): void => {
      this.synth.unlock();
    };
    // Touch input only counts as a user gesture once the finger is lifted.
    for (const type of ['pointerdown', 'pointerup', 'keydown']) {
      window.addEventListener(type, unlock, { capture: true });
    }
    window.addEventListener('keydown', (event) => {
      if (this.screen === 'playing' || isTextField(event.target)) return;
      if (event.code === 'ArrowDown') moveFocus(this.overlay, 1);
      else if (event.code === 'ArrowUp') moveFocus(this.overlay, -1);
      else return;
      event.preventDefault();
    });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        if (this.synth.context) this.synth.unlock();
        return;
      }
      if (this.screen === 'playing') this.togglePause();
      this.synth.suspend();
    });
    new ResizeObserver(() => {
      this.renderer.resize();
    }).observe(stage);
  }

  private step(dt: number): void {
    if (this.screen !== 'playing') return;
    this.world.update(dt, this.input.sample(dt));
    for (const event of this.world.drainEvents()) this.handle(event);
  }

  private draw(dt: number): void {
    this.input.poll();
    const inGame = this.screen !== 'title' && this.history[0] !== 'title';
    const frozen = this.screen === 'paused' || this.history.includes('paused');
    this.renderer.render(inGame ? this.world : null, frozen ? 0 : dt, this.scores.best());
    const { dataset } = this.root;
    if (dataset.phase !== this.world.phase) dataset.phase = this.world.phase;
  }

  private handle(event: GameEvent): void {
    this.renderer.handle(event);
    playSound(this.synth, event);
    switch (event.type) {
      case 'levelStart':
        this.root.dataset.level = String(event.level);
        if (!this.wizard) this.scores.recordLevel(event.level);
        this.music.play(this.trackFor(event.kind));
        break;
      case 'playerDeath':
        this.vibrate([90, 40, 160]);
        break;
      case 'phasor':
        this.vibrate(45);
        break;
      case 'gameOver':
        this.finish('over');
        break;
      case 'victory':
        this.finish('victory');
        break;
      case 'wizardDone':
        this.show('title');
        this.open('wizard');
        break;
      default:
        break;
    }
  }

  private trackFor(kind: LevelDef['kind']): Track {
    if (kind === 'trench') return 'warp';
    return kind === 'warp' || kind === 'boss' ? kind : 'game';
  }

  private finish(screen: 'over' | 'victory'): void {
    this.recordPending = !this.wizard && this.scores.qualifies(this.world.inventory.score);
    this.show(screen);
  }

  private play(level: number, bonus: number | null = null, wizard = false): void {
    this.wizard = wizard;
    this.synth.unlock();
    this.renderer.reset();
    this.input.reset();
    this.history = [];
    this.world.newGame(level, bonus, wizard);
    this.show('playing');
    for (const event of this.world.drainEvents()) this.handle(event);
  }

  private togglePause(): void {
    if (this.screen === 'playing') {
      this.show('paused');
    } else if (this.screen === 'paused') {
      this.resume();
    } else if (this.history.length > 0) {
      this.back();
    }
  }

  private resume(): void {
    this.input.reset();
    this.show('playing');
    this.music.play(this.trackFor(this.world.def.kind));
  }

  private open(screen: ScreenId): void {
    this.history.push(this.screen);
    this.show(screen);
  }

  private back(): void {
    this.show(this.history.pop() ?? 'title');
  }

  private show(screen: ScreenId): void {
    this.screen = screen;
    if (screen === 'title') this.history = [];
    this.root.dataset.screen = screen;
    this.wakeLock(screen === 'playing');
    if (screen === 'title') this.music.play('title');
    else if (screen === 'paused' || screen === 'over' || screen === 'victory') this.music.stop();
    this.render();
  }

  private render(): void {
    const active = document.activeElement as HTMLElement | null;
    active?.blur();
    renderScreen(this.overlay, this.screen, this.context());
    const focus = (): void => {
      this.overlay
        .querySelector<HTMLElement>('input[type="text"], .btn.primary')
        ?.focus({ preventScroll: true });
    };
    // A held fire button must not skip the end-of-game screen by accident.
    if (['over', 'victory', 'wizard'].includes(this.screen)) setTimeout(focus, 900);
    else focus();
  }

  private context(): ScreenContext {
    return {
      t: this.t,
      settings: this.settings,
      pwa: this.pwa,
      scores: () => this.scores.list(),
      reached: () => this.scores.reached(),
      summary: () => {
        const { shots, hits } = this.world.totalStats;
        return {
          score: this.world.inventory.score,
          level: this.world.level,
          accuracy: shots === 0 ? 0 : Math.round((hits / shots) * 100),
        };
      },
      isRecord: () => this.recordPending,
      play: (level) => {
        this.play(level);
      },
      playWizard: (level, bonus) => {
        this.play(level, bonus, true);
      },
      resume: () => {
        this.resume();
      },
      quit: () => {
        this.show('title');
      },
      open: (screen) => {
        this.open(screen);
      },
      back: () => {
        this.back();
      },
      saveScore: (name) => {
        if (!this.recordPending) return;
        this.recordPending = false;
        const { inventory, level } = this.world;
        this.scores.add({ name, score: inventory.score, level });
        this.open('scores');
      },
      change: (settings) => {
        this.change(settings);
      },
      resetData: () => {
        this.scores.reset();
        this.recordPending = false;
        this.change(defaultSettings(navigator.languages));
      },
    };
  }

  private change(settings: Partial<Settings>): void {
    Object.assign(this.settings, settings);
    saveSettings(this.store, this.settings);
    this.applySettings();
    if (this.screen === 'playing') return;
    const index = Array.from(this.overlay.querySelectorAll('button, input')).indexOf(
      document.activeElement!,
    );
    this.render();
    this.overlay.querySelectorAll<HTMLElement>('button, input')[index]?.focus();
  }

  private applySettings(): void {
    const { volume, sound, music, crt, mono, language } = this.settings;
    this.synth.configure({ volume, sound, music });
    this.root.classList.toggle('crt', crt);
    this.root.classList.toggle('manual-fire', !this.settings.autoFire);
    this.renderer.setMono(mono);
    document.documentElement.classList.toggle('mono', mono);
    query('meta[name="theme-color"]').setAttribute('content', mono ? '#ffffff' : '#0b0221');
    document.documentElement.lang = language;
    query('#btn-phasor').textContent = `⚡ ${this.t('touch.phasor')}`;
    query('#btn-fire').textContent = this.t('touch.fire');
    query('#btn-pause').setAttribute('aria-label', this.t('touch.pause'));
  }

  private vibrate(pattern: number | number[]): void {
    if (this.settings.vibration && 'vibrate' in navigator) navigator.vibrate(pattern);
  }
}
