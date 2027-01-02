import { clamp, distanceSquared, overlaps } from '../engine/math';
import { Rng } from '../engine/rng';
import { aimedShot, canShoot, planAttack } from './attacks';
import {
  FIELD,
  GEM,
  LIFE,
  OBSTACLE,
  PLAYER,
  RULES,
  TIMING,
  TOTAL_LEVELS,
  TRENCH,
  WEAPONS,
  WORLD_WIDTH,
} from './constants';
import { createEnemy } from './enemies';
import { formationSlots } from './formations';
import { Inventory } from './inventory';
import { difficulty, levelDef, TRIBUTES, type Difficulty } from './levels';
import { nextGeneration, seedColony } from './life';
import { initMovement, launch, moveEnemy, placeFalling, type MovementContext } from './movement';
import { NEON, SPECIES } from './species';
import type {
  Enemy,
  GameEvent,
  InputFrame,
  LevelDef,
  Obstacle,
  PlayerState,
  Projectile,
} from './types';
import { generateWarp, hitsWall, warpCenterAt, type WarpTrack } from './warp';

export type Phase = 'intro' | 'playing' | 'clear' | 'dying' | 'over' | 'victory';

export interface ShotStats {
  shots: number;
  hits: number;
  phasors: number;
}

export interface WorldOptions {
  seed?: number;
  /** The ship cannot be destroyed (used by automated tests). */
  invulnerable?: boolean;
}

interface Entry {
  x: number;
  y: number;
  delay: number;
}

interface Burst {
  enemyId: number;
  remaining: number;
  timer: number;
  aimed: boolean;
}

const ENTRY_SECONDS = 1.35;
const MAX_MINIONS = 4;
/** Crawlers only break off and roll while at least this far above the ship. */
const ROLL_CLEARANCE = 60;
const emptyStats = (): ShotStats => ({ shots: 0, hits: 0, phasors: 0 });

/** The whole game simulation. It has no knowledge of rendering, sound or the DOM. */
export class World {
  phase: Phase = 'over';
  level = 1;
  /** Seconds spent in the current phase. */
  phaseTime = 0;
  /** Seconds of hit-stop left after a phasor shot. */
  freeze = 0;
  /** Seconds left to survive, or to fly before the end of the trench. */
  survivalLeft = 0;
  warp: { readonly track: WarpTrack; distance: number } | null = null;
  /** How far the trench has scrolled. */
  trench: { distance: number } | null = null;
  enemies: Enemy[] = [];
  obstacles: Obstacle[] = [];
  playerShots: Projectile[] = [];
  enemyShots: Projectile[] = [];
  shrapnel: Projectile[] = [];
  /** The falling gem, if any. */
  gem: { x: number; y: number } | null = null;
  inventory = new Inventory();
  levelStats = emptyStats();
  totalStats = emptyStats();
  readonly player: PlayerState = {
    x: PLAYER.spawnX,
    y: PLAYER.spawnY,
    alive: false,
    regen: 0,
    invulnerable: 0,
  };

  private readonly rng: Rng;
  private readonly invulnerableMode: boolean;
  private events: GameEvent[] = [];
  private rules: Difficulty = difficulty(1);
  private entries = new Map<number, Entry>();
  private bursts: Burst[] = [];
  private nextId = 1;
  private tribute: LevelDef | null = null;
  /** A test run: a single level, then back to the level selector. */
  private wizard = false;
  /** Seconds before the gem of this level appears; null once it has (or if there is none). */
  private gemDelay: number | null = null;
  private firstLevel = 1;
  private fireTimer = 0;
  private fireCooldown = 0;
  private diveCooldown = 0;
  private minionTimer = 0;
  private turretTimer = 0;
  private approachTimer = 0;
  private replaceTimer = 0;
  private generationTimer = 0;
  private volley = 0;

  constructor(options: WorldOptions = {}) {
    this.rng = new Rng(options.seed);
    this.invulnerableMode = options.invulnerable ?? false;
  }

  get def(): LevelDef {
    return this.tribute ?? levelDef(this.level);
  }

  /** True while playing a tribute level, which keeps the number of the level before it. */
  get bonus(): boolean {
    return this.tribute !== null;
  }

