# LEVEL64

An 80s-style arcade shoot 'em up that runs in the browser and installs as a PWA, on smartphones
too. It is a tribute to **Round 42** (Mike Pooler / Elven Software Company, DOS, 1986): it follows
the original's gameplay with new code, graphics and sound.

**▶ Play: <https://mad4j.github.io/level64/>**

## The game

Fight through 64 levels, keeping your fleet alive and your score climbing.

- **Levels:** formations to wipe out, survival assaults, a warp tunnel every 8 levels and the
  _Overlord_ as the final boss. Every combat level brings a new kind of enemy.
- **Warp tunnels:** the ship only steers sideways and cannot shoot; touching a wall destroys it.
- **Phasor:** disintegrates the nearest enemy, but only damages armoured ones such as the
  Overlord. You start with one charge and earn another for each level finished.
- **Fleet:** you start with 2 spare ships and earn one every 8000 points. Losing a ship resets the
  phasor to one charge.
- **Limits:** up to 7 spare ships and 7 phasor charges. A ship earned beyond the limit is worth 500
  points, a charge 100.
- **Progress:** a local top 10 signed with your initials. _Continue_ restarts from the last
  warp tunnel reached (levels 8, 16, 24 and so on).
- **Style:** pixel art, music and effects synthesised in real time, CRT filter, English and Italian
  interface.

## Bonus levels

A gem falls in every level except warp tunnels: catch 5 to play a random bonus level, not counted
among the 64. It is very hard, gives you a single life without costing any ship, and is only worth
points, with 1000 extra for clearing it. Destroying your ship loses the gems collected.

| Bonus level    | Challenge                                                                              |
| -------------- | -------------------------------------------------------------------------------------- |
| Space Invaders | A block of invaders marches from side to side, stepping down and back up.              |
| Galaga         | Raiders leave their formation to dive at the ship and fire aimed shots.                |
| Centipede      | Segments break off and roll at the ship, while destructible mushrooms stop your shots. |
| Pac-Man        | A pack of ghosts chases the ship; each one takes two hits.                             |
| Asteroids      | Drifting boulders split into rocks, and rocks into pebbles.                            |
| Game of Life   | A colony of cells evolves by John Conway's rules every 0.2 seconds: wipe it out.       |
| Iron Trench    | A canyon run between turrets, chased by interceptors: destroy the reactor at the end.  |
| Pang           | Big bubbles bounce under gravity and split in two when shot, twice over.               |

In _Iron Trench_, a tribute to cinema space battles, the three interceptors stay behind the ship,
where only the phasor can hit them; a destroyed one is soon replaced.

## Controls

The game supports keyboard, mouse, touch and gamepad.

| Action        | Keyboard           | Touch                   | Gamepad       |
| ------------- | ------------------ | ----------------------- | ------------- |
| Move          | Arrows / WASD      | Drag anywhere           | Stick / D-pad |
| Fire          | Space / Z / J / F1 | Automatic or button     | A             |
| Phasor        | X / K / Shift / F2 | Button or second finger | B / X         |
| Pause         | P / Esc            | Pause button            | Start         |
| Mute          | M / F9 / F10       | Options                 | —             |
| Self-destruct | Backspace          | —                       | —             |

- **Mouse:** drag to move and fire, right-click for the phasor.
- **Manual fire:** with auto fire off, touch screens show a _Fire_ button to hold down.
- **Menus:** move with the up and down arrows, the stick or the D-pad; confirm with Enter or A.
- **Auto pause:** the game pauses when you switch to another tab or app.

## Options

Available from the title screen and the pause menu, and saved in the browser.

- **Audio:** sound effects, music and volume.
- **Display:** CRT filter.
- **Feel:** vibration, auto fire and touch sensitivity.
- **Language:** English or Italian, initially chosen from the browser's preferences.
- **Reset data:** erases high scores, level reached and settings, after a second press to confirm.

## Installation

The game can be installed like an app and works offline once loaded.

- **Android and desktop (Chrome, Edge):** choose _Install app_ in the title menu.
- **iPhone and iPad (Safari):** _Share_ → _Add to Home Screen_.
- **Updates:** when a new version is ready, the title menu shows _Update available_.
- **Screen:** where supported, it stays awake while you play.

## Development

Requires Node.js 22.12 or later (CI uses the version in `.nvmrc`).

```bash
npm ci
npm run dev        # development server
npm run check      # lint, typecheck, unit tests and build
npm run build      # typecheck and production build in dist/
npm run preview    # serve the production build
npm run format     # format the code with Prettier
npm run icons      # regenerate the PWA icons
npx playwright install --with-deps chromium webkit
npm run test:e2e   # end-to-end tests on emulated Android, iOS and desktop
```

### Project structure

The simulation (`game/`) knows nothing about graphics or audio: it emits events that the app turns
into effects. This lets the tests play all 64 levels without a browser.

```text
src/
  game/     deterministic fixed-step simulation, with no DOM dependencies
  render/   canvas drawing (sprites, backgrounds, effects, HUD)
  audio/    WebAudio synthesiser, effects and music
  input/    keyboard, touch/mouse and gamepad
  ui/       menus and styles
  app/      connects simulation, graphics, audio and input
  data/     settings and high scores (localStorage)
  content/  pixel art sprites
  engine/   game loop, RNG, maths utilities
  i18n/     English and Italian texts
  pwa/      service worker, installation, wake lock
tests/
  unit/     Vitest: rules, level generation, saved data
  e2e/      Playwright: gameplay start, pause, options, wizard mode, offline
```

### Wizard mode

A hidden level selector for testing.

- **Access:** tap (or click) the version number 5 times on the title screen.
- **Start:** any level, bonus ones included, with the maximum of ships and phasor charges.
- **End:** once the level is cleared or lost, you are back at the wizard menu.
- **Records:** these runs do not enter the high scores or update the level reached.

## Deployment

The game is published on GitHub Pages by `.github/workflows/deploy.yml`.

- **Pull requests:** CI runs lint, typecheck, unit tests, build and end-to-end tests.
- **Push to `main`:** after the same checks pass, `dist/` is published.
- **Version:** the title menu shows version and build (the GitHub Actions run number; `dev`
  locally).
- **Repository setup:** _Settings → Pages → Source_ must be _GitHub Actions_.

## License

The code, graphics and sounds of LEVEL64 are original.

- **Project:** released under the [MIT license](LICENSE).
- **Font:** [Press Start 2P](https://fonts.google.com/specimen/Press+Start+2P), distributed under
  the SIL Open Font License.
- **Affiliation:** LEVEL64 is not affiliated with the authors of Round 42.
