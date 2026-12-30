import type { Game, Opened } from '../engine/game';
import { BARE, BLOOM, BROKEN, BoardLayer, FLAG, GRASS, HIVE, NUMBER, SPROUT, WRONG, isGrass } from './board-layer';
import { Bounds } from './bounds';
import { Camera, FRAME, type View } from './camera';
import { Particles } from './particles';
import { QUALITY_LEVELS, QualityMonitor } from './quality';
import { BEE, BUTTERFLY, DIRT, FLOWERS, PETAL, SHARD, SIGN, Sprites, TILE, grassId } from './sprites';

const MAX_PIXELS = 4_500_000;
/** Batas ukuran gambar papan, supaya papan sulit yang diperbesar tidak memenuhi memori GPU. */
const MAX_LAYER_PIXELS = 6_000_000;
const REBUILD_DELAY_MS = 140;
/** Gelombang pembukaan, dalam detik. */
const RING_STEP = 0.035;
const WAVE_MAX = 0.6;
const DEFEAT_WAVE = 1.3;
const VICTORY_WAVE = 1.4;
const PETAL_SECONDS = 2.6;
const SEED_WAVE = 0.45;
const POP_SECONDS = 0.38;
const SIGN_SECONDS = 0.95;
const SIGN_DROP = 0.13;
const FADE_SECONDS = 0.25;
const SHAKE_SECONDS = 0.5;
const GLIDE_SECONDS = 0.34;
/** Lebih dari ini, petak langsung berganti tanpa animasi sendiri. */
const MAX_ANIMS = 110;
const MAX_TILES = 64;

interface Pending { in: number; look: number }
interface Anim { age: number; seconds: number; sign: boolean }

export class Renderer {
  readonly quality = new QualityMonitor();
  readonly particles = new Particles();
  readonly camera = new Camera();
  /** Dipanggil saat ada yang mulai bergerak, supaya loop gambar dijalankan lagi. */
  onWake: (() => void) | null = null;
  onView: (() => void) | null = null;

  private readonly ctx: CanvasRenderingContext2D;
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  private readonly layer = new BoardLayer();
  private sprites: Sprites | null = null;
  private readonly pending = new Map<number, Pending>();
  private readonly anims = new Map<number, Anim>();
  private cursor = -1;
  private held = -1;
  private hovered = -1;
  private shake = 0;
  private petals = 0;
  /** Bagian petak yang rumputnya ikut terlempar, supaya jumlahnya tetap wajar di daerah luas. */
  private share = 1;
  /** Perayaan menunggu gelombang pembukaan terakhir selesai. */
  private later: { in: number; run: () => void } | null = null;
  private flingX = 0;
  private flingY = 0;
  private glide: { from: View; to: View; age: number } | null = null;