  /**
   * `bonus` starts from that tribute level instead, which is followed by `startLevel + 1`.
   * A `wizard` run is fully armed and ends with the level it starts from.
   */
  newGame(startLevel = 1, bonus: number | null = null, wizard = false): void {
    this.inventory = new Inventory();
    this.wizard = wizard;
    if (wizard) {
      this.inventory.spareShips = RULES.maxSpareShips;
      this.inventory.phasors = RULES.maxPhasors;
    }
    this.totalStats = emptyStats();
    this.firstLevel = startLevel;
    this.events = [];
    this.player.x = PLAYER.spawnX;
    this.player.y = PLAYER.spawnY;
    this.startLevel(startLevel, bonus === null ? null : TRIBUTES[bonus]);
  }

  startLevel(level: number, tribute: LevelDef | null = null): void {
    const def = tribute ?? levelDef(level);
    this.level = level;
    this.tribute = tribute;
    this.rules = difficulty(tribute ? TOTAL_LEVELS : level);
    this.phase = 'intro';
    this.phaseTime = 0;
    this.freeze = 0;
    this.survivalLeft = 0;
    this.warp = null;
    this.trench = null;
    this.enemies = [];
    this.obstacles = [];
    this.playerShots = [];
    this.enemyShots = [];
    this.shrapnel = [];
    this.bursts = [];
    this.gem = null;
    this.gemDelay =
      tribute || def.kind === 'warp' ? null : this.rng.range(GEM.minDelay, GEM.maxDelay);
    this.entries.clear();
    this.fireTimer = 1;
    this.fireCooldown = 0;
    this.diveCooldown = 1.5;
    this.minionTimer = 5;
    this.volley = 0;
    this.levelStats = emptyStats();
    this.player.alive = true;
    this.player.regen = 0;
    this.player.invulnerable = 0;
    if (!tribute && level !== this.firstLevel && !this.inventory.addPhasor()) {
      this.emit({ type: 'phasorsFull', points: RULES.fullPhasorBonus });
      this.addScore(RULES.fullPhasorBonus);
    }

    switch (def.kind) {
      case 'formation':
        this.spawnFormation(def);
        this.scatterObstacles(def.obstacles ?? 0);
        break;
      case 'survival':
        this.spawnSwarm(def);
        break;
      case 'warp':
        this.warp = { track: generateWarp(def.tier, this.rng), distance: 0 };
        this.player.x = warpCenterAt(this.warp.track, 0);
        this.player.y = PLAYER.warpY;
        break;
      case 'boss': {
        const boss = this.spawn(def.species, WORLD_WIDTH / 2, FIELD.top + 40, 0);
        this.entries.set(boss.id, { x: boss.x, y: -20, delay: 0.2 });
        boss.y = -20;
        break;
      }
      case 'trench':
        this.startTrench(def);
        break;
      case 'life':
        this.generationTimer = LIFE.generation;
        for (const cell of seedColony()) this.spawnCell(def.species, cell);
        this.sortCells();
        break;
    }
    this.emit({ type: 'levelStart', level, kind: def.kind });
  }

  /** Returns and clears everything that happened since the last call. */
  drainEvents(): GameEvent[] {
    const events = this.events;
    this.events = [];
    return events;
  }

  update(dt: number, input: InputFrame): void {
    if (this.phase === 'over' || this.phase === 'victory') return;
    if (this.freeze > 0) {
      this.freeze -= dt;
      return;
    }
    this.phaseTime += dt;
    this.updatePlayer(dt, input);
    this.updateProjectiles(dt);
    this.scrollTrench(dt);

    switch (this.phase) {
      case 'intro':
        this.updateIntro();
        break;
      case 'playing':
        this.updatePlaying(dt);
        this.updateGem(dt);
        break;
      case 'clear':
        this.updateEnemies(dt);
        this.updateGem(dt);
        // The level does not end while its gem can still be caught.
        if (this.phaseTime >= TIMING.clear && !this.gem) this.advance();
        return;
      case 'dying':
        this.updateEnemies(dt);
        if (this.phaseTime >= TIMING.gameOverDelay) {
          // Losing the only life of a bonus level just moves on with the game.
          // A wizard run goes back to the level selector instead.
          if (this.bonus || this.wizard) {
            this.advance();
            return;
          }
          this.phase = 'over';
          this.emit({ type: 'gameOver' });
        }
        return;
    }

    this.resolveCollisions();
    this.checkLevelClear();
  }

  private emit(event: GameEvent): void {
    this.events.push(event);
  }

  private spawn(species: Enemy['species'], x: number, y: number, index: number): Enemy {
    const enemy = createEnemy(this.nextId++, species, x, y, index);
    initMovement(enemy, SPECIES[species].movement, this.rng);
    this.enemies.push(enemy);
    return enemy;
  }

