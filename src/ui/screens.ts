import type { HighScore } from '../data/scores';
import type { Settings } from '../data/settings';
import { TOTAL_LEVELS } from '../game/constants';
import { TRIBUTES } from '../game/levels';
import { SPECIES } from '../game/species';
import { LANGUAGES, type MessageKey, type Translate } from '../i18n';
import type { PwaState } from '../pwa';
import { h } from './dom';

export type ScreenId =
  'title' | 'playing' | 'paused' | 'options' | 'help' | 'scores' | 'over' | 'victory' | 'wizard';

export interface RunSummary {
  score: number;
  level: number;
  accuracy: number;
}

export interface ScreenContext {
  t: Translate;
  settings: Settings;
  pwa: PwaState;
  scores: () => HighScore[];
  reached: () => number;
  summary: () => RunSummary;
  /** True if the finished run still has to be entered in the high score table. */
  isRecord: () => boolean;
  play: (level: number) => void;
  /** Starts a test run from any level, or from one of the bonus levels. */
  playWizard: (level: number, bonus?: number) => void;
  resume: () => void;
  quit: () => void;
  open: (screen: ScreenId) => void;
  back: () => void;
  saveScore: (name: string) => void;
  change: (settings: Partial<Settings>) => void;
  /** Erases high scores and progress, and restores the default settings. */
  resetData: () => void;
}

const REPOSITORY_URL = 'https://github.com/mad4j/level64';

type Builder = (ctx: ScreenContext) => HTMLElement;

const button = (label: string, action: () => void, className = ''): HTMLButtonElement =>
  h('button', { type: 'button', class: `btn ${className}`.trim(), onClick: action }, label);

const panel = (title: string, ...children: (Node | false | null)[]): HTMLElement =>
  h('section', { class: 'panel' }, h('h2', {}, title), ...children);

/** Taps on the version number that reveal the wizard mode. */
const WIZARD_TAPS = 5;

const title: Builder = (ctx) => {
  const { t, pwa } = ctx;
  const reached = ctx.reached();
  let taps = 0;
  const onVersionTap = (): void => {
    if (++taps === WIZARD_TAPS) ctx.open('wizard');
  };
  return h(
    'section',
    { class: 'title' },
    h('h1', { class: 'logo' }, h('span', {}, 'LEVEL'), '64'),
    h('p', { class: 'tagline' }, t('title.tagline')),
    h(
      'nav',
      { class: 'menu' },
      button(
        t('menu.play'),
        () => {
          ctx.play(1);
        },
        'primary',
      ),
      reached > 4 &&
        button(t('menu.continue', { level: Math.floor((reached - 1) / 4) * 4 + 1 }), () => {
          ctx.play(Math.floor((reached - 1) / 4) * 4 + 1);
        }),
      button(t('menu.scores'), () => {
        ctx.open('scores');
      }),
      button(t('menu.options'), () => {
        ctx.open('options');
      }),
      button(t('menu.help'), () => {
        ctx.open('help');
      }),
      pwa.install && button(t('menu.install'), pwa.install),
      pwa.update && button(t('menu.update'), pwa.update, 'accent'),
    ),
    pwa.iosHint && h('p', { class: 'hint' }, t('install.ios')),
    h(
      'a',
      { class: 'repo', href: REPOSITORY_URL, target: '_blank', rel: 'noopener noreferrer' },
      REPOSITORY_URL,
    ),
    h(
      'p',
      { class: 'version', onClick: onVersionTap },
      `v${__APP_VERSION__}`,
      h('br'),
      `build ${__APP_BUILD__}`,
    ),
  );
};

const paused: Builder = (ctx) =>
  panel(
    ctx.t('pause.title'),
    button(ctx.t('pause.resume'), ctx.resume, 'primary'),
    button(ctx.t('menu.options'), () => {
      ctx.open('options');
    }),
    button(ctx.t('pause.quit'), ctx.quit),
  );

const options: Builder = (ctx) => {
  const { t, settings, change } = ctx;
  const toggle = (
    label: MessageKey,
    key: 'sound' | 'music' | 'crt' | 'mono' | 'vibration' | 'autoFire',
  ): HTMLElement => {
    const control = button(
      t(settings[key] ? 'options.on' : 'options.off'),
      () => {
        change({ [key]: !settings[key] });
      },
      'toggle',
    );
    control.setAttribute('aria-pressed', String(settings[key]));
    control.setAttribute('aria-label', t(label));
    control.dataset.option = key;
    return h('label', { class: 'row' }, h('span', {}, t(label)), control);
  };
  const slider = (
    label: MessageKey,
    key: 'volume' | 'sensitivity',
    min: number,
    max: number,
  ): HTMLElement =>
    h(
      'label',
      { class: 'row' },
      h('span', {}, t(label)),
      h('input', {
        type: 'range',
        min,
        max,
        step: 0.05,
        value: settings[key],
        onChange: (event) => {
          change({ [key]: Number((event.target as HTMLInputElement).value) });
        },
      }),
    );
  const next = LANGUAGES[(LANGUAGES.indexOf(settings.language) + 1) % LANGUAGES.length]!;

  return panel(
    t('menu.options'),
    toggle('options.sound', 'sound'),
    toggle('options.music', 'music'),
    slider('options.volume', 'volume', 0, 1),
    toggle('options.crt', 'crt'),
    toggle('options.mono', 'mono'),
    toggle('options.vibration', 'vibration'),
    toggle('options.autoFire', 'autoFire'),
    slider('options.sensitivity', 'sensitivity', 0.75, 2),
    h(
      'label',
      { class: 'row' },
      h('span', {}, t('options.language')),
      button(
        settings.language.toUpperCase(),
        () => {
          change({ language: next });
        },
        'toggle',
      ),
    ),
    resetButton(ctx),
    button(t('menu.back'), ctx.back, 'primary'),
  );
};

