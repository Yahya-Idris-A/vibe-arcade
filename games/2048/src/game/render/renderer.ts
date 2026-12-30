import { SIZE, type Dir, type Grid, type Merge } from '../engine/board';
import type { Snapshot, Step } from '../engine/game';
import { CANDIES, levelOf } from './palette';
import { Particles } from './particles';
import { QUALITY_LEVELS, QualityMonitor } from './quality';
import { FONT, SHINE_FRAMES, SPRITE_SPAN, Sprites } from './sprites';
import { createSpring, isAtRest, stepSpring, type Spring } from './spring';

const DX = [0, 1, 0, -1] as const;
const DY = [-1, 0, 1, 0] as const;
const MAX_PIXELS = 4_500_000;
const SPAWN_DELAY = 0.09;
/** Jarak (dalam sel) saat ubin yang melebur dianggap sudah menyentuh pasangannya. */
const CONTACT = 0.3;
const RING_SECONDS = 0.5;
const POPUP_SECONDS = 0.85;
const SHINE_LEVEL = levelOf(128);
const SHINE_PERIOD = 3.2;
const SHINE_SECONDS = 0.7;

interface View {
  id: number;
  value: number;
  x: Spring;
  y: Spring;
  scale: Spring;
  /** Positif: melebar dan memendek. Negatif: menyempit dan memanjang. */
  deform: Spring;
  delay: number;
  ash: number;
  /** Detik menuju warna memudar; Infinity selama permainan berjalan. */
  ashIn: number;
}
interface Pending { keep: View; gone: View; value: number; horizontal: boolean }
interface Ring { x: number; y: number; age: number; level: number }
interface Popup { x: number; y: number; age: number; text: string }
interface Bubble { x: number; y: number; size: number; speed: number; phase: number }

export class Renderer {
  readonly quality = new QualityMonitor();
  readonly particles = new Particles();
  /** Dipanggil tepat saat dua ubin menyatu, untuk suara dan getar. */
  onMerge: ((value: number, order: number) => void) | null = null;

  private readonly ctx: CanvasRenderingContext2D;
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  private sprites: Sprites | null = null;
  private warm = false;
  private views: View[] = [];
  private pending: Pending[] = [];
  private rings: Ring[] = [];
  private popups: Popup[] = [];
  private readonly bubbles: Bubble[] = Array.from({ length: QUALITY_LEVELS[0]!.bubbles }, () => ({
    x: Math.random(),
    y: Math.random(),
    size: 18 + Math.random() ** 2 * 90,
    speed: 8 + Math.random() * 16,
    phase: Math.random() * 6.28,
  }));
  private readonly boardX = createSpring(0);
  private readonly boardY = createSpring(0);
  private time = 0;
  private mergeOrder = 0;