  private spawnFormation(def: Extract<LevelDef, { kind: 'formation' }>): void {
    const slots = formationSlots(def.formation, def.count, this.rng);
    const palettes = SPECIES[def.species].palettes.length;
    const byRow = def.formation === 'grid' || def.formation === 'lines';
    slots.forEach((slot, i) => {
      const enemy = this.spawn(def.species, slot.x, slot.y, i);
      if (byRow) enemy.palette = Math.round(slot.y / 18) % palettes;
      if (def.formation === 'chain') {
        // Chains crawl in by themselves along their path.
        enemy.visible = false;
        return;
      }
      // Balls do not fly in: they hang in their place until the level starts.
      if (SPECIES[def.species].movement === 'hop') return;
      const side = i % 2 === 0 ? -1 : 1;
      const entry = {
        x: WORLD_WIDTH / 2 + side * (WORLD_WIDTH / 2 + 20),
        y: 40 + (i % 5) * 30,
        delay: (i / def.count) * (TIMING.intro - ENTRY_SECONDS),
      };
      this.entries.set(enemy.id, entry);
      enemy.x = entry.x;
      enemy.y = entry.y;
    });
  }

  private scatterObstacles(count: number): void {
    const cells = new Set<number>();
    while (cells.size < count) cells.add(this.rng.int(0, OBSTACLE.columns * OBSTACLE.rows - 1));
    this.obstacles = [...cells].map((cell) => ({
      x: OBSTACLE.left + (cell % OBSTACLE.columns) * OBSTACLE.gap,
      y: OBSTACLE.top + Math.floor(cell / OBSTACLE.columns) * OBSTACLE.gap,
      hp: OBSTACLE.hp,
    }));
  }

  private spawnSwarm(def: Extract<LevelDef, { kind: 'survival' }>): void {
    this.survivalLeft = def.seconds;
    for (let i = 0; i < def.population; i++) {
      const enemy = this.spawn(def.species, WORLD_WIDTH / 2, 0, i);
      initMovement(enemy, 'fall', this.rng, def.diagonal);
      placeFalling(enemy, this.rng, FIELD.bottom - FIELD.top);
    }
  }

  private spawnCell(species: Enemy['species'], cell: number): Enemy {
    const x = LIFE.left + (cell % LIFE.columns) * LIFE.pitch;
    const y = LIFE.top + Math.floor(cell / LIFE.columns) * LIFE.pitch;
    const enemy = this.spawn(species, x, y, cell);
    enemy.palette = 0;
    return enemy;
  }

  /** Lowest cells first, so that a shot hits the one it reaches first. */
  private sortCells(): void {
    this.enemies.sort((a, b) => b.index - a.index);
  }

  /** Every so often the whole colony moves on to its next generation. */
  private evolve(dt: number, species: Enemy['species']): void {
    this.generationTimer -= dt;
    if (this.generationTimer > 0) return;
    this.generationTimer = LIFE.generation;
    const alive = new Set(this.enemies.map((e) => e.index));
    const next = nextGeneration(alive);
    this.enemies = this.enemies.filter((e) => next.has(e.index));
    for (const e of this.enemies) e.palette = 0;
    for (const cell of next) {
      if (!alive.has(cell)) this.spawnCell(species, cell).palette = 1;
    }
    this.sortCells();
  }

  private startTrench(def: Extract<LevelDef, { kind: 'trench' }>): void {
    this.trench = { distance: 0 };
    this.survivalLeft = def.seconds;
    this.turretTimer = 0.5;
    this.approachTimer = 2;
    this.replaceTimer = TRENCH.replaceAfter;
    this.player.x = PLAYER.spawnX;
    this.player.y = TRENCH.lowest;
    // Three pursuers close in from behind.
    for (let i = 0; i < 3; i++) {
      const x = WORLD_WIDTH / 2 + (i - 1) * TRENCH.spread;
      const y = TRENCH.lowest + TRENCH.tail - (i === 1 ? TRENCH.lead : 0);
      const enemy = this.spawn('interceptors', x, y, i);
      // They take turns to open fire.
      enemy.timer = 1 + i * 0.7;
      enemy.y = FIELD.bottom + 20;
      this.entries.set(enemy.id, { x, y: enemy.y, delay: i * 0.2 });
    }
  }

