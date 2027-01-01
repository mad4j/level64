import type { GameEvent } from '../game/types';
import type { Synth } from './synth';

/** Translates game events into short retro sound effects. */
export function playSound(synth: Synth, event: GameEvent): void {
  switch (event.type) {
    case 'shoot':
      synth.tone({ from: 1400, to: 260, duration: 0.09, gain: 0.09 });
      break;
    case 'enemyShoot':
      synth.tone({ type: 'sawtooth', from: 520, to: 180, duration: 0.12, gain: 0.05 });
      break;
    case 'hit':
      synth.tone({ from: 220, to: 900, duration: 0.05, gain: 0.08 });
      break;
    case 'explode':
      synth.noise({
        from: event.big ? 2400 : 3600,
        to: 90,
        duration: event.big ? 0.75 : 0.22,
        gain: event.big ? 0.5 : 0.22,
      });
      synth.tone({
        type: 'triangle',
        from: 220,
        to: 40,
        duration: event.big ? 0.5 : 0.16,
        gain: 0.2,
      });
      break;
    case 'playerDeath':
      synth.noise({ from: 5000, to: 60, duration: 0.9, gain: 0.55 });
      synth.tone({ type: 'sawtooth', from: 600, to: 35, duration: 0.9, gain: 0.22 });
      break;
    case 'regenerate':
      for (let i = 0; i < 10; i++) {
        synth.tone({
          from: 220 * 2 ** (i / 6),
          duration: 0.09,
          gain: 0.07,
          delay: 0.55 + i * 0.09,
        });
      }
      break;
    case 'phasor':
      synth.tone({ type: 'sawtooth', from: 2600, to: 70, duration: 0.45, gain: 0.25 });
      synth.tone({ from: 90, to: 1900, duration: 0.25, gain: 0.15 });
      synth.noise({ from: 400, to: 8000, duration: 0.3, gain: 0.25, filter: 'bandpass' });
      break;
    case 'noPhasor':
      synth.tone({ from: 130, duration: 0.09, gain: 0.15 });
      synth.tone({ from: 100, duration: 0.14, gain: 0.15, delay: 0.11 });
      break;
    case 'extraShip':
    case 'shipsFull':
    case 'phasorsFull':
      [523, 659, 784, 1047, 784, 1047].forEach((from, i) => {
        synth.tone({ from, duration: 0.11, gain: 0.14, delay: i * 0.09 });
      });
      break;
    case 'gem':
      [1047, 1319, 1568].forEach((from, i) => {
        synth.tone({ type: 'triangle', from, duration: 0.1, gain: 0.18, delay: i * 0.06 });
      });
      break;
    case 'dive':
      synth.tone({ type: 'triangle', from: 1200, to: 300, duration: 0.5, gain: 0.1 });
      break;
    case 'levelStart':
      (event.kind === 'warp' ? [220, 277, 330, 440, 554, 659] : [330, 440, 554, 659]).forEach(
        (from, i) => {
          synth.tone({ from, duration: 0.14, gain: 0.12, delay: i * 0.12 });
        },
      );
      break;
    case 'levelClear':
      [659, 659, 659, 880, 784, 988].forEach((from, i) => {
        synth.tone({ from, duration: 0.13, gain: 0.13, delay: 0.25 + i * 0.13 });
      });
      break;
    case 'gameOver':
      [440, 415, 370, 277].forEach((from, i) => {
        synth.tone({ type: 'triangle', from, duration: 0.4, gain: 0.25, delay: i * 0.32 });
      });
      break;
    case 'victory':
      [523, 659, 784, 1047, 988, 1047, 1319].forEach((from, i) => {
        synth.tone({ from, duration: 0.3, gain: 0.16, delay: i * 0.18 });
      });
      break;
    case 'score':
    case 'formationArrived':
    case 'wizardDone':
      break;
  }
}
