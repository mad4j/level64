import { Rng } from '../engine/rng';
import { FIELD, RULES, WORLD_HEIGHT, WORLD_WIDTH } from '../game/constants';
import { NEON } from '../game/species';
import type { GameEvent } from '../game/types';
import type { Translate } from '../i18n';
import { font } from './text';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface Popup {
  x: number;
  y: number;
  life: number;
  maxLife: number;
  text: string;
  color: string;
  size: number;
  rise: number;
}

interface Beam {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  life: number;
}

const MAX_PARTICLES = 450;
const BEAM_SECONDS = 0.28;
const REWARD_Y = WORLD_HEIGHT * 0.25;
const REWARD_SPACING = 10;
const SCORE_SIZE = 5;

/** Cosmetic feedback driven by game events. Never affects the simulation. */
export class Effects {
  private particles: Particle[] = [];
  private popups: Popup[] = [];
  private rings: { x: number; y: number; life: number; color: string }[] = [];
  private beam: Beam | null = null;
  private shake = 0;
  private jitter: readonly [number, number] = [0, 0];
  private flash = { life: 0, color: '#ffffff' };
  private readonly rng = new Rng(64);

  constructor(private readonly t: Translate) {}

  clear(): void {
    this.particles = [];
    this.popups = [];
    this.rings = [];
    this.beam = null;
    this.shake = 0;
    this.jitter = [0, 0];
    this.flash.life = 0;
  }

  handle(event: GameEvent): void {
    switch (event.type) {
      case 'explode':
        this.burst(event.x, event.y, event.color, event.big ? 46 : 16, event.big ? 85 : 55);
        this.rings.push({
          x: event.x,
          y: event.y,
          life: event.big ? 0.45 : 0.25,
          color: event.color,
        });
        if (event.big) this.shake = Math.max(this.shake, 0.3);
        break;
      case 'hit':
        this.burst(event.x, event.y, NEON.white, 5, 40);
        break;
      case 'playerDeath':
        this.burst(event.x, event.y, NEON.cyan, 40, 70);
        this.burst(event.x, event.y, NEON.orange, 25, 45);
        this.shake = 0.5;
        this.flash = { life: 0.25, color: NEON.red };
        break;
      case 'phasor':
        this.beam = { ...event, life: BEAM_SECONDS };
        this.flash = { life: 0.14, color: NEON.cyan };
        this.shake = Math.max(this.shake, 0.15);
        break;
      case 'shoot':
        break;
      case 'score':
        this.popups.push({
          x: event.x,
          y: event.y,
          life: 0.75,
          maxLife: 0.75,
          text: String(event.value),
          color: event.value >= 100 ? NEON.yellow : NEON.white,
          size: SCORE_SIZE,
          rise: 16,
        });
        break;
      case 'extraShip':
        this.reward(this.t('hud.extra'), NEON.green);
        break;
      case 'shipsFull':
        this.reward(this.t('hud.shipsFull', { n: event.points }), NEON.yellow);
        break;
      case 'phasorsFull':
        this.reward(this.t('hud.phasorsFull', { n: event.points }), NEON.yellow);
        break;
      case 'gem':
        this.burst(event.x, event.y, NEON.green, 14, 45);
        this.banner(this.t('hud.gem', { n: event.count, total: RULES.gemsPerBonus }), NEON.green);
        break;
      case 'noPhasor':
        this.banner(this.t('hud.noPhasor'), NEON.red);
        break;
      default:
        break;
    }
  }

  update(dt: number): void {
    // Frozen while paused, so the screen does not keep shaking behind the menu.
    if (dt <= 0) return;
    for (const p of this.particles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - dt * 2.2;
      p.vy = p.vy * (1 - dt * 2.2) + 20 * dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const popup of this.popups) {
      popup.life -= dt;
      popup.y -= popup.rise * dt;
    }
    this.popups = this.popups.filter((p) => p.life > 0);
    for (const ring of this.rings) ring.life -= dt;
    this.rings = this.rings.filter((r) => r.life > 0);
    if (this.beam && (this.beam.life -= dt) <= 0) this.beam = null;
    this.shake = Math.max(0, this.shake - dt);
    this.flash.life = Math.max(0, this.flash.life - dt);
    const power = Math.min(3, this.shake * 7);
    this.jitter = [this.rng.range(-power, power), this.rng.range(-power, power)];
  }