  private updatePlayer(dt: number, input: InputFrame): void {
    const p = this.player;
    if (!p.alive) return;

    if (p.regen > 0) {
      p.regen = Math.max(0, p.regen - dt);
      if (p.regen === 0) p.invulnerable = PLAYER.invulnerableSeconds;
    } else if (p.invulnerable > 0) {
      p.invulnerable = Math.max(0, p.invulnerable - dt);
    }

    const step = PLAYER.speed * dt;
    const halfW = PLAYER.width / 2;
    const halfH = PLAYER.height / 2;
    const dx = clamp(input.moveX, -1, 1) * step + input.dragX;
    const margin = halfW + (this.trench ? TRENCH.wall : 0);
    p.x = clamp(p.x + dx, FIELD.left + margin, FIELD.right - margin);
    // While reassembling, and inside a warp tunnel, the ship only moves sideways.
    if (p.regen === 0 && !this.warp) {
      const dy = clamp(input.moveY, -1, 1) * step + input.dragY;
      const lowest = this.trench ? TRENCH.lowest : FIELD.bottom - halfH;
      p.y = clamp(p.y + dy, FIELD.top + halfH, lowest);
    }

    this.fireCooldown -= dt;
    if (p.regen > 0) return;
    if (input.selfDestruct && this.phase === 'playing') {
      this.killPlayer();
      return;
    }
    if (this.warp) return;
    // Nothing can be hit on the "level clear" screen, so shooting would only spoil the accuracy.
    if (this.phase !== 'intro' && this.phase !== 'playing') return;
    if (input.fire && this.fireCooldown <= 0 && this.playerShots.length < WEAPONS.maxBullets) {
      this.fireCooldown = WEAPONS.fireInterval;
      this.playerShots.push({
        x: p.x,
        y: p.y - halfH,
        vx: 0,
        vy: -WEAPONS.bulletSpeed,
        ttl: 2,
      });
      this.levelStats.shots++;
      this.totalStats.shots++;
      this.emit({ type: 'shoot' });
    }
    if (input.phasor) this.firePhasor();
  }

  private firePhasor(): void {
    const p = this.player;
    const targets = this.enemies.filter(
      (e) => this.targetable(e) && e.y > FIELD.top && e.y < FIELD.bottom && this.inField(e.x),
    );
    if (this.inventory.phasors <= 0) {
      this.emit({ type: 'noPhasor' });
      return;
    }
    const [target] = targets.sort(
      (a, b) => distanceSquared(a.x, a.y, p.x, p.y) - distanceSquared(b.x, b.y, p.x, p.y),
    );
    if (!target) return;

    this.inventory.phasors--;
    this.levelStats.phasors++;
    this.totalStats.phasors++;
    this.freeze = WEAPONS.phasorFreeze;
    this.emit({
      type: 'phasor',
      x1: p.x,
      y1: p.y - PLAYER.height / 2,
      x2: target.x,
      y2: target.y,
    });
    const { armoured } = SPECIES[target.species];
    this.damage(target, armoured ? WEAPONS.phasorBossDamage : target.hp);
  }

  /** Balls still hanging before the level starts are out of reach of the guns. */
  private targetable(e: Enemy): boolean {
    return e.visible && (this.phase !== 'intro' || SPECIES[e.species].movement !== 'hop');
  }

  private inField(x: number): boolean {
    return x > FIELD.left && x < FIELD.right;
  }

  private updateProjectiles(dt: number): void {
    const advance = (shot: Projectile): boolean => {
      shot.x += shot.vx * dt;
      shot.y += shot.vy * dt;
      shot.ttl -= dt;
      return shot.ttl > 0 && this.inField(shot.x) && shot.y > FIELD.top && shot.y < FIELD.bottom;
    };
    this.playerShots = this.playerShots.filter(advance);
    this.enemyShots = this.enemyShots.filter(advance);
    this.shrapnel = this.shrapnel.filter(advance);
  }

  private updateIntro(): void {
    for (const enemy of this.enemies) {
      const entry = this.entries.get(enemy.id);
      if (!entry) continue;
      const progress = clamp((this.phaseTime - entry.delay) / ENTRY_SECONDS, 0, 1);
      const eased = 1 - (1 - progress) ** 3;
      const swirl = Math.sin(progress * Math.PI) * 34;
      enemy.x = entry.x + (enemy.homeX - entry.x) * eased;
      enemy.y = entry.y + (enemy.homeY - entry.y) * eased - swirl;
    }
    if (this.phaseTime < TIMING.intro) return;

    for (const enemy of this.enemies) {
      if (!this.entries.has(enemy.id)) continue;
      enemy.x = enemy.homeX;
      enemy.y = enemy.homeY;
    }
    this.entries.clear();
    this.phase = 'playing';
    this.phaseTime = 0;
    this.emit({ type: 'formationArrived' });
  }