  private dpr = 1;
  private width = 0;
  private height = 0;
  private rebuildTimer = 0;
  private redrawAll = true;
  /** Bagian layar yang berubah di frame ini. */
  private readonly dirty = new Bounds();
  private readonly effects = new Bounds();
  private readonly lastEffects = new Bounds();

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
    new ResizeObserver(() => this.resize()).observe(canvas);
  }

  get still(): boolean {
    return this.reducedMotion.matches;
  }

  get busy(): boolean {
    return (
      this.redrawAll || this.pending.size > 0 || this.anims.size > 0 || this.particles.count > 0 || this.shake > 0 ||
      this.petals > 0 || this.later !== null || this.glide !== null || this.flingX !== 0 || this.flingY !== 0 || !this.effects.empty
    );
  }

  measure(frameMs: number): void {
    if (this.quality.sample(frameMs)) this.resize();
  }

  // --- Permainan ---

  /** `fresh` menumbuhkan rumputnya dari tanah kosong. */
  show(game: Game, fresh: boolean): void {
    const { board } = game;
    const size = board.cols * board.rows;
    const grow = fresh && !this.still;
    const look = new Uint8Array(size);
    for (let i = 0; i < size; i++) look[i] = grow ? BARE : game.open[i] ? NUMBER : game.flag[i] ? FLAG : GRASS;
    this.pending.clear();
    this.anims.clear();
    this.particles.count = 0;
    this.shake = this.petals = 0;
    this.later = null;
    this.stopCamera();
    this.held = this.hovered = -1;
    if (this.cursor >= size) this.cursor = -1;
    this.layer.reset(board, look, game.count);
    this.camera.setBoard(board.cols, board.rows);
    if (this.width > 0) this.build();
    if (grow) {
      const last = board.cols + board.rows;
      for (let i = 0; i < size; i++) this.plan(i, GRASS, (((i % board.cols) + Math.floor(i / board.cols)) / last) * SEED_WAVE);
    }
    this.viewChanged();
  }

  open(cells: readonly Opened[]): void {
    const rings = cells.at(-1)?.ring ?? 0;
    this.share = Math.min(1, MAX_TILES / cells.length);
    const step = Math.min(RING_STEP, WAVE_MAX / Math.max(1, rings));
    for (const { index, ring } of cells) this.plan(index, NUMBER, ring * step);
    this.wake();
  }

  flag(index: number, on: boolean): void {
    if (!on && !this.still && this.layer.look[index] === FLAG) {
      const { size } = this.camera;
      this.particles.emit(SIGN, this.x(index), this.y(index), (Math.random() - 0.5) * size * 9, -size * 9, 0.75, size, 0);
    }
    this.plan(index, on ? FLAG : GRASS, 0);
    this.wake();
  }

  /** Menggoyangkan papan tanda: petak ini terkunci. */
  refuse(index: number): void {
    if (this.still || this.layer.look[index] !== FLAG || this.anims.has(index)) return;
    this.lift(index, { age: SIGN_DROP, seconds: SIGN_SECONDS, sign: true });
    this.wake();
  }

  lose(game: Game): void {
    const { hit, board } = game;
    this.share = Math.min(1, MAX_TILES / board.mines);
    this.plan(hit, BROKEN, 0);
    const far = Math.hypot(board.cols, board.rows);
    for (let i = 0; i < game.mine.length; i++) {
      if (i === hit) continue;
      const wrong = game.flag[i] && !game.mine[i];
      if (!wrong && (!game.mine[i] || game.flag[i])) continue;
      const distance = Math.hypot((i % board.cols) - (hit % board.cols), Math.floor(i / board.cols) - Math.floor(hit / board.cols));
      this.plan(i, wrong ? WRONG : HIVE, 0.3 + (distance / far) * DEFEAT_WAVE);
    }
    this.wake();
  }

  /** `from` adalah petak terakhir yang dibuka; bunga mekar dari sana. */
  win(game: Game, from: number): void {
    const { cols, rows } = game.board;
    const far = Math.hypot(cols, rows);
    this.later = { in: this.still ? FADE_SECONDS : WAVE_MAX, run: () => {
      for (let i = 0; i < game.mine.length; i++) {
        const look = game.mine[i] ? BLOOM : game.count[i] === 0 ? SPROUT : 0;
        if (!look) continue;
        const distance = Math.hypot((i % cols) - (from % cols), Math.floor(i / cols) - Math.floor(from / cols));
        this.plan(i, look, (distance / far) * VICTORY_WAVE);
      }
      if (!this.still) this.petals = PETAL_SECONDS;
    } };
    this.wake();
  }

  // --- Penunjuk dan kamera ---

  setHover(index: number): void {
    if (index !== this.hovered) this.hovered = this.mark(this.hovered, index);
  }

  setHeld(index: number): void {
    if (index !== this.held) this.held = this.mark(this.held, index);
  }

  setCursor(index: number): void {
    if (index !== this.cursor) this.cursor = this.mark(this.cursor, index);
    if (index < 0) return;
    this.stopCamera();
    const { x, y } = this.camera;
    this.camera.reveal(index);
    if (x !== this.camera.x || y !== this.camera.y) this.moved(x, y);
  }

  pan(dx: number, dy: number): void {
    this.stopCamera();
    this.panBy(dx, dy);
  }

  zoom(x: number, y: number, factor: number): void {
    this.stopCamera();
    this.camera.zoomAt(x, y, factor);
    this.viewChanged();
    this.sharpenLater();
  }

  fling(vx: number, vy: number): void {
    if (this.still || Math.hypot(vx, vy) < 120) return;
    this.flingX = vx;
    this.flingY = vy;
    this.wake();
  }

  /** Berganti antara seluruh papan dan ukuran bermain. */
  toggleWhole(): void {
    const { camera } = this;
    const { cols, rows } = this.layer.board;
    if (camera.whole) this.glideTo(camera.centered(camera.start, cols / 2, rows / 2));
    else this.glideTo(camera.centered(camera.fit, cols / 2, rows / 2));
  }

  /** Mendekat ke titik yang disentuh. */
  approach(px: number, py: number): void {
    const { camera } = this;
    this.glideTo(camera.centered(camera.start, (px - camera.x) / camera.size, (py - camera.y) / camera.size));
  }

  // --- Gambar ---

  /** Memajukan animasi dan menggambar bagian yang berubah saja. */
  render(dtMs: number): void {
    const { ctx, dpr, sprites, layer, dirty } = this;
    if (!sprites) return;
    const dt = dtMs / 1000;
    this.moveCamera(dt);
    this.runPending(dt);
    for (const [i, anim] of this.anims) {
      this.addCell(i, anim.sign ? 1.1 : 0.2);
      if ((anim.age += dt) < anim.seconds) continue;
      this.anims.delete(i);
      layer.lifted.delete(i);
      layer.touch(i, false);
    }
    this.rainPetals(dt);
    this.particles.update(dt, this.camera.size);
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt / SHAKE_SECONDS);
      this.redrawAll = true;
    }
    layer.flush((i) => this.addCell(i, 0));

    this.lastEffects.copy(this.effects);
    this.effects.clear();
    this.particles.extend(this.effects);
    dirty.join(this.lastEffects);
    dirty.join(this.effects);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (this.redrawAll) {
      this.redrawAll = false;
      ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      this.draw(sprites);
    } else if (!dirty.empty) {
      const x = Math.floor(dirty.left * dpr);
      const y = Math.floor(dirty.top * dpr);
      const w = Math.ceil(dirty.right * dpr) - x;
      const h = Math.ceil(dirty.bottom * dpr) - y;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
      ctx.clearRect(x, y, w, h);
      this.draw(sprites);
      ctx.restore();
    }
    dirty.clear();
  }

  private draw(sprites: Sprites): void {
    const { ctx, dpr, layer, camera } = this;
    const cell = camera.size * dpr;
    const wobble = this.shake ** 2 * Math.min(14, camera.size * 0.35) * dpr;
    const x = Math.round(camera.x * dpr + Math.sin(this.shake * 41) * wobble);
    const y = Math.round(camera.y * dpr + Math.cos(this.shake * 53) * wobble);
    const scale = cell / layer.cell;
    const frame = layer.frame * scale;
    ctx.drawImage(layer.canvas, x - frame, y - frame, layer.canvas.width * scale, layer.canvas.height * scale);

    const { cols } = layer.board;
    const box = (i: number) => [x + (i % cols) * cell, y + Math.floor(i / cols) * cell, cell, cell] as const;
    for (const i of [this.hovered, this.held]) {
      if (i < 0 || !isGrass(layer.look[i]!)) continue;
      ctx.fillStyle = i === this.held ? 'rgb(30 70 10 / 0.3)' : 'rgb(255 255 255 / 0.28)';
      ctx.fillRect(...box(i));
    }
    for (const [i, anim] of this.anims) {
      const [left, top] = box(i);
      this.drawAnim(sprites, i, anim, left + cell / 2, top + cell / 2, cell);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    if (this.cursor >= 0) {
      const line = Math.max(2, cell * 0.09);
      const [left, top] = box(this.cursor);
      for (const [color, inset] of [['#fff', line * 0.5], ['#17324d', line * 1.4]] as const) {
        ctx.strokeStyle = color;
        ctx.lineWidth = line;
        ctx.strokeRect(left + inset, top + inset, cell - inset * 2, cell - inset * 2);
      }
    }
    this.particles.draw(ctx, sprites, dpr);
  }

  private drawAnim(sprites: Sprites, i: number, { age, seconds, sign }: Anim, x: number, y: number, cell: number): void {
    const { ctx, layer } = this;
    const t = Math.min(1, age / seconds);
    const look = layer.look[i]!;
    ctx.setTransform(1, 0, 0, 1, x, y);
    if (this.still) {
      // Petak lama memudar di atas papan yang sudah berganti.
      if (isGrass(look)) {
        ctx.globalAlpha = t;
        layer.drawContent(ctx, sprites, i, cell);
      } else {
        layer.drawContent(ctx, sprites, i, cell);
        ctx.globalAlpha = 1 - t;
        ctx.drawImage(sprites.grass(i, layer.board.cols), -cell / 2, -cell / 2, cell, cell);
      }
      ctx.globalAlpha = 1;
    } else if (sign) {
      // Menancap dari atas, lalu bergoyang pada kakinya.
      const drop = Math.max(0, 1 - age / SIGN_DROP);
      const sway = age - SIGN_DROP;
      const turn = sway > 0 ? Math.sin(sway * 24) * Math.exp(-sway * 5.5) * 0.42 : 0;
      const squash = sway > 0 ? 1 - Math.cos(sway * 30) * Math.exp(-sway * 13) * 0.3 : 1.15;
      ctx.translate(0, cell * 0.36 - drop ** 2 * cell * 0.9);
      ctx.rotate(turn);
      ctx.scale(2 - squash, squash);
      ctx.translate(0, -cell * 0.36);
      layer.drawContent(ctx, sprites, i, cell);
    } else {
      const pop = backOut(t);
      ctx.scale(pop, pop);
      if (look === GRASS) ctx.drawImage(sprites.grass(i, layer.board.cols), -cell / 2, -cell / 2, cell, cell);
      else layer.drawContent(ctx, sprites, i, cell);
    }
  }

  // --- Perubahan petak ---

  /** Rencana baru menggantikan rencana lama untuk petak yang sama. */
  private plan(index: number, look: number, seconds: number): void {
    this.pending.set(index, { in: this.still ? 0 : seconds, look });
  }

  private runPending(dt: number): void {
    if (this.later && (this.later.in -= dt) <= 0) {
      const { run } = this.later;
      this.later = null;
      run();
    }
    for (const [i, p] of this.pending) {
      if ((p.in -= dt) > 0) continue;
      this.pending.delete(i);
      this.change(i, p.look);
    }
  }

  private change(i: number, look: number): void {
    const { layer } = this;
    const before = layer.look[i]!;
    if (before === look) return;
    layer.look[i] = look;
    this.anims.delete(i);
    layer.lifted.delete(i);
    layer.touch(i, isGrass(before) !== isGrass(look));
    if (!this.visible(i)) return;
    if (this.still) {
      if (look !== GRASS) this.lift(i, { age: 0, seconds: FADE_SECONDS, sign: false });
      return;
    }
    if (isGrass(before) && !isGrass(look)) this.uproot(i);
    if (look === BROKEN) this.explode(i);
    else if (look === HIVE) this.swarm(i, 2, 5);
    if (look === FLAG) this.lift(i, { age: 0, seconds: SIGN_SECONDS, sign: true });
    else if ((look !== NUMBER || layer.counts[i]) && !(look === GRASS && before === FLAG)) {
      this.lift(i, { age: 0, seconds: POP_SECONDS, sign: false });
    }
  }

  private lift(i: number, anim: Anim): void {
    if (this.anims.size >= MAX_ANIMS && !this.still) return;
    this.anims.set(i, anim);
    this.layer.lifted.add(i);
    this.layer.touch(i, false);
  }

  // --- Efek ---

  private uproot(i: number): void {
    const { size } = this.camera;
    const x = this.x(i);
    const y = this.y(i);
    if (Math.random() < this.share) {
      this.particles.emit(
        TILE, x, y, (Math.random() - 0.5) * size * 9, -size * (6 + Math.random() * 5), 0.6 + Math.random() * 0.25, size * 0.94,
        grassId(i, this.layer.board.cols),
      );
    }
    this.scatter(DIRT, x, y, this.share === 1 ? 6 : this.share > 0.4 ? 3 : 1, 9, 0.2, 3);
  }

  private explode(i: number): void {
    const x = this.x(i);
    const y = this.y(i);
    this.shake = 1;
    this.scatter(SHARD, x, y, 34, 20, 0.34, 3);
    this.scatter(DIRT, x, y, 26, 16, 0.26, 3);
    this.swarm(i, 34, 13);
  }

  private swarm(i: number, amount: number, speed: number): void {
    const { size } = this.camera;
    const count = this.particles.scaled(amount);
    for (let n = 0; n < count; n++) {
      const a = Math.random() * Math.PI * 2;
      const v = size * speed * (0.3 + Math.random() * 0.7);
      this.particles.emit(BEE, this.x(i), this.y(i), Math.cos(a) * v, Math.sin(a) * v, 1.1 + Math.random() * 1.2, size * (0.4 + Math.random() * 0.2), 0);
    }
  }

  private scatter(kind: number, x: number, y: number, amount: number, speed: number, bit: number, colors: number): void {
    const { size } = this.camera;
    const count = this.particles.scaled(amount);
    for (let n = 0; n < count; n++) {
      const a = Math.random() * Math.PI * 2;
      const v = size * speed * (0.25 + Math.random() * 0.75);
      this.particles.emit(
        kind, x, y, Math.cos(a) * v, Math.sin(a) * v - size * speed * 0.35, 0.35 + Math.random() * 0.45,
        size * bit * (0.5 + Math.random()), Math.floor(Math.random() * colors),
      );
    }
  }

  /** Kelopak turun dari atas layar selama beberapa detik, ditemani kupu-kupu. */
  private rainPetals(dt: number): void {
    if (this.petals <= 0) return;
    const before = this.petals;
    this.petals = Math.max(0, before - dt);
    const size = Math.max(26, Math.min(44, this.camera.size));
    const due = Math.floor(before * 90) - Math.floor(this.petals * 90);
    for (let n = this.particles.scaled(due); n > 0; n--) {
      this.particles.emit(
        PETAL, Math.random() * this.width, -size * 0.5, (Math.random() - 0.5) * size * 4, this.height * (0.15 + Math.random() * 0.35),
        2 + Math.random() * 1.6, size * (0.35 + Math.random() * 0.3), Math.floor(Math.random() * FLOWERS),
      );
    }
    if (Math.floor(before * 7) !== Math.floor(this.petals * 7)) {
      this.particles.emit(
        BUTTERFLY, Math.random() * this.width, this.height * (0.4 + Math.random() * 0.6), (Math.random() - 0.5) * size * 5, -size * (2 + Math.random() * 3),
        2 + Math.random() * 1.5, size * (0.8 + Math.random() * 0.5), Math.floor(Math.random() * 3),
      );
    }
  }

  // --- Kamera ---

  private moveCamera(dt: number): void {
    if (this.glide) {
      const { from, to } = this.glide;
      const t = Math.min(1, (this.glide.age += dt) / GLIDE_SECONDS);
      const e = this.still ? 1 : 1 - (1 - t) ** 3;
      const mix = (a: number, b: number) => a + (b - a) * e;
      this.camera.set({ x: mix(from.x, to.x), y: mix(from.y, to.y), size: mix(from.size, to.size) });
      if (e >= 1) {
        this.glide = null;
        this.sharpenLater();
      }
      this.viewChanged();
    }
    if (this.flingX === 0 && this.flingY === 0) return;
    const { x, y } = this.camera;
    this.panBy(this.flingX * dt, this.flingY * dt);
    const drag = Math.exp(-4.2 * dt);
    this.flingX *= drag;
    this.flingY *= drag;
    const stopped = this.camera.x === x && this.camera.y === y;
    if (stopped || Math.hypot(this.flingX, this.flingY) < 12) this.flingX = this.flingY = 0;
  }

  private glideTo(to: View): void {
    this.stopCamera();
    const { x, y, size } = this.camera;
    this.glide = { from: { x, y, size }, to, age: 0 };
    this.wake();
  }

  private stopCamera(): void {
    this.glide = null;
    this.flingX = this.flingY = 0;
  }

  private panBy(dx: number, dy: number): void {
    const { x, y } = this.camera;
    this.camera.panBy(dx, dy);
    if (this.camera.x !== x || this.camera.y !== y) this.moved(x, y);
  }

  private moved(fromX: number, fromY: number): void {
    this.particles.shift(this.camera.x - fromX, this.camera.y - fromY);
    this.viewChanged();
  }

  private viewChanged(): void {
    this.redrawAll = true;
    this.onView?.();
    this.wake();
  }

  // --- Bantuan ---

  private wake(): void {
    if (this.sprites) this.onWake?.();
  }

  private x(i: number): number {
    return this.camera.x + ((i % this.layer.board.cols) + 0.5) * this.camera.size;
  }

  private y(i: number): number {
    return this.camera.y + (Math.floor(i / this.layer.board.cols) + 0.5) * this.camera.size;
  }

  private visible(i: number): boolean {
    const reach = this.camera.size / 2;
    const x = this.x(i);
    const y = this.y(i);
    return x > -reach && y > -reach && x < this.width + reach && y < this.height + reach;
  }

  private mark(before: number, after: number): number {
    for (const i of [before, after]) if (i >= 0) this.addCell(i, 0);
    this.wake();
    return after;
  }

  /** `extra` adalah ruang tambahan di sekeliling petak, dalam satuan petak. */
  private addCell(i: number, extra: number): void {
    const reach = this.camera.size * (0.5 + extra) + 1;
    const x = this.x(i);
    const y = this.y(i);
    this.dirty.add(x - reach, y - reach, x + reach, y + reach);
  }

  // --- Ukuran ---

  private resize(): void {
    const level = QUALITY_LEVELS[this.quality.level]!;
    this.particles.limit = level.particles;
    this.width = this.canvas.clientWidth;
    this.height = this.canvas.clientHeight;
    if (this.width < 40 || this.height < 40) return;
    this.dpr = Math.min(devicePixelRatio || 1, level.dpr, Math.sqrt(MAX_PIXELS / (this.width * this.height)));
    const pixelWidth = Math.round(this.width * this.dpr);
    const pixelHeight = Math.round(this.height * this.dpr);
    if (this.canvas.width !== pixelWidth || this.canvas.height !== pixelHeight) {
      this.canvas.width = pixelWidth;
      this.canvas.height = pixelHeight;
    }
    this.camera.resize(this.width, this.height);
    if (this.sprites) this.sharpenLater();
    else if (this.layer.look.length > 0) this.build();
    this.viewChanged();
  }

  /** Gambar papan yang lama cukup diskalakan dulu, lalu digambar ulang setelah ukurannya berhenti berubah. */
  private sharpenLater(): void {
    clearTimeout(this.rebuildTimer);
    this.rebuildTimer = window.setTimeout(() => {
      if (this.targetCell() === this.layer.cell) return;
      this.build();
      this.viewChanged();
    }, REBUILD_DELAY_MS);
  }

  private targetCell(): number {
    const { cols, rows } = this.layer.board;
    const most = Math.sqrt(MAX_LAYER_PIXELS / ((cols + FRAME * 2) * (rows + FRAME * 2)));
    return Math.max(4, Math.round(Math.min(this.camera.size * this.dpr, most)));
  }

  /** Dipanggil lagi setelah font angka selesai dimuat. */
  build(): void {
    if (this.width === 0) return;
    const cell = this.targetCell();
    this.sprites = new Sprites(cell);
    this.layer.build(this.sprites, cell);
    this.redrawAll = true;
  }
}

function backOut(t: number): number {
  const s = 2.2;
  return 1 + (s + 1) * (t - 1) ** 3 + s * (t - 1) ** 2;
}
