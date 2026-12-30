import type { Game } from '../engine/game';
import { DX, DY, SIZE, cellX, cellY, type GameEvent } from '../engine/types';
import { Particles } from './particles';
import { QUALITY_LEVELS, QualityMonitor } from './quality';
import { ITEM_HUE, Sprites, hueIndex } from './sprites';

/** Ruang di sekeliling papan (dalam sel) untuk tembok tepi. */
const MARGIN = 0.8;
const SPAN = SIZE + MARGIN * 2;
const BG = '#090b1c';
const WALL_HUE = 270;
const FLOW_COLORS = 48;
const DEATH_SECONDS = 0.8;
const MAX_GLOWS = 120;

interface Ripple { x: number; y: number; age: number; hue: number }
interface Popup { x: number; y: number; age: number; text: string; color: string }
interface Star { x: number; y: number; speed: number; size: number; phase: number }

/** Gradasi badan bolak-balik hijau limau ke biru toska, sehingga bisa mengalir tanpa sambungan. */
const flowHue = (i: number): number => 85 + 100 * (0.5 - 0.5 * Math.cos((i / FLOW_COLORS) * Math.PI * 2));

/** Selisih antar sel bertetangga, termasuk yang menyeberangi tepi. */
const wrapDelta = (d: number): number => (d > 1 ? d - SIZE : d < -1 ? d + SIZE : d);