  private updatePlaying(dt: number): void {
    if (this.warp) {
      this.updateWarp(dt);
      return;
    }
    this.updateEnemies(dt);
    const def = this.def;
    if (def.kind === 'trench') {
      this.updateTrench(dt, def);
      return;
    }
    this.updateAttacks(dt);
    if (def.kind === 'life') this.evolve(dt, def.species);
    if (def.kind === 'survival') {
      this.survivalLeft = Math.max(0, this.survivalLeft - dt);
    }
  }

  private updateEnemies(dt: number): void {
    this.diveCooldown -= dt;
    let diver: Enemy | undefined;
    if (
      this.phase === 'playing' &&
      this.diveCooldown <= 0 &&
      this.enemies.filter((e) => e.mode === 'attacking').length < this.rules.maxDivers
    ) {
      const candidates = this.enemies.filter((e) => {
        if (e.mode !== 'formation') return false;
        const { movement } = SPECIES[e.species];
        if (movement === 'dive') return true;
        return movement === 'crawl' && e.visible && e.y < this.player.y - ROLL_CLEARANCE;
      });
      if (candidates.length > 0) diver = this.rng.pick(candidates);
    }

    const context: MovementContext = {
      dt,
      speed: this.rules.speed,
      player: this.player,
      rng: this.rng,
      tryDive: (enemy) => {
        if (enemy !== diver) return false;
        const pace = this.bonus ? TOTAL_LEVELS : this.level;
        this.diveCooldown = Math.max(0.5, 2.2 - pace * 0.04);
        this.emit({ type: 'dive' });
        return true;
      },
    };
    for (const enemy of this.enemies) {
      enemy.age += dt;
      enemy.flash = Math.max(0, enemy.flash - dt);
      moveEnemy(enemy, SPECIES[enemy.species].movement, context);
    }
  }

  private updateAttacks(dt: number): void {
    const p = this.player;
    const boss = this.def.kind === 'boss';

    this.bursts = this.bursts.filter((burst) => {
      burst.timer -= dt;
      if (burst.timer > 0) return true;
      const shooter = this.enemies.find((e) => e.id === burst.enemyId);
      if (!shooter || !canShoot(shooter, p.y)) return false;
      const speed = this.rules.bulletSpeed * 1.15;
      this.enemyShots.push(
        burst.aimed
          ? aimedShot(shooter, p.x, p.y, speed)
          : { x: shooter.x, y: shooter.y + shooter.halfH, vx: 0, vy: speed, ttl: 10 },
      );
      this.emit({ type: 'enemyShoot' });
      burst.timer = 0.13;
      return --burst.remaining > 0;
    });

    if (boss) this.spawnMinions(dt);

    this.fireTimer -= dt;
    if (this.fireTimer > 0 || !p.alive || p.regen > 0) return;
    this.fireTimer = this.rules.fireInterval * this.rng.range(0.7, 1.3);
    const limit = this.rules.maxEnemyBullets + (boss ? 6 : 0);
    if (this.enemyShots.length >= limit) return;

    const shooters = this.enemies.filter((e) => SPECIES[e.species].attack !== 'none');
    const lead = shooters[0];
    if (!lead) return;
    const attack = SPECIES[lead.species].attack;
    const plan = planAttack(attack, shooters, p, this.rules.bulletSpeed, this.rng, this.volley++);
    if (plan.bullets.length === 0) return;
    this.enemyShots.push(...plan.bullets);
    if (plan.burst) {
      this.bursts.push({ ...plan.burst, timer: 0.13, aimed: attack === 'boss' });
    }
    this.emit({ type: 'enemyShoot' });
  }

  private spawnMinions(dt: number): void {
    this.minionTimer -= dt;
    if (this.minionTimer > 0) return;
    this.minionTimer = 3.5;
    const boss = this.enemies.find((e) => SPECIES[e.species].movement === 'boss');
    if (!boss || this.enemies.length > MAX_MINIONS) return;
    this.spawn('broodlings', boss.x, boss.y + boss.halfH, this.enemies.length);
  }