  /** Screen shake offset in world units. */
  offset(): readonly [number, number] {
    return this.jitter;
  }

  draw(ctx: CanvasRenderingContext2D): void {
    ctx.globalCompositeOperation = 'lighter';
    for (const p of this.particles) {
      ctx.globalAlpha = Math.min(1, (p.life / p.maxLife) * 1.6);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    for (const ring of this.rings) {
      ctx.globalAlpha = Math.min(1, ring.life * 3);
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, Math.max(0.5, (0.5 - ring.life) * 42), 0, Math.PI * 2);
      ctx.stroke();
    }
    if (this.beam) this.drawBeam(ctx, this.beam);
    ctx.globalCompositeOperation = 'source-over';

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const popup of this.popups) {
      ctx.globalAlpha = Math.min(1, (popup.life / popup.maxLife) * 2);
      ctx.font = font(popup.size);
      ctx.fillStyle = popup.color;
      ctx.fillText(popup.text, popup.x, popup.y);
    }
    ctx.globalAlpha = 1;

    if (this.flash.life > 0) {
      ctx.globalAlpha = this.flash.life * 1.6;
      ctx.fillStyle = this.flash.color;
      ctx.fillRect(FIELD.left, FIELD.top, FIELD.right - FIELD.left, FIELD.bottom - FIELD.top);
      ctx.globalAlpha = 1;
    }
  }

  /** Shown high up, clear of the level announcements, one line below the other. */
  private reward(text: string, color: string): void {
    this.popups = this.popups.filter((p) => p.text !== text);
    let y = REWARD_Y;
    while (this.popups.some((p) => Math.abs(p.y - y) < REWARD_SPACING)) y += REWARD_SPACING;
    this.banner(text, color, y);
  }

  private banner(text: string, color: string, y = WORLD_HEIGHT * 0.62): void {
    this.popups = this.popups.filter((p) => p.text !== text);
    this.popups.push({
      x: WORLD_WIDTH / 2,
      y,
      life: 1.4,
      maxLife: 1.4,
      text,
      color,
      size: 7,
      rise: 8,
    });
  }

  private drawBeam(ctx: CanvasRenderingContext2D, beam: Beam): void {
    const strength = beam.life / BEAM_SECONDS;
    for (const [width, color, jitter] of [
      [3.6, NEON.blue, 5],
      [1.8, NEON.cyan, 4],
      [0.7, NEON.white, 3],
    ] as const) {
      ctx.globalAlpha = strength;
      ctx.strokeStyle = color;
      ctx.lineWidth = width * strength + 0.3;
      ctx.beginPath();
      ctx.moveTo(beam.x1, beam.y1);
      for (let i = 1; i < 9; i++) {
        const f = i / 9;
        ctx.lineTo(
          beam.x1 + (beam.x2 - beam.x1) * f + this.rng.range(-jitter, jitter),
          beam.y1 + (beam.y2 - beam.y1) * f + this.rng.range(-jitter, jitter) * 0.5,
        );
      }
      ctx.lineTo(beam.x2, beam.y2);
      ctx.stroke();
    }
  }

  private burst(x: number, y: number, color: string, count: number, speed: number): void {
    for (let i = 0; i < count; i++) {
      const angle = this.rng.range(0, Math.PI * 2);
      const velocity = this.rng.range(speed * 0.2, speed);
      const life = this.rng.range(0.25, 0.75);
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * velocity,
        vy: Math.sin(angle) * velocity,
        life,
        maxLife: life,
        size: this.rng.range(0.6, 1.8),
        color: this.rng.chance(0.25) ? NEON.white : color,
      });
    }
    if (this.particles.length > MAX_PARTICLES) {
      this.particles.splice(0, this.particles.length - MAX_PARTICLES);
    }
  }
}