export class Renderer {
  readonly quality = new QualityMonitor();
  readonly particles = new Particles();
  private readonly ctx: CanvasRenderingContext2D;
  private readonly layer = document.createElement('canvas');
  private readonly bodyColors = Array.from({ length: FLOW_COLORS }, (_, i) => `hsl(${flowHue(i)}, 95%, 56%)`);
  private readonly sprites = new Sprites(this.bodyColors);
  private readonly bodyHues = Array.from({ length: FLOW_COLORS }, (_, i) => hueIndex(flowHue(i)));
  private readonly stars: Star[] = Array.from({ length: 70 }, () => ({
    x: Math.random() * SIZE,
    y: Math.random() * SIZE,
    speed: 0.15 + Math.random() * 0.6,
    size: 0.04 + Math.random() * 0.07,
    phase: Math.random() * 6.28,
  }));
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  private ripples: Ripple[] = [];
  private popups: Popup[] = [];
  /** Umur tiap gelombang "menelan" yang berjalan di badan, dalam detik. */
  private bulges: number[] = [];
  private scale = 1;
  private layerKey = '';
  private time = 0;
  private shake = 0;
  private flash = 0;
  private deathAge = -1;
  private shattered = 0;
  private headAngle = 0;
  private trail = 0;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    new ResizeObserver(() => this.resize()).observe(canvas);
    this.resize();
  }

  reset(): void {
    this.particles.clear();
    this.ripples = [];
    this.popups = [];
    this.bulges = [];
    this.shake = 0;
    this.flash = 0;
    this.deathAge = -1;
    this.shattered = 0;
    this.headAngle = 0;
    this.layerKey = '';
  }

  /** Beri tahu durasi frame sebenarnya supaya kualitas bisa menyesuaikan. */
  measure(frameMs: number): void {
    if (!this.quality.sample(frameMs)) return;
    this.particles.limit = QUALITY_LEVELS[this.quality.level]!.particles;
    this.particles.count = Math.min(this.particles.count, this.particles.limit);
    this.resize();
  }

  handle(event: GameEvent): void {
    if (event.type === 'win') {
      for (let i = 0; i < 8; i++) {
        this.particles.burst(Math.random() * SIZE, Math.random() * SIZE, 60, 14, i * 3, 1.4);
      }
      return;
    }
    if (event.type === 'obstacle') {
      for (const cell of event.cells) {
        this.particles.burst(cellX(cell) + 0.5, cellY(cell) + 0.5, 12, 7, hueIndex(WALL_HUE));
      }
      this.addShake(0.12);
      return;
    }
    const x = cellX(event.cell) + 0.5;
    const y = cellY(event.cell) + 0.5;
    if (event.type === 'die') {
      this.deathAge = 0;
      this.shattered = 0;
      this.addShake(0.6);
      if (!this.reducedMotion.matches) this.flash = 1;
      this.ripples.push({ x, y, age: 0, hue: 0 });
      this.particles.burst(x, y, 70, 18, hueIndex(0), 0.9);
      return;
    }
    if (event.type === 'bonus-expired') {
      this.particles.burst(x, y, 14, 4, hueIndex(200), 0.5);
      return;
    }
    const hue = ITEM_HUE[event.kind];
    const big = event.kind !== 'food';
    this.particles.burst(x, y, big ? 80 : 36, big ? 15 : 10, hueIndex(hue));
    this.particles.burst(x, y, big ? 30 : 14, 6, hueIndex(hue + 30), 1);
    this.ripples.push({ x, y, age: 0, hue });
    if (this.ripples.length > 4) this.ripples.shift();
    this.bulges.push(0);
    const text = event.kind === 'slow' ? 'LAMBAT' : event.kind === 'double' ? 'SKOR ×2' : `+${event.points}`;
    this.popups.push({
      // Jaga agar tulisan tidak terpotong di tepi papan.
      x: Math.min(SIZE - 2.5, Math.max(2.5, x)),
      y: Math.max(2, y),
      age: 0,
      text,
      color: `hsl(${hue}, 100%, 78%)`,
    });
    if (big) this.addShake(0.15);
  }

  /** `running` false berarti jeda: gambar tetap tampil tetapi ular tidak meninggalkan jejak. */
  render(game: Game, dtMs: number, running: boolean, countdown: number): void {
    const dt = Math.min(dtMs, 50) / 1000;
    this.time += dt;
    this.particles.update(dt);

    const { ctx } = this;
    this.updateLayer(game);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    let sx = 0;
    let sy = 0;
    if (this.shake > 0.005) {
      sx = (Math.random() - 0.5) * this.shake * this.scale;
      sy = (Math.random() - 0.5) * this.shake * this.scale;
      this.shake *= Math.exp(-7 * dt);
      ctx.fillStyle = BG;
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    }
    ctx.drawImage(this.layer, sx, sy);
    // Setelah ini satuannya sel, dengan titik nol di sudut kiri atas papan.
    ctx.setTransform(this.scale, 0, 0, this.scale, MARGIN * this.scale + sx, MARGIN * this.scale + sy);

    this.drawStars(dt);
    this.drawRipples(dt);
    this.drawPending(game);
    this.drawItems(game);
    this.drawSnake(game, dt, running);

    ctx.globalCompositeOperation = 'lighter';
    this.particles.draw(ctx, this.sprites);
    ctx.globalCompositeOperation = 'source-over';

    this.drawPopups(dt);
    if (this.flash > 0.01) {
      ctx.globalAlpha = this.flash * 0.35;
      ctx.fillStyle = '#ff3b4e';
      ctx.fillRect(-MARGIN, -MARGIN, SPAN, SPAN);
      ctx.globalAlpha = 1;
      this.flash *= Math.exp(-6 * dt);
    }
    if (countdown > 0) this.drawCountdown(countdown);
  }

  private addShake(amount: number): void {
    if (!this.reducedMotion.matches) this.shake = Math.max(this.shake, amount);
  }

  private resize(): void {
    const css = this.canvas.clientWidth;
    if (css === 0) return;
    const dpr = Math.min(devicePixelRatio || 1, QUALITY_LEVELS[this.quality.level]!.dpr);
    const px = Math.round(css * dpr);
    if (this.canvas.width === px && this.canvas.height === px) return;
    this.canvas.width = px;
    this.canvas.height = px;
    this.layer.width = px;
    this.layer.height = px;
    this.scale = px / SPAN;
    this.layerKey = '';
  }

  /** Latar, grid, dan tembok hanya digambar ulang saat ukuran atau tembok berubah. */
  private updateLayer(game: Game): void {
    const key = `${this.canvas.width}/${game.difficulty.id}/${game.wallsVersion}`;
    if (key === this.layerKey) return;
    this.layerKey = key;
    const ctx = this.layer.getContext('2d', { alpha: false })!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, this.layer.width, this.layer.height);
    ctx.setTransform(this.scale, 0, 0, this.scale, MARGIN * this.scale, MARGIN * this.scale);

    const haze = ctx.createRadialGradient(SIZE / 2, SIZE / 2, 0, SIZE / 2, SIZE / 2, SIZE * 0.72);
    haze.addColorStop(0, 'rgba(44, 52, 128, 0.42)');
    haze.addColorStop(1, 'rgba(44, 52, 128, 0)');
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, SIZE, SIZE);

    ctx.strokeStyle = 'rgba(128, 146, 255, 0.09)';
    ctx.lineWidth = 0.035;
    ctx.beginPath();
    for (let i = 1; i < SIZE; i++) {
      ctx.moveTo(i, 0);
      ctx.lineTo(i, SIZE);
      ctx.moveTo(0, i);
      ctx.lineTo(SIZE, i);
    }
    ctx.stroke();

    if (game.difficulty.border) {
      this.strokeTube(ctx, () => ctx.roundRect(-0.32, -0.32, SIZE + 0.64, SIZE + 0.64, 0.4));
    } else {
      ctx.strokeStyle = 'rgba(128, 220, 255, 0.28)';
      ctx.lineWidth = 0.06;
      ctx.setLineDash([0.35, 0.65]);
      ctx.strokeRect(0, 0, SIZE, SIZE);
      ctx.setLineDash([]);
    }
    this.drawWalls(ctx, game.walls);
  }

  /** Tabung neon: beberapa garis bertumpuk, dari cahaya lebar sampai inti terang. */
  private strokeTube(ctx: CanvasRenderingContext2D, path: () => void): void {
    const layers = [[1, 0.1, 55], [0.62, 0.18, 58], [0.32, 0.95, 62], [0.1, 1, 90]] as const;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (const [width, alpha, light] of layers) {
      ctx.strokeStyle = `hsla(${WALL_HUE}, 100%, ${light}%, ${alpha})`;
      ctx.lineWidth = width;
      ctx.beginPath();
      path();
      ctx.stroke();
    }
  }

  private drawWalls(ctx: CanvasRenderingContext2D, walls: Uint8Array): void {
    ctx.globalCompositeOperation = 'lighter';
    for (let c = 0; c < walls.length; c++) {
      if (walls[c]) this.sprites.glow(ctx, hueIndex(WALL_HUE), cellX(c) + 0.5, cellY(c) + 0.5, 3);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#2c1360';
    for (let c = 0; c < walls.length; c++) if (walls[c]) ctx.fillRect(cellX(c), cellY(c), 1, 1);
    // Garis luar hanya di sisi yang tidak menempel ke tembok lain. Rintangan tak pernah menyentuh tepi.
    this.strokeWallEdges(ctx, walls);
  }

  private strokeWallEdges(ctx: CanvasRenderingContext2D, walls: Uint8Array): void {
    const edges = () => {
      for (let c = 0; c < walls.length; c++) {
        if (!walls[c]) continue;
        const x = cellX(c);
        const y = cellY(c);
        if (!walls[c - SIZE]) { ctx.moveTo(x, y); ctx.lineTo(x + 1, y); }
        if (!walls[c + SIZE]) { ctx.moveTo(x, y + 1); ctx.lineTo(x + 1, y + 1); }
        if (!walls[c - 1]) { ctx.moveTo(x, y); ctx.lineTo(x, y + 1); }
        if (!walls[c + 1]) { ctx.moveTo(x + 1, y); ctx.lineTo(x + 1, y + 1); }
      }
    };
    for (const [width, light] of [[0.2, 64], [0.07, 90]] as const) {
      ctx.strokeStyle = `hsl(${WALL_HUE}, 100%, ${light}%)`;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.beginPath();
      edges();
      ctx.stroke();
    }
  }

  private drawStars(dt: number): void {
    const { ctx } = this;
    ctx.fillStyle = '#b9c6ff';
    for (const s of this.stars) {
      s.y += s.speed * dt;
      if (s.y > SIZE) {
        s.y = 0;
        s.x = Math.random() * SIZE;
      }
      ctx.globalAlpha = 0.3 + 0.25 * Math.sin(this.time * 2 + s.phase);
      ctx.fillRect(s.x, s.y, s.size, s.size);
    }
    ctx.globalAlpha = 1;
  }

  /** Riak: sel-sel di sekitar cincin yang melebar ikut menyala. */
  private drawRipples(dt: number): void {
    const { ctx } = this;
    for (const r of this.ripples) {
      r.age += dt;
      const radius = r.age * 17;
      const fade = 1 - r.age / 0.8;
      if (fade <= 0) continue;
      ctx.fillStyle = `hsl(${r.hue}, 100%, 62%)`;
      const reach = radius + 1.5;
      const x1 = Math.min(SIZE - 1, Math.ceil(r.x + reach));
      const y1 = Math.min(SIZE - 1, Math.ceil(r.y + reach));
      for (let y = Math.max(0, Math.floor(r.y - reach)); y <= y1; y++) {
        for (let x = Math.max(0, Math.floor(r.x - reach)); x <= x1; x++) {
          const off = Math.abs(Math.hypot(x + 0.5 - r.x, y + 0.5 - r.y) - radius);
          if (off > 1.5) continue;
          ctx.globalAlpha = fade * (1 - off / 1.5) * 0.4;
          ctx.fillRect(x + 0.08, y + 0.08, 0.84, 0.84);
        }
      }
    }
    ctx.globalAlpha = 1;
    this.ripples = this.ripples.filter((r) => r.age < 0.8);
  }

  private drawPending(game: Game): void {
    if (!game.pending) return;
    const { ctx } = this;
    ctx.globalAlpha = 0.3 + 0.3 * Math.sin(this.time * 14);
    ctx.fillStyle = `hsl(${WALL_HUE}, 100%, 66%)`;
    for (const c of game.pending.cells) ctx.fillRect(cellX(c) + 0.06, cellY(c) + 0.06, 0.88, 0.88);
    ctx.globalAlpha = 1;
  }

  private drawItems(game: Game): void {
    const { ctx } = this;
    if (game.food >= 0) {
      const x = cellX(game.food) + 0.5;
      const y = cellY(game.food) + 0.5;
      const pulse = Math.sin(this.time * 5);
      this.glowAt(hueIndex(ITEM_HUE.food), x, y, 3.6 + pulse * 0.5);
      this.sprites.item(ctx, 'food', x, y, 1.3 + pulse * 0.08);
    }
    const { bonus } = game;
    if (!bonus) return;
    const x = cellX(bonus.cell) + 0.5;
    const y = cellY(bonus.cell) + 0.5;
    const hue = ITEM_HUE[bonus.kind];
    this.glowAt(hueIndex(hue), x, y, 4.6 + Math.sin(this.time * 8) * 0.7);
    // Berkedip menjelang hilang.
    if (bonus.remaining > 1500 || Math.sin(this.time * 22) > -0.3) {
      this.sprites.item(ctx, bonus.kind, x, y + Math.sin(this.time * 4) * 0.08, 1.45);
    }
    ctx.strokeStyle = `hsl(${hue}, 100%, 75%)`;
    ctx.lineWidth = 0.12;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(x, y, 1.05, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * bonus.remaining) / bonus.duration);
    ctx.stroke();
  }

  private glowAt(hue: number, x: number, y: number, size: number): void {
    this.ctx.globalCompositeOperation = 'lighter';
    this.sprites.glow(this.ctx, hue, x, y, size);
    this.ctx.globalCompositeOperation = 'source-over';
  }

  private drawSnake(game: Game, dt: number, running: boolean): void {
    const { ctx } = this;
    const { snake, prevTail, progress: p } = game;
    const n = snake.length;

    let first = 0;
    if (this.deathAge >= 0) {
      this.deathAge += dt;
      first = Math.min(n, Math.ceil((this.deathAge / DEATH_SECONDS) * n));
      for (; this.shattered < first; this.shattered++) {
        const c = snake[this.shattered]!;
        const hue = this.bodyHues[this.colorAt(this.shattered)]!;
        // Ular panjang membagi jatah partikelnya ke semua ruas.
        this.particles.burst(cellX(c) + 0.5, cellY(c) + 0.5, Math.max(2, Math.min(12, 400 / n)), 8, hue, 0.9);
      }
      if (first >= n) return;
    }

    for (let i = 0; i < this.bulges.length; i++) this.bulges[i]! += running ? dt : 0;
    if (this.bulges.length > 0 && this.bulges[0]! * 26 > n + 4) this.bulges.shift();

    ctx.save();
    if (!game.difficulty.border) {
      // Bagian yang menyeberang tepi digambar dua kali, jadi sisanya harus terpotong rapi.
      ctx.beginPath();
      ctx.rect(0, 0, SIZE, SIZE);
      ctx.clip();
    }

    const stride = Math.max(QUALITY_LEVELS[this.quality.level]!.glowStride, Math.ceil(n / MAX_GLOWS));
    const glowSize = 2.4 + Math.min(stride, 4) * 0.4;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.min(0.7, 0.3 * stride);
    for (let j = Math.max(1, first); j < n; j += stride) {
      const c = snake[j]!;
      this.sprites.glow(ctx, this.bodyHues[this.colorAt(j)]!, cellX(c) + 0.5, cellY(c) + 0.5, glowSize);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    // Dari ekor ke kepala. Tiap potongan melewati pusat sel j, jadi sudut belokan tetap tepat di jalurnya.
    for (let j = n - 1; j >= Math.max(1, first); j--) {
      const c = snake[j]!;
      const ahead = snake[j - 1]!;
      const behind = j + 1 < n ? snake[j + 1]! : prevTail;
      const x = cellX(c) + 0.5;
      const y = cellY(c) + 0.5;
      const ax = x + wrapDelta(cellX(ahead) - cellX(c)) * p;
      const ay = y + wrapDelta(cellY(ahead) - cellY(c)) * p;
      const bx = x + wrapDelta(cellX(behind) - cellX(c)) * (1 - p);
      const by = y + wrapDelta(cellY(behind) - cellY(c)) * (1 - p);
      const color = this.colorAt(j);
      const width = this.widthAt(j, n);
      const isTail = j === n - 1;
      this.segment(color, width, ax, ay, x, y, bx, by, isTail);
      const wx = this.wrapOffset(ax, bx);
      const wy = this.wrapOffset(ay, by);
      if (wx !== 0 || wy !== 0) {
        this.segment(color, width, ax + wx, ay + wy, x + wx, y + wy, bx + wx, by + wy, isTail);
      }
    }

    if (first === 0) {
      const neck = snake[1] ?? snake[0]!;
      const dx = wrapDelta(cellX(snake[0]!) - cellX(neck));
      const dy = wrapDelta(cellY(snake[0]!) - cellY(neck));
      const hx = cellX(neck) + 0.5 + dx * p;
      const hy = cellY(neck) + 0.5 + dy * p;
      this.turnHead(Math.atan2(dy, dx), dt);
      this.drawHead(hx, hy, game);
      const wx = this.wrapOffset(hx, hx);
      const wy = this.wrapOffset(hy, hy);
      if (wx !== 0 || wy !== 0) this.drawHead(hx + wx, hy + wy, game);
      if (running && this.deathAge < 0) this.emitTrail(hx, hy, dt, game);
    }
    ctx.restore();
  }

  /** Geseran untuk salinan di sisi seberang bila potongan melewati (atau menyentuh) tepi. */
  private wrapOffset(a: number, b: number): number {
    if (Math.min(a, b) < 0.5) return SIZE;
    if (Math.max(a, b) > SIZE - 0.5) return -SIZE;
    return 0;
  }

  private segment(
    color: number, width: number,
    ax: number, ay: number, x: number, y: number, bx: number, by: number,
    isTail: boolean,
  ): void {
    const { ctx, sprites } = this;
    if (isTail) sprites.disc(ctx, color, bx, by, width);
    if ((ax === bx || ay === by) && !isTail) {
      sprites.bar(ctx, color, bx, by, ax, ay, width); // lurus: cukup satu batang
      return;
    }
    sprites.bar(ctx, color, bx, by, x, y, width);
    sprites.disc(ctx, color, x, y, width);
    sprites.bar(ctx, color, x, y, ax, ay, width);
  }

  private colorAt(j: number): number {
    const i = Math.floor(j * 1.6 - this.time * 16) % FLOW_COLORS;
    return i < 0 ? i + FLOW_COLORS : i;
  }

  private widthAt(j: number, n: number): number {
    const fromTail = n - 1 - j;
    let width = fromTail < 8 ? 0.34 + fromTail * 0.05 : 0.74;
    for (const age of this.bulges) {
      const d = j - age * 26;
      if (d > -5 && d < 5) width += 0.28 * Math.exp(-d * d * 0.2);
    }
    return width;
  }

  private turnHead(target: number, dt: number): void {
    let diff = target - this.headAngle;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    this.headAngle += diff * (1 - Math.exp(-28 * dt));
  }

  private drawHead(x: number, y: number, game: Game): void {
    const { ctx } = this;
    const color = this.colorAt(0);
    this.glowAt(this.bodyHues[color]!, x, y, 4.2);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(this.headAngle);
    // Lidah menjulur sesekali.
    const flick = Math.sin(this.time * 3) > 0.55 ? Math.abs(Math.sin(this.time * 24)) : 0;
    if (flick > 0.1 && game.status === 'playing') {
      ctx.strokeStyle = '#ff5a6e';
      ctx.lineWidth = 0.09;
      const tip = 0.5 + flick * 0.45;
      ctx.beginPath();
      ctx.moveTo(0.4, 0);
      ctx.lineTo(tip, 0);
      ctx.lineTo(tip + 0.16, -0.13);
      ctx.moveTo(tip, 0);
      ctx.lineTo(tip + 0.16, 0.13);
      ctx.stroke();
    }
    ctx.fillStyle = this.bodyColors[color]!;
    ctx.beginPath();
    ctx.ellipse(0.04, 0, 0.56, 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    for (const side of [-1, 1]) {
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(0.16, side * 0.25, 0.19, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0a0c20';
      ctx.beginPath();
      ctx.arc(0.23, side * 0.25, 0.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private emitTrail(x: number, y: number, dt: number, game: Game): void {
    this.trail += dt * 38;
    const hue = game.doubleMs > 0 ? ITEM_HUE.double : game.slowMs > 0 ? ITEM_HUE.slow : flowHue(this.colorAt(0));
    while (this.trail >= 1) {
      this.trail--;
      const spread = () => (Math.random() - 0.5) * 2.4;
      this.particles.emit(
        x + (Math.random() - 0.5) * 0.6,
        y + (Math.random() - 0.5) * 0.6,
        spread() - DX[game.dir] * 2,
        spread() - DY[game.dir] * 2,
        0.35 + Math.random() * 0.45,
        0.2 + Math.random() * 0.3,
        hueIndex(hue),
      );
    }
  }

  private drawPopups(dt: number): void {
    if (this.popups.length === 0) return;
    for (const p of this.popups) {
      p.age += dt;
      const t = p.age / 0.9;
      if (t >= 1) continue;
      const pop = Math.min(1, t * 8);
      this.text(p.text, p.x, p.y - 0.6 - t * 1.6, 1.35 * (1.5 - 0.5 * pop), p.color, 1 - t * t);
    }
    this.popups = this.popups.filter((p) => p.age < 0.9);
  }

  private drawCountdown(ms: number): void {
    const n = Math.ceil(ms / 400);
    const t = 1 - (ms % 400) / 400;
    this.text(String(n), SIZE / 2, SIZE / 2 - 3, 4.5 - t, '#ffffff', 1 - t * 0.7);
  }

  /** Teks digambar dalam piksel asli karena font berukuran pecahan sel tampil buruk. */
  private text(text: string, x: number, y: number, size: number, color: string, alpha: number): void {
    const { ctx, scale } = this;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.font = `${Math.round(size * scale)}px "Tilt Neon", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, (x + MARGIN) * scale, (y + MARGIN) * scale);
    ctx.restore();
  }
}