  private updateWarp(dt: number): void {
    const warp = this.warp!;
    const p = this.player;
    const { track } = warp;
    const center = warpCenterAt(track, warp.distance);
    const clearance = track.halfWidth - PLAYER.hitHalfWidth;

    if (p.regen > 0 || p.invulnerable > 0 || this.invulnerableMode) {
      // The tunnel waits while the ship reassembles and gently keeps it inside.
      p.x = clamp(p.x, center - clearance, center + clearance);
      if (p.regen > 0) return;
    }
    warp.distance += track.speed * dt;

    if (!this.invulnerableMode && p.invulnerable === 0 && hitsWall(track, warp.distance, p.x)) {
      this.killPlayer();
      return;
    }
    if (warp.distance >= track.length) {
      this.award(130 + 10 * this.rng.int(0, 4), p.x, p.y - 14);
      this.completeLevel();
    }
  }

  /** The scenery stops once the end of the trench is in place. */
  private scrollTrench(dt: number): void {
    const def = this.def;
    if (!this.trench || def.kind !== 'trench') return;
    const moving =
      this.survivalLeft > 0 || this.enemies.some((e) => e.species === def.species && e.y < e.homeY);
    if (moving) this.trench.distance += TRENCH.speed * dt;
  }

  private updateTrench(dt: number, def: Extract<LevelDef, { kind: 'trench' }>): void {
    if (this.survivalLeft > 0) {
      this.survivalLeft = Math.max(0, this.survivalLeft - dt);
      if (this.survivalLeft === 0) {
        const target = this.spawn(def.species, WORLD_WIDTH / 2, FIELD.top - 8, 0);
        target.homeY = FIELD.top + 24;
      } else if (this.survivalLeft > TRENCH.clearRun) {
        this.spawnTurrets(dt);
      }
    }
    // Turrets left behind are gone for good.
    this.enemies = this.enemies.filter(
      (e) => e.species !== 'turrets' || e.y < FIELD.bottom + e.halfH,
    );
    this.replacePursuers(dt);
    this.sendPursuer(dt);
    this.fireTrench(dt);
  }

  /** Destroyed pursuers are replaced one at a time, by a ship coming up from below. */
  private replacePursuers(dt: number): void {
    const taken = this.enemies.filter((e) => e.species === 'interceptors').map((e) => e.index);
    const missing = [0, 1, 2].find((i) => !taken.includes(i));
    if (missing === undefined) {
      this.replaceTimer = TRENCH.replaceAfter;
      return;
    }
    this.replaceTimer -= dt;
    if (this.replaceTimer > 0) return;
    this.replaceTimer = TRENCH.replaceAfter;
    const x = WORLD_WIDTH / 2 + (missing - 1) * TRENCH.spread;
    const pursuer = this.spawn('interceptors', x, FIELD.bottom + 20, missing);
    pursuer.mode = 'returning';
    pursuer.timer = TRENCH.pursuerReload;
  }

  /** Now and then one pursuer leaves the formation and tries to close in on the ship. */
  private sendPursuer(dt: number): void {
    this.approachTimer -= dt;
    const p = this.player;
    if (this.approachTimer > 0 || !p.alive) return;
    const pursuers = this.enemies.filter((e) => e.species === 'interceptors');
    if (pursuers.length === 0 || pursuers.some((e) => e.mode !== 'formation')) return;
    this.approachTimer = TRENCH.approachEvery * this.rng.range(0.7, 1.3);
    const pursuer = this.rng.pick(pursuers);
    pursuer.mode = 'attacking';
    // It aims where the ship is now, so it can be dodged.
    pursuer.homeX = p.x;
    pursuer.homeY = Math.max(p.y + TRENCH.approachGap, TRENCH.ceiling + pursuer.halfH);
  }

  private spawnTurrets(dt: number): void {
    this.turretTimer -= dt;
    if (this.turretTimer > 0) return;
    this.turretTimer = TRENCH.turretEvery;
    const inset = TRENCH.wall + 4;
    const x = this.rng.sign() < 0 ? FIELD.left + inset : FIELD.right - inset;
    const turret = this.spawn('turrets', x, FIELD.top - 4, this.nextId);
    // It never stops: it scrolls away with the trench.
    turret.homeY = Infinity;
    turret.timer = 0.5;
  }

