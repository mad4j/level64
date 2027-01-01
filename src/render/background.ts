import { Rng } from '../engine/rng';
import { WORLD_HEIGHT, WORLD_WIDTH } from '../game/constants';
import { NEON } from '../game/species';

interface Theme {
  readonly sky: readonly [string, string];
  readonly nebula: string;
  readonly star: string;
  readonly planet: string;
}

/** One look per sector, cycling through the classic neon palette. */
const THEMES: readonly Theme[] = [
  { sky: ['#05021a', '#160a3a'], nebula: '#3b1d8f', star: '#cfd8ff', planet: '#3a4bb8' },
  { sky: ['#02101a', '#07303a'], nebula: '#0f6d77', star: '#c9fff4', planet: '#1c7f70' },
  { sky: ['#140216', '#37093a'], nebula: '#8a1478', star: '#ffd6f6', planet: '#a8327c' },
  { sky: ['#140802', '#36140a'], nebula: '#8f3b0f', star: '#ffe7c9', planet: '#b8622a' },
  { sky: ['#02061a', '#0a1c55'], nebula: '#1f47a8', star: '#d5e6ff', planet: '#5f7bd0' },
  { sky: ['#03140a', '#0b3320'], nebula: '#1d7a43', star: '#dcffe4', planet: '#4f9a3a' },
];

interface Star {
  x: number;
  y: number;
  layer: number;
  phase: number;
}

const LAYERS = [
  { count: 44, speed: 5, size: 0.4, alpha: 0.45 },
  { count: 26, speed: 11, size: 0.6, alpha: 0.65 },
  { count: 12, speed: 22, size: 0.9, alpha: 0.9 },
];

export class Background {
  private readonly stars: Star[];
  private time = 0;
  private scroll = 0;
  private backdrop: HTMLCanvasElement | null = null;
  private backdropKey = '';

  constructor() {
    const rng = new Rng(1986);
    this.stars = LAYERS.flatMap((layer, index) =>
      Array.from({ length: layer.count }, () => ({
        x: rng.range(0, WORLD_WIDTH),
        y: rng.range(0, WORLD_HEIGHT),
        layer: index,
        phase: rng.range(0, Math.PI * 2),
      })),
    );
  }

  update(dt: number, boost = 1): void {
    this.time += dt;
    this.scroll += dt * boost;
  }

  draw(ctx: CanvasRenderingContext2D, sector: number, scale: number, streak = 0): void {
    const theme = THEMES[sector % THEMES.length]!;
    ctx.drawImage(this.backdropFor(sector, theme, scale), 0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    ctx.fillStyle = theme.star;
    for (const star of this.stars) {
      const layer = LAYERS[star.layer]!;
      const y = (star.y + this.scroll * layer.speed) % WORLD_HEIGHT;
      ctx.globalAlpha = layer.alpha * (0.75 + 0.25 * Math.sin(this.time * 3 + star.phase));
      ctx.fillRect(star.x, y, layer.size, layer.size + streak * star.layer);
    }
    ctx.globalAlpha = 1;
  }

  /** Synthwave sunset over a scrolling perspective grid, used behind the menus. */
  drawTitle(ctx: CanvasRenderingContext2D): void {
    const horizon = 150;
    const sky = ctx.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, '#05011a');
    sky.addColorStop(0.65, '#240a55');
    sky.addColorStop(1, '#7a1470');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, WORLD_WIDTH, horizon);

    ctx.fillStyle = '#ffffff';
    for (const star of this.stars) {
      if (star.y > horizon - 30) continue;
      ctx.globalAlpha = 0.35 + 0.3 * Math.sin(this.time * 2 + star.phase);
      ctx.fillRect(star.x, star.y, 0.6, 0.6);
    }
    ctx.globalAlpha = 1;

    this.drawSun(ctx, WORLD_WIDTH / 2, horizon - 18, 44, horizon);

    const ground = ctx.createLinearGradient(0, horizon, 0, WORLD_HEIGHT);
    ground.addColorStop(0, '#2a0645');
    ground.addColorStop(1, '#05010f');
    ctx.fillStyle = ground;
    ctx.fillRect(0, horizon, WORLD_WIDTH, WORLD_HEIGHT - horizon);

    ctx.strokeStyle = NEON.magenta;
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    for (let i = -8; i <= 8; i++) {
      ctx.moveTo(WORLD_WIDTH / 2 + i * 9, horizon);
      ctx.lineTo(WORLD_WIDTH / 2 + i * 48, WORLD_HEIGHT);
    }
    ctx.stroke();

    ctx.strokeStyle = NEON.cyan;
    for (let i = 0; i < 12; i++) {
      const depth = (i + ((this.time * 1.4) % 1)) / 12;
      const y = horizon + depth * depth * (WORLD_HEIGHT - horizon);
      ctx.globalAlpha = 0.2 + depth * 0.8;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(WORLD_WIDTH, y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  private drawSun(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    horizon: number,
  ): void {
    const fill = ctx.createLinearGradient(0, y - radius, 0, y + radius);
    fill.addColorStop(0, NEON.yellow);
    fill.addColorStop(0.55, NEON.orange);
    fill.addColorStop(1, NEON.magenta);
    ctx.fillStyle = fill;
    // Horizontal slices with gaps that widen towards the horizon.
    for (let row = y - radius; row < horizon; row += 1) {
      const dy = row - y;
      const depth = (row - (y - radius)) / (radius * 2);
      if (depth > 0.4 && (row * 1 + this.time * 3) % 7 < (depth - 0.4) * 7) continue;
      const half = Math.sqrt(Math.max(0, radius * radius - dy * dy));
      ctx.fillRect(x - half, row, half * 2, 1);
    }
  }

  private backdropFor(sector: number, theme: Theme, scale: number): HTMLCanvasElement {
    const key = `${sector}@${scale}`;
    if (this.backdrop && this.backdropKey === key) return this.backdrop;

    const canvas = document.createElement('canvas');
    canvas.width = WORLD_WIDTH * scale;
    canvas.height = WORLD_HEIGHT * scale;
    const ctx = canvas.getContext('2d')!;
    ctx.scale(scale, scale);
    const sky = ctx.createLinearGradient(0, 0, 0, WORLD_HEIGHT);
    sky.addColorStop(0, theme.sky[0]);
    sky.addColorStop(1, theme.sky[1]);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    const rng = new Rng(100 + sector);
    for (let i = 0; i < 5; i++) {
      const x = rng.range(0, WORLD_WIDTH);
      const y = rng.range(0, WORLD_HEIGHT);
      const radius = rng.range(40, 90);
      const cloud = ctx.createRadialGradient(x, y, 0, x, y, radius);
      cloud.addColorStop(0, `${theme.nebula}55`);
      cloud.addColorStop(1, `${theme.nebula}00`);
      ctx.fillStyle = cloud;
      ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    }

    // A dim planet gives every sector its own landmark.
    const px = rng.range(30, WORLD_WIDTH - 30);
    const py = rng.range(60, WORLD_HEIGHT - 70);
    const pr = rng.range(14, 30);
    const shade = ctx.createRadialGradient(px - pr / 2, py - pr / 2, 1, px, py, pr);
    shade.addColorStop(0, theme.planet);
    shade.addColorStop(1, theme.sky[0]);
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();

    this.backdrop = canvas;
    this.backdropKey = key;
    return canvas;
  }
}