/** Erasing cannot be undone, so it takes a second press to confirm. */
const resetButton = (ctx: ScreenContext): HTMLButtonElement => {
  let armed = false;
  const control = button(ctx.t('options.reset'), () => {
    if (!armed) {
      armed = true;
      control.textContent = ctx.t('options.resetConfirm');
      control.classList.add('accent');
      return;
    }
    ctx.resetData();
    // The screen has been rebuilt: report on the new button.
    const fresh = document.querySelector('[data-option="reset"]');
    if (fresh) fresh.textContent = ctx.t('options.resetDone');
  });
  control.dataset.option = 'reset';
  return control;
};

const help: Builder = (ctx) =>
  panel(
    ctx.t('menu.help'),
    ...(
      ['help.goal', 'help.tribute', 'help.touch', 'help.keys', 'help.pad', 'help.bonus'] as const
    ).map((key) => h('p', {}, ctx.t(key))),
    button(ctx.t('menu.back'), ctx.back, 'primary'),
  );

const scores: Builder = (ctx) => {
  const list = ctx.scores();
  return panel(
    ctx.t('menu.scores'),
    list.length === 0
      ? h('p', {}, ctx.t('scores.empty'))
      : h(
          'ol',
          { class: 'scores' },
          ...list.map((entry) =>
            h(
              'li',
              {},
              h('span', {}, entry.name),
              h('span', {}, String(entry.score).padStart(6, '0')),
              h('span', {}, `L${entry.level}`),
            ),
          ),
        ),
    button(ctx.t('menu.back'), ctx.back, 'primary'),
  );
};

/** Hidden level selector, for testing. */
const wizard: Builder = (ctx) =>
  panel(
    ctx.t('wizard.title'),
    h(
      'div',
      { class: 'levels' },
      ...Array.from({ length: TOTAL_LEVELS }, (_, i) =>
        button(String(i + 1), () => {
          ctx.playWizard(i + 1);
        }),
      ),
    ),
    ...TRIBUTES.map((def, i) =>
      button(`Bonus ${'species' in def ? SPECIES[def.species].name : i + 1}`, () => {
        ctx.playWizard(1, i);
      }),
    ),
    button(ctx.t('menu.back'), ctx.back, 'primary'),
  );

const stats = (ctx: ScreenContext): HTMLElement => {
  const { score, level, accuracy } = ctx.summary();
  const row = (label: MessageKey, value: string): HTMLElement =>
    h('div', { class: 'row' }, h('span', {}, ctx.t(label)), h('strong', {}, value));
  return h(
    'div',
    { class: 'stats' },
    row('over.score', String(score)),
    row('over.level', String(level)),
    row('over.accuracy', `${accuracy}%`),
  );
};

const recordForm = (ctx: ScreenContext): HTMLElement => {
  const input = h('input', {
    type: 'text',
    maxlength: 3,
    autocomplete: 'off',
    autocapitalize: 'characters',
    spellcheck: 'false',
    'aria-label': ctx.t('over.initials'),
    placeholder: 'AAA',
  });
  return h(
    'form',
    {
      class: 'record',
      onSubmit: (event) => {
        event.preventDefault();
        ctx.saveScore(input.value);
      },
    },
    h('p', { class: 'blink' }, ctx.t('over.record')),
    h('label', {}, h('span', {}, ctx.t('over.initials')), input),
    h('button', { type: 'submit', class: 'btn accent' }, ctx.t('over.save')),
  );
};

const endScreen = (ctx: ScreenContext, heading: string, ...extra: HTMLElement[]): HTMLElement =>
  panel(
    heading,
    ...extra,
    stats(ctx),
    ctx.isRecord() && recordForm(ctx),
    button(
      ctx.t('over.again'),
      () => {
        ctx.play(1);
      },
      'primary',
    ),
    button(ctx.t('over.menu'), ctx.quit),
  );

const BUILDERS: Record<Exclude<ScreenId, 'playing'>, Builder> = {
  title,
  paused,
  options,
  help,
  scores,
  wizard,
  over: (ctx) => endScreen(ctx, ctx.t('over.title')),
  victory: (ctx) => endScreen(ctx, ctx.t('victory.title'), h('p', {}, ctx.t('victory.text'))),
};

export function renderScreen(root: HTMLElement, screen: ScreenId, ctx: ScreenContext): void {
  if (screen === 'playing') {
    root.replaceChildren();
    return;
  }
  root.replaceChildren(BUILDERS[screen](ctx));
}

/** Moves the focus through the controls of the current screen (arrows, gamepad). */
export function moveFocus(root: HTMLElement, direction: 1 | -1): void {
  const items = Array.from(root.querySelectorAll<HTMLElement>('button, input, a'));
  if (items.length === 0) return;
  const current = items.indexOf(document.activeElement as HTMLElement);
  const next = current === -1 ? 0 : (current + direction + items.length) % items.length;
  items[next]!.focus();
}