  /** Every pursuer and turret fires on its own clock. */
  private fireTrench(dt: number): void {
    const p = this.player;
    if (!p.alive) return;
    const speed = this.rules.bulletSpeed;
    for (const e of this.enemies) {
      e.timer -= dt;
      if (e.timer > 0 || this.enemyShots.length >= this.rules.maxEnemyBullets) continue;
      // No point-blank shots from an attacker either.
      if (e.species === 'interceptors' && e.mode === 'formation') {
        // Straight up the screen, from behind the ship.
        this.enemyShots.push({ x: e.x, y: e.y - e.halfH, vx: 0, vy: -speed * 0.55, ttl: 10 });
        e.timer = TRENCH.pursuerReload * this.rng.range(0.8, 1.2);
      } else if (
        e.species === 'turrets' &&
        e.y > FIELD.top &&
        e.y < p.y + 8 &&
        // No point-blank shots, which could not be dodged.
        Math.hypot(p.x - e.x, p.y - e.y) > 36
      ) {
        this.enemyShots.push(aimedShot(e, p.x, p.y - e.halfH, speed * 0.65));
        e.timer = TRENCH.turretReload * this.rng.range(0.8, 1.2);
      } else {
        continue;
      }
      this.emit({ type: 'enemyShoot' });
    }
  }

  private updateGem(dt: number): void {
    if (this.gemDelay !== null) {
      this.gemDelay -= dt;
      // Clearing the level early brings the gem out at once, so it is never skipped.
      if (this.gemDelay > 0 && this.phase !== 'clear') return;
      this.gemDelay = null;
      const margin = GEM.halfSize * 2;
      this.gem = { x: this.rng.range(FIELD.left + margin, FIELD.right - margin), y: FIELD.top };
      return;
    }
    const gem = this.gem;
    if (!gem) return;
    gem.y += GEM.speed * dt;

    const p = this.player;
    const caught =
      p.alive &&
      p.regen === 0 &&
      overlaps(
        p.x,
        p.y,
        PLAYER.width / 2,
        PLAYER.height / 2,
        gem.x,
        gem.y,
        GEM.halfSize,
        GEM.halfSize,
      );
    if (caught) {
      this.inventory.gems++;
      this.emit({ type: 'gem', x: gem.x, y: gem.y, count: this.inventory.gems });
    }
    if (caught || gem.y > FIELD.bottom) this.gem = null;
  }

  private resolveCollisions(): void {
    this.playerShots = this.playerShots.filter((shot) => {
      const target = this.enemies.find(
        (e) => this.targetable(e) && overlaps(shot.x, shot.y, 1, 3, e.x, e.y, e.halfW, e.halfH),
      );
      if (!target) return !this.hitObstacle(shot);
      this.levelStats.hits++;
      this.totalStats.hits++;
      this.damage(target, 1);
      return false;
    });

    const p = this.player;
    const vulnerable =
      this.phase === 'playing' &&
      p.alive &&
      p.regen === 0 &&
      p.invulnerable === 0 &&
      !this.invulnerableMode;
    if (!vulnerable) return;

    const touches = (x: number, y: number, halfW: number, halfH: number): boolean =>
      overlaps(p.x, p.y, PLAYER.hitHalfWidth, PLAYER.hitHalfHeight, x, y, halfW, halfH);

    if ([...this.enemyShots, ...this.shrapnel].some((s) => touches(s.x, s.y, 1, 1))) {
      this.killPlayer();
      return;
    }
    const rammed = this.enemies.find(
      (e) => e.visible && touches(e.x, e.y, e.halfW * 0.75, e.halfH * 0.75),
    );
    if (rammed) {
      if (!SPECIES[rammed.species].armoured) this.damage(rammed, rammed.hp);
      this.killPlayer();
    }
  }

  /** Damages the mushroom in the way of a shot, if there is one. */
  private hitObstacle(shot: Projectile): boolean {
    const obstacle = this.obstacles.find((o) =>
      overlaps(shot.x, shot.y, 1, 3, o.x, o.y, OBSTACLE.halfW, OBSTACLE.halfH),
    );
    if (!obstacle) return false;
    obstacle.hp--;
    if (obstacle.hp > 0) {
      this.emit({ type: 'hit', x: obstacle.x, y: obstacle.y });
    } else {
      this.obstacles = this.obstacles.filter((o) => o !== obstacle);
      this.emit({ type: 'explode', x: obstacle.x, y: obstacle.y, color: NEON.green, big: false });
    }
    return true;
  }

  private damage(enemy: Enemy, amount: number): void {
    enemy.hp -= amount;
    enemy.flash = 0.09;
    if (enemy.hp > 0) {
      this.emit({ type: 'hit', x: enemy.x, y: enemy.y });
      return;
    }
    this.destroy(enemy);
  }