  private dpr = 1;
  private spriteDpr = 0;
  private width = 0;
  private height = 0;
  private left = 0;
  private top = 0;
  private board = 0;
  private pad = 0;
  private tile = 0;
  private pitch = 0;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly stage: HTMLElement) {
    this.ctx = canvas.getContext('2d')!;
    const observer = new ResizeObserver(() => this.resize());
    observer.observe(stage);
    observer.observe(canvas);
    this.resize();
  }

  /** Sampel waktu antar frame; menurunkan kualitas jika perangkat kewalahan. */
  measure(frameMs: number): void {
    if (this.quality.sample(frameMs)) this.resize();
  }

  /** Font baru selesai dimuat: angka pada ubin digambar ulang. */
  rebuild(): void {
    this.sprites = null;
    this.resize();
  }

  /** Masih ada gerakan selain latar. */
  get busy(): boolean {
    return (
      this.particles.count > 0 || this.pending.length > 0 || this.rings.length > 0 || this.popups.length > 0 ||
      !isAtRest(this.boardX, 0.05) || !isAtRest(this.boardY, 0.05) ||
      this.views.some((v) =>
        v.delay > 0 || (v.ashIn < Infinity && v.ash < 1) || !isAtRest(v.x, 0.002) || !isAtRest(v.y, 0.002) ||
        !isAtRest(v.scale, 0.002) || !isAtRest(v.deform, 0.002))
    );
  }

  /** Menampilkan papan dari awal, semua ubin muncul berurutan. */
  reset(grid: Grid): void {
    this.views = [];
    this.pending = [];
    grid.forEach((tile, cell) => {
      if (tile) this.addView(tile.id, tile.value, cell, cell * 0.018);
    });
  }

  step(grid: Grid, dir: Dir, step: Step): void {
    this.flush();
    this.mergeOrder = 0;
    const horizontal = dir === 1 || dir === 3;
    const byGone = new Map(step.merges.map((m): [number, Merge] => [m.gone, m]));
    const byId = new Map(this.views.map((v): [number, View] => [v.id, v]));
    grid.forEach((tile, cell) => {
      if (!tile) return;
      const view = byId.get(tile.id);
      if (view) this.aim(view, cell);
      else this.addView(tile.id, tile.value, cell, SPAWN_DELAY);
    });
    this.views = this.views.filter((v) => !byGone.has(v.id));
    for (const [id, merge] of byGone) {
      const gone = byId.get(id);
      const keep = byId.get(merge.keep);
      if (!gone || !keep) continue;
      this.aim(gone, merge.to);
      this.pending.push({ keep, gone, value: merge.value, horizontal });
    }
    // Papan ikut terbawa sedikit ke arah geseran.
    this.push(dir, 40 + step.merges.length * 25);
  }

  undo(before: Snapshot): void {
    this.flush();
    const splits = new Map(before.splits);
    const byId = new Map(this.views.map((v): [number, View] => [v.id, v]));
    this.views = [];
    before.grid.forEach((tile, cell) => {
      if (!tile) return;
      let view = byId.get(tile.id);
      if (view) {
        this.views.push(view);
      } else {
        view = this.addView(tile.id, tile.value, splits.get(tile.id) ?? cell, 0);
        view.scale.value = 0.7;
      }
      if (view.value !== tile.value) this.squash(view, 5, 0);
      view.value = tile.value;
      view.ash = 0;
      view.ashIn = Infinity;
      this.aim(view, cell);
    });
  }

  blocked(dir: Dir): void {
    this.push(dir, 230);
    for (const v of this.views) {
      if (!this.reducedMotion.matches) v.deform.velocity += dir === 1 || dir === 3 ? -2.2 : 2.2;
    }
  }

  lose(): void {
    this.views.forEach((v) => {
      v.ashIn = 0.35 + (Math.round(v.y.target) * SIZE + Math.round(v.x.target)) * 0.07;
    });
  }

  celebrate(big: boolean): void {
    if (this.reducedMotion.matches) return;
    const amount = this.particles.scaled(big ? 340 : 110);
    for (let i = 0; i < amount; i++) {
      const fromLeft = i % 2 === 0;
      const angle = fromLeft ? -1.25 + Math.random() * 0.65 : -1.89 - Math.random() * 0.65;
      const speed = this.height * (1.1 + Math.random() * 1.5);
      this.particles.emit(
        fromLeft ? -10 : this.width + 10, this.height * (0.75 + Math.random() * 0.25), angle, speed,
        2 + Math.random() * 1.8, 11 + Math.random() * 9, Math.floor(Math.random() * 12), true,
      );
    }
  }

  render(dtMs: number): void {
    const { ctx, dpr, sprites } = this;
    if (!sprites || this.board <= 0) return;
    const dt = dtMs / 1000;
    this.time += dt;
    this.update(dt);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    if (!this.warm) this.warmUp(sprites);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.drawBubbles(sprites, dt);
    ctx.drawImage(sprites.tray, this.left + this.boardX.value, this.top + this.boardY.value, this.board, this.board);

    // Ubin yang sedang melebur ada di bawah, yang sedang mengembang di atas.
    for (const p of this.pending) this.drawTile(sprites, p.gone);
    for (const v of this.views) if (v.scale.value <= 1.02) this.drawTile(sprites, v);
    for (const v of this.views) if (v.scale.value > 1.02) this.drawTile(sprites, v);
    ctx.globalAlpha = 1;

    this.drawRings(dt);
    this.particles.draw(ctx, sprites, dpr);
    this.drawPopups(dt);
  }

  private update(dt: number): void {
    const still = this.reducedMotion.matches;
    stepSpring(this.boardX, 26, still ? 1 : 0.38, dt);
    stepSpring(this.boardY, 26, still ? 1 : 0.38, dt);
    for (const v of this.views) this.updateView(v, dt, still);
    for (const p of this.pending) this.updateView(p.gone, dt, still);
    for (let i = this.pending.length - 1; i >= 0; i--) {
      const { keep, gone } = this.pending[i]!;
      if (Math.abs(keep.x.value - gone.x.value) + Math.abs(keep.y.value - gone.y.value) < CONTACT) {
        this.fuse(this.pending.splice(i, 1)[0]!);
      }
    }
    this.particles.update(dt, this.tile * 13);
  }

  private updateView(v: View, dt: number, still: boolean): void {
    if (v.delay > 0) {
      v.delay -= dt;
      return;
    }
    stepSpring(v.x, 36, still ? 1 : 0.86, dt);
    stepSpring(v.y, 36, still ? 1 : 0.86, dt);
    stepSpring(v.scale, 25, still ? 1 : 0.42, dt);
    if (!still) {
      // Makin cepat meluncur, makin memanjang. Sisa goyangannya membuat ubin memantul saat berhenti.
      const speed = Math.abs(v.x.velocity) - Math.abs(v.y.velocity);
      v.deform.target = Math.max(-0.26, Math.min(0.26, speed * 0.011));
      stepSpring(v.deform, 30, 0.3, dt);
    }
    if (v.ashIn < Infinity) {
      const waiting = v.ashIn > 0;
      v.ashIn -= dt;
      if (waiting && !still) v.deform.velocity += (Math.random() - 0.5) * 220 * dt;
      if (!waiting) v.ash = Math.min(1, v.ash + dt * 4);
    }
  }

  /** Menyelesaikan gabungan yang belum bertemu, supaya langkah berikutnya tidak perlu menunggu. */
  private flush(): void {
    for (const p of this.pending) this.fuse(p);
    this.pending.length = 0;
  }

  private fuse({ keep, value, horizontal }: Pending): void {
    keep.value = value;
    const level = levelOf(value);
    this.squash(keep, 7 + level * 0.35, horizontal ? -7 : 7);
    this.onMerge?.(value, this.mergeOrder++);

    const x = this.centerX(keep);
    const y = this.centerY(keep);
    this.popups.push({ x: x + this.tile * 0.3, y, age: 0, text: `+${value}` });
    if (this.reducedMotion.matches) return;
    this.rings.push({ x, y, age: 0, level });
    const amount = this.particles.scaled(9 + level * 3);
    const reach = this.tile * (3.2 + level * 0.28);
    for (let i = 0; i < amount; i++) {
      const angle = Math.random() * Math.PI * 2;
      this.particles.emit(
        x + Math.cos(angle) * this.tile * 0.35, y + Math.sin(angle) * this.tile * 0.35, angle - 0.25 * Math.cos(angle),
        reach * (0.35 + Math.random()), 0.4 + Math.random() * 0.45,
        this.tile * (0.06 + Math.random() * 0.13), i % 4 === 0 ? Math.max(0, level - 1) : level,
      );
    }
    if (level >= SHINE_LEVEL || this.mergeOrder >= 2) {
      const force = Math.min(420, 90 + level * 22 + this.mergeOrder * 40);
      const angle = Math.random() * Math.PI * 2;
      this.boardX.velocity += Math.cos(angle) * force;
      this.boardY.velocity += Math.sin(angle) * force;
    }
  }

  private squash(v: View, swell: number, deform: number): void {
    if (this.reducedMotion.matches) return;
    v.scale.velocity += swell;
    v.deform.velocity += deform;
  }

  private push(dir: Dir, force: number): void {
    if (this.reducedMotion.matches) return;
    this.boardX.velocity += DX[dir] * force;
    this.boardY.velocity += DY[dir] * force;
  }

  private addView(id: number, value: number, cell: number, delay: number): View {
    const view: View = {
      id, value, delay,
      x: createSpring(cell % SIZE),
      y: createSpring(Math.floor(cell / SIZE)),
      scale: { value: 0, velocity: 0, target: 1 },
      deform: createSpring(0),
      ash: 0,
      ashIn: Infinity,
    };
    this.views.push(view);
    return view;
  }

  private aim(view: View, cell: number): void {
    view.x.target = cell % SIZE;
    view.y.target = Math.floor(cell / SIZE);
  }

  private centerX(v: View): number {
    return this.left + this.pad + this.tile / 2 + v.x.value * this.pitch;
  }

  private centerY(v: View): number {
    return this.top + this.pad + this.tile / 2 + v.y.value * this.pitch;
  }

  private drawTile(sprites: Sprites, v: View): void {
    if (v.delay > 0 || v.scale.value <= 0.01) return;
    const { ctx, dpr } = this;
    const stretch = 1 + Math.max(-0.4, Math.min(0.4, v.deform.value));
    const sx = v.scale.value * stretch;
    const sy = v.scale.value / stretch;
    const x = this.centerX(v) + this.boardX.value;
    const y = this.centerY(v) + this.boardY.value;
    ctx.setTransform(dpr * sx, 0, 0, dpr * sy, x * dpr, y * dpr);
    const size = this.tile * SPRITE_SPAN;
    const level = levelOf(v.value);
    ctx.drawImage(sprites.tiles[level]!, -size / 2, -size / 2, size, size);
    if (level >= SHINE_LEVEL && v.ash === 0 && !this.reducedMotion.matches) {
      const t = ((this.time + v.id * 0.37) % SHINE_PERIOD) / SHINE_SECONDS;
      if (t < 1) ctx.drawImage(sprites.shine[Math.floor(t * SHINE_FRAMES)]!, -size / 2, -size / 2, size, size);
    }
    if (v.ash > 0) {
      ctx.globalAlpha = v.ash * 0.62;
      ctx.drawImage(sprites.ash, -size / 2, -size / 2, size, size);
      ctx.globalAlpha = 1;
    }
  }

  private drawBubbles(sprites: Sprites, dt: number): void {
    const count = QUALITY_LEVELS[this.quality.level]!.bubbles;
    const still = this.reducedMotion.matches;
    for (let i = 0; i < count; i++) {
      const b = this.bubbles[i]!;
      if (!still) {
        b.y -= (b.speed * dt) / this.height;
        if (b.y * this.height < -b.size) {
          b.y = 1 + b.size / this.height;
          b.x = Math.random();
        }
      }
      const sway = Math.sin(this.time * 0.6 + b.phase) * 14;
      this.ctx.drawImage(sprites.bubble, b.x * this.width + sway - b.size / 2, b.y * this.height - b.size / 2, b.size, b.size);
    }
  }

  private drawRings(dt: number): void {
    const { ctx, dpr } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const ring = this.rings[i]!;
      ring.age += dt;
      const t = ring.age / RING_SECONDS;
      if (t >= 1) {
        this.rings.splice(i, 1);
        continue;
      }
      const ease = 1 - (1 - t) ** 3;
      ctx.globalAlpha = (1 - t) * 0.9;
      ctx.strokeStyle = CANDIES[ring.level]!.light;
      ctx.lineWidth = this.tile * 0.1 * (1 - t);
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, this.tile * (0.5 + ease * (0.28 + ring.level * 0.035)), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  private drawPopups(dt: number): void {
    if (this.popups.length === 0) return;
    const { ctx, dpr } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.font = `800 ${Math.round(this.tile * 0.23)}px ${FONT}, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = this.tile * 0.07;
    ctx.strokeStyle = '#43195f';
    ctx.fillStyle = '#fff';
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i]!;
      p.age += dt;
      const t = p.age / POPUP_SECONDS;
      if (t >= 1) {
        this.popups.splice(i, 1);
        continue;
      }
      ctx.globalAlpha = Math.min(1, (1 - t) * 2.5);
      const y = p.y - this.tile * (0.34 + 0.3 * (1 - (1 - t) ** 3));
      ctx.strokeText(p.text, p.x, y);
      ctx.fillText(p.text, p.x, y);
    }
    ctx.globalAlpha = 1;
  }

  /** Menggambar tiap sprite sekali supaya sudah ada di memori GPU sebelum dibutuhkan. */
  private warmUp(sprites: Sprites): void {
    const all = [...sprites.tiles, ...sprites.shine, sprites.ash, sprites.bubble, sprites.bits];
    all.forEach((image, i) => this.ctx.drawImage(image, i, 0, 1, 1));
    this.ctx.clearRect(0, 0, all.length, 1);
    this.warm = true;
  }

  private resize(): void {
    const level = QUALITY_LEVELS[this.quality.level]!;
    this.particles.limit = level.particles;
    const rect = this.stage.getBoundingClientRect();
    this.width = this.canvas.clientWidth;
    this.height = this.canvas.clientHeight;
    if (rect.width < 40 || this.width === 0) return;
    const dpr = Math.min(devicePixelRatio || 1, level.dpr, Math.sqrt(MAX_PIXELS / (this.width * this.height)));
    const pixelWidth = Math.round(this.width * dpr);
    const pixelHeight = Math.round(this.height * dpr);
    if (this.canvas.width !== pixelWidth || this.canvas.height !== pixelHeight) {
      this.canvas.width = pixelWidth;
      this.canvas.height = pixelHeight;
    }
    // Saat kualitas turun, sprite lama cukup diperkecil; menggambar ulang semuanya justru membuat jeda.
    const changed = this.board !== rect.width || dpr > this.spriteDpr || !this.sprites;
    this.dpr = dpr;
    this.left = rect.left;
    this.top = rect.top;
    this.board = rect.width;
    this.pad = this.board * 0.032;
    const gap = this.board * 0.024;
    this.tile = (this.board - this.pad * 2 - gap * (SIZE - 1)) / SIZE;
    this.pitch = this.tile + gap;
    if (changed) {
      this.sprites = new Sprites(this.tile * dpr, this.board * dpr, this.pad * dpr, gap * dpr);
      this.spriteDpr = dpr;
      this.warm = false;
    }
  }
}