  private destroy(enemy: Enemy): void {
    const species = SPECIES[enemy.species];
    const isBoss = species.movement === 'boss';
    const color = species.palettes[enemy.palette]![0];
    this.award(species.points, enemy.x, enemy.y);
    this.emit({ type: 'explode', x: enemy.x, y: enemy.y, color, big: isBoss || species.hp > 1 });

    if (species.volatile) this.scatterShrapnel(enemy.x, enemy.y);

    const def = this.def;
    if (def.kind === 'survival' && def.species === enemy.species) {
      // Survival waves never run out: recycle the object above the field.
      enemy.hp = species.hp;
      placeFalling(enemy, this.rng, 60);
      return;
    }

    this.enemies = this.enemies.filter((e) => e !== enemy);
    if (species.splitsInto) {
      for (const offset of [-7, 7]) {
        const x = clamp(enemy.x + offset, FIELD.left + 5, FIELD.right - 5);
        const piece = this.spawn(species.splitsInto, x, enemy.y, this.nextId);
        if (SPECIES[piece.species].movement === 'hop') {
          launch(piece, Math.sign(offset));
          piece.palette = enemy.palette;
        }
      }
    }
    if (isBoss) {
      for (const minion of this.enemies) {
        this.emit({ type: 'explode', x: minion.x, y: minion.y, color, big: false });
      }
      this.enemies = [];
      this.enemyShots = [];
      this.bursts = [];
    }
  }

  private scatterShrapnel(x: number, y: number): void {
    const offset = this.rng.range(0, Math.PI);
    for (let i = 0; i < 5; i++) {
      const angle = offset + (i / 5) * Math.PI * 2;
      this.shrapnel.push({
        x: x + Math.cos(angle) * 5,
        y: y + Math.sin(angle) * 5,
        vx: Math.cos(angle) * 48,
        vy: Math.sin(angle) * 48,
        ttl: 0.4,
      });
    }
  }

  private award(points: number, x: number, y: number): void {
    this.emit({ type: 'score', x, y, value: points });
    this.addScore(points);
  }

  private addScore(points: number): void {
    const { ships, converted } = this.inventory.addScore(points);
    for (let i = 0; i < ships; i++) this.emit({ type: 'extraShip' });
    for (let i = 0; i < converted; i++) {
      this.emit({ type: 'shipsFull', points: RULES.fullShipBonus });
    }
  }

  private killPlayer(): void {
    const p = this.player;
    this.emit({ type: 'playerDeath', x: p.x, y: p.y });
    this.enemyShots = [];
    this.shrapnel = [];
    this.bursts = [];
    this.inventory.gems = 0;
    if (this.bonus || !this.inventory.loseShip()) {
      p.alive = false;
      this.phase = 'dying';
      this.phaseTime = 0;
      return;
    }
    p.regen = PLAYER.regenSeconds;
    p.invulnerable = 0;
    if (this.warp) p.x = warpCenterAt(this.warp.track, this.warp.distance);
    else p.y = PLAYER.spawnY;
    this.emit({ type: 'regenerate', x: p.x, y: p.y });
  }

  private checkLevelClear(): void {
    if (this.phase !== 'playing' || this.warp) return;
    const def = this.def;
    if (def.kind === 'survival' || def.kind === 'trench') {
      // A survival wave ends on time, a trench run only once its target is destroyed.
      if (this.survivalLeft > 0) return;
      if (def.kind === 'trench' && this.enemies.some((e) => e.species === def.species)) return;
      for (const e of this.enemies) {
        if (e.y > FIELD.top) {
          const color = SPECIES[e.species].palettes[e.palette]![0];
          this.emit({ type: 'explode', x: e.x, y: e.y, color, big: false });
        }
      }
      this.enemies = [];
    } else if (this.enemies.length > 0) {
      return;
    }
    this.completeLevel();
  }

  private completeLevel(): void {
    if (this.bonus) this.award(RULES.tributeClearBonus, WORLD_WIDTH / 2, 90);
    this.phase = 'clear';
    this.phaseTime = 0;
    this.enemyShots = [];
    this.shrapnel = [];
    this.bursts = [];
    this.emit({ type: 'levelClear', level: this.level, kind: this.def.kind });
  }

  private advance(): void {
    if (this.wizard) {
      this.phase = 'over';
      this.emit({ type: 'wizardDone' });
      return;
    }
    if (this.level >= TOTAL_LEVELS) {
      this.phase = 'victory';
      this.emit({ type: 'victory' });
      return;
    }
    if (!this.bonus && this.inventory.redeemGems()) {
      this.startLevel(this.level, this.rng.pick(TRIBUTES));
    } else {
      this.startLevel(this.level + 1);
    }
  }
}
