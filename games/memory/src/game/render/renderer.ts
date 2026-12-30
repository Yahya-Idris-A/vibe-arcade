import type { GameData } from '../engine/game';
import { THEMES, type ThemeId } from '../themes';
import { Bounds } from './bounds';
import { computeLayout, type Layout } from './layout';
import { CONFETTI, Particles, SPARK, STAR } from './particles';
import { QUALITY_LEVELS, QualityMonitor } from './quality';
import { createSpring, isAtRest, stepSpring, type Spring } from './spring';
import { COLORS, SHADOW_SPAN, SPRITE_SPAN, Sprites } from './sprites';

const MAX_PIXELS = 4_500_000;
/** Kartu yang berbalik dipotong menjadi irisan tegak dengan tinggi berbeda, supaya terlihat 3D di canvas 2D. */
const STRIP_PX = 3;
const MAX_STRIPS = 48;
const PERSPECTIVE = 0.42;
const DEAL_START = 0.35;
const DEAL_STEP = 0.034;
const HAT_LEAVE = 0.25;
/** Detik dari sentuhan sampai gambar kartu kedua terlihat. */
const REVEAL = 0.3;
const RING_SECONDS = 0.6;
const POPUP_SECONDS = 1.1;
const REBUILD_DELAY_MS = 150;

interface View {
  face: number;
  /** 0 tertutup, PI terbuka. */
  angle: Spring;
  /** Jarak dari tempat asalnya, dalam piksel CSS. */
  x: Spring;
  y: Spring;
  tilt: Spring;
  lift: Spring;
  gold: number;
  matched: boolean;
  delay: number;
  readonly area: Bounds;
}
interface Ring { x: number; y: number; age: number }
interface Popup { x: number; y: number; age: number; text: string; size: number }
interface Timer { in: number; run: () => void }

export class Renderer {
  readonly quality = new QualityMonitor();
  readonly particles = new Particles();
  /** Dipanggil saat ada yang mulai bergerak, supaya loop gambar dijalankan lagi. */
  onWake: (() => void) | null = null;
  onLayout: ((layout: Layout) => void) | null = null;

  private readonly ctx: CanvasRenderingContext2D;
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  private readonly sheets = new Map<ThemeId, HTMLImageElement | null>();
  private sprites: Sprites | null = null;
  private warm = false;
  private theme: ThemeId = 'sulap';
  private views: View[] = [];
  private rings: Ring[] = [];
  private popups: Popup[] = [];
  private timers: Timer[] = [];
  private hovered = -1;
  private readonly hat = createSpring(0);
  private hatFor = 0;

  private layout: Layout = computeLayout(12, 1, 1);
  private dpr = 1;
  private spriteScale = 0;
  private width = 0;
  private height = 0;
  private left = 0;
  private top = 0;
  private rebuildTimer = 0;
  private redrawAll = true;
  /** Bagian layar yang berubah di frame ini. */
  private readonly dirty = new Bounds();
  private readonly effects = new Bounds();
  private readonly lastEffects = new Bounds();

  constructor(private readonly canvas: HTMLCanvasElement, private readonly stage: HTMLElement) {
    this.ctx = canvas.getContext('2d')!;
    const observer = new ResizeObserver(() => this.resize());
    observer.observe(stage);
    observer.observe(canvas);
  }

  get still(): boolean {
    return this.reducedMotion.matches;
  }

  get busy(): boolean {
    return (
      this.sprites !== null &&
      (this.redrawAll || this.timers.length > 0 || this.hatVisible || !this.effects.empty ||
        this.particles.count > 0 || this.rings.length > 0 || this.popups.length > 0 || this.views.some((v) => this.moving(v)))
    );
  }

  measure(frameMs: number): void {
    if (this.quality.sample(frameMs)) this.resize();
  }

  /** Menampilkan permainan. `deal` membagikan kartu dari topi; tanpa itu kartu langsung di tempatnya. */
  async show(game: GameData, deal: boolean): Promise<void> {
    this.theme = game.theme;
    this.sprites = null;
    this.timers = [];
    this.rings = [];
    this.popups = [];
    this.particles.count = 0;
    this.hatFor = 0;
    this.hat.value = this.hat.velocity = this.hat.target = 0;
    this.hovered = -1;
    this.views = game.cards.map((face, i) => {
      const matched = game.matched[i]!;
      return {
        face, matched, gold: matched ? 1 : 0, delay: 0,
        angle: createSpring(matched || game.open.includes(i) ? Math.PI : 0),
        x: createSpring(0), y: createSpring(0), tilt: createSpring(0), lift: createSpring(0), area: new Bounds(),
      };
    });
    const views = this.views;
    this.resize();
    if (!this.sheets.has(game.theme)) this.sheets.set(game.theme, await loadSheet(game.theme));
    if (this.views !== views) return; // permainan lain sudah dimulai selagi gambar dimuat
    this.build();
    if (deal && !this.still) this.deal();
    this.wake();
  }

  open(index: number): void {
    const v = this.views[index];
    if (!v) return;
    v.angle.target = Math.PI;
    if (!this.still) v.lift.velocity += 9;
    this.wake();
  }

  close(indexes: readonly number[]): void {
    for (const i of indexes) {
      const v = this.views[i];
      if (!v) continue;
      v.angle.target = 0;
      if (!this.still) v.lift.velocity += 6;
    }
    this.wake();
  }

  /** Efek menyusul setelah gambar kedua terlihat; `onReveal` dipakai untuk suara dan getar. */
  match(pair: readonly number[], combo: number, onReveal: () => void): void {
    this.after(REVEAL, () => {
      onReveal();
      let midX = 0;
      let midY = 0;
      for (const i of pair) {
        const v = this.views[i]!;
        v.matched = true;
        const x = this.homeX(i);
        const y = this.homeY(i);
        midX += x / 2;
        midY += y / 2;
        if (this.still) continue;
        v.lift.velocity += 13;
        v.tilt.velocity += (Math.random() < 0.5 ? -1 : 1) * 3;
        this.rings.push({ x, y, age: 0 });
        this.burst(x, y, combo);
      }
      if (combo >= 2) {
        const size = Math.min(64, this.layout.height * (0.26 + Math.min(combo, 8) * 0.022));
        const half = size * 2.7;
        // Hanya satu tulisan, supaya combo cepat tidak bertumpuk.
        this.popups = [{
          x: Math.max(half, Math.min(this.width - half, midX)), y: midY, age: 0, text: `Combo ×${combo}`, size,
        }];
      }
    });
  }

  miss(pair: readonly number[], onReveal: () => void): void {
    this.after(REVEAL + 0.12, () => {
      onReveal();
      if (this.still) return;
      for (const i of pair) this.views[i]!.x.velocity += this.layout.width * 5.5;
    });
  }

  win(): void {
    if (this.still) return;
    const { cols } = this.layout;
    this.views.forEach((v, i) => {
      this.after(0.75 + ((i % cols) + Math.floor(i / cols)) * 0.07, () => {
        v.lift.velocity += 14;
      });
    });
    for (const delay of [0.7, 1.15, 1.6]) this.after(delay, () => this.confetti(170));
  }

  hover(index: number): void {
    if (index === this.hovered) return;
    const previous = this.views[this.hovered];
    if (previous) previous.lift.target = 0;
    this.hovered = index;
    const v = this.views[index];
    if (v && !v.matched && !this.still) v.lift.target = 0.35;
    this.wake();
  }

  confetti(amount: number): void {
    const count = this.particles.scaled(amount);
    for (let i = 0; i < count; i++) {
      const fromLeft = i % 2 === 0;
      const angle = fromLeft ? -1.25 + Math.random() * 0.65 : -1.89 - Math.random() * 0.65;
      this.particles.emit(
        i % 5 === 0 ? STAR : CONFETTI, fromLeft ? -10 : this.width + 10, this.height * (0.75 + Math.random() * 0.25), angle,
        this.height * (1.1 + Math.random() * 1.5), 1.8 + Math.random() * 1.6, 11 + Math.random() * 10,
        Math.floor(Math.random() * COLORS.length),
      );
    }
    this.wake();
  }

  /** Memajukan animasi dan menggambar bagian yang berubah saja. */
  render(dtMs: number): void {
    const { ctx, dpr, sprites } = this;
    if (!sprites) return;
    const dt = dtMs / 1000;
    this.runTimers(dt);
    this.dirty.clear();

    for (let i = 0; i < this.views.length; i++) {
      const v = this.views[i]!;
      if (!this.redrawAll && !this.moving(v)) continue;
      this.dirty.join(v.area);
      this.updateView(v, dt);
      this.measureView(v, i);
      this.dirty.join(v.area);
    }
    this.updateHat(dt);
    this.particles.update(dt, this.layout.height * 4.5);
    this.age(this.rings, RING_SECONDS, dt);
    this.age(this.popups, POPUP_SECONDS, dt);
    this.measureEffects();

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (this.redrawAll) {
      this.redrawAll = false;
      ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      if (!this.warm) this.warmUp(sprites);
      for (let i = 0; i < this.views.length; i++) this.drawView(sprites, this.views[i]!, i);
      this.drawEffects(sprites);
      return;
    }
    const { dirty } = this;
    if (dirty.empty) return;
    // Satu kotak saja: memotong dengan beberapa kotak sekaligus jauh lebih mahal di GPU.
    const x = Math.floor(dirty.left * dpr);
    const y = Math.floor(dirty.top * dpr);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, Math.ceil(dirty.right * dpr) - x, Math.ceil(dirty.bottom * dpr) - y);
    ctx.clip();
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    // Kartu yang terangkat digambar di atas kartu yang diam.
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < this.views.length; i++) {
        const v = this.views[i]!;
        if ((v.lift.value > 0.02 || this.moving(v)) === (pass === 1) && dirty.touches(v.area)) this.drawView(sprites, v, i);
      }
    }
    this.drawEffects(sprites);
    ctx.restore();
  }

  // --- Gerakan ---

  private wake(): void {
    if (this.sprites) this.onWake?.();
  }

  private after(seconds: number, run: () => void): void {
    this.timers.push({ in: seconds, run });
    this.wake();
  }

  private runTimers(dt: number): void {
    for (let i = 0; i < this.timers.length; ) {
      const timer = this.timers[i]!;
      timer.in -= dt;
      if (timer.in > 0) {
        i++;
        continue;
      }
      this.timers.splice(i, 1);
      timer.run();
    }
  }

  private deal(): void {
    const fromX = this.width / 2;
    const fromY = this.height - this.layout.width * 0.7;
    this.views.forEach((v, i) => {
      v.x.value = fromX - this.homeX(i);
      v.y.value = fromY - this.homeY(i);
      v.y.velocity = -this.height * 1.6;
      v.x.velocity = -v.x.value * 1.5;
      v.tilt.value = (Math.random() - 0.5) * 2.4;
      v.delay = DEAL_START + i * DEAL_STEP;
    });
    this.hat.target = 1;
    this.hatFor = DEAL_START + this.views.length * DEAL_STEP + HAT_LEAVE;
  }

  private get hatVisible(): boolean {
    return this.hatFor > 0 || this.hat.value > 0.01;
  }

  private updateHat(dt: number): void {
    if (!this.hatVisible) return;
    this.hatFor -= dt;
    if (this.hatFor <= 0) this.hat.target = -0.1;
    stepSpring(this.hat, 14, this.hat.target > 0 ? 0.6 : 1, dt);
  }

  private moving(v: View): boolean {
    return (
      v.delay > 0 || (v.matched && v.gold < 1) || !isAtRest(v.angle, 0.004) || !isAtRest(v.lift, 0.004) ||
      !isAtRest(v.x, 0.1) || !isAtRest(v.y, 0.1) || !isAtRest(v.tilt, 0.002)
    );
  }

  private updateView(v: View, dt: number): void {
    if (v.delay > 0) {
      v.delay -= dt;
      return;
    }
    if (v.matched && v.gold < 1) v.gold = Math.min(1, v.gold + dt * 5);
    if (this.still) {
      const step = dt * Math.PI * 5;
      v.angle.value += Math.max(-step, Math.min(step, v.angle.target - v.angle.value));
    } else {
      stepSpring(v.angle, 17, 0.62, dt);
    }
    stepSpring(v.lift, 17, 0.62, dt);
    stepSpring(v.x, v.y.value === 0 ? 34 : 11, v.y.value === 0 ? 0.22 : 0.86, dt);
    stepSpring(v.y, 11, 0.86, dt);
    stepSpring(v.tilt, 13, 0.5, dt);
    if (this.moving(v)) return;
    for (const s of [v.angle, v.lift, v.x, v.y, v.tilt]) {
      s.value = s.target;
      s.velocity = 0;
    }
  }

  private burst(x: number, y: number, combo: number): void {
    const { width } = this.layout;
    const amount = this.particles.scaled(Math.min(80, 26 + combo * 9));
    const reach = width * (4 + Math.min(combo, 8) * 0.35);
    for (let i = 0; i < amount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const isStar = i % 3 === 0;
      this.particles.emit(
        isStar ? STAR : SPARK, x + Math.cos(angle) * width * 0.4, y + Math.sin(angle) * width * 0.5, angle,
        reach * (0.3 + Math.random()), 0.5 + Math.random() * 0.6, width * (isStar ? 0.12 + Math.random() * 0.14 : 0.08 + Math.random() * 0.14),
        combo >= 3 ? Math.floor(Math.random() * COLORS.length) : i % 2,
      );
    }
  }

  private age(items: { age: number }[], seconds: number, dt: number): void {
    for (let i = items.length - 1; i >= 0; i--) {
      if ((items[i]!.age += dt) >= seconds) items.splice(i, 1);
    }
  }

  // --- Area yang berubah ---

  private measureView(v: View, i: number): void {
    const { width, height } = this.layout;
    const scale = 1 + Math.max(0, v.lift.value) * 0.13;
    const tilted = Math.abs(v.tilt.value) > 0.01;
    const reach = tilted ? Math.hypot(width, height) / 2 : 0;
    const halfW = (tilted ? reach : width / 2) * scale * SHADOW_SPAN + 2;
    // Sisi yang mendekat saat berbalik lebih tinggi dari kartunya.
    const halfH = (tilted ? reach : height / 2) * scale * SHADOW_SPAN + 2;
    const x = this.homeX(i) + v.x.value;
    const y = this.homeY(i) + v.y.value;
    const rise = Math.max(0, v.lift.value) * height * 0.12;
    v.area.clear();
    v.area.add(x - halfW, y - halfH - rise, x + halfW, y + halfH + rise);
  }

  private measureEffects(): void {
    const area = this.effects;
    this.lastEffects.copy(area);
    area.clear();
    this.particles.extend(area);
    const { width, height } = this.layout;
    for (const r of this.rings) area.add(r.x - height * 1.1, r.y - height * 1.1, r.x + height * 1.1, r.y + height * 1.1);
    for (const p of this.popups) area.add(p.x - p.size * 4, p.y - p.size * 3, p.x + p.size * 4, p.y + p.size * 1.5);
    if (this.hatVisible) area.add(this.width / 2 - width * 1.1, this.height - width * 1.9, this.width / 2 + width * 1.1, this.height);
    this.dirty.join(this.lastEffects);
    this.dirty.join(area);
  }

  // --- Gambar ---

  private homeX(i: number): number {
    const l = this.layout;
    return this.left + l.left + (i % l.cols) * (l.width + l.gap) + l.width / 2;
  }

  private homeY(i: number): number {
    const l = this.layout;
    return this.top + l.top + Math.floor(i / l.cols) * (l.height + l.gap) + l.height / 2;
  }

  private drawView(sprites: Sprites, v: View, index: number): void {
    if (v.delay > 0) return;
    const { ctx, dpr } = this;
    const { width, height } = this.layout;
    const lift = Math.max(0, v.lift.value);
    const scale = (1 + v.lift.value * 0.13) * dpr;
    const cos = Math.cos(v.tilt.value) * scale;
    const sin = Math.sin(v.tilt.value) * scale;
    const x = (this.homeX(index) + v.x.value) * dpr;
    const y = (this.homeY(index) + v.y.value) * dpr;
    const rise = lift * height * 0.12 * dpr;
    const turn = this.still ? 0 : Math.abs(Math.sin(v.angle.value));
    const flat = turn < 0.02;

    // Makin tinggi kartu terangkat, makin jauh bayangannya.
    const spread = flat ? 1 : Math.max(0.12, Math.abs(Math.cos(v.angle.value)));
    ctx.setTransform(cos, sin, -sin, cos, x, y + height * 0.025 * dpr + rise * 0.8);
    ctx.globalAlpha = 1 / (1 + lift * 0.9);
    const shadowW = width * SHADOW_SPAN * spread;
    const shadowH = height * SHADOW_SPAN;
    ctx.drawImage(sprites.shadow, -shadowW / 2, -shadowH / 2, shadowW, shadowH);
    ctx.globalAlpha = 1;

    ctx.setTransform(cos, sin, -sin, cos, flat ? x : Math.round(x), y - rise);
    const face = sprites.faces.get(v.face)!;
    if (this.still) {
      const shown = v.angle.value / Math.PI;
      if (shown < 1) this.drawFlat(sprites.back);
      ctx.globalAlpha = shown;
      if (shown > 0) this.drawFlat(face);
    } else {
      const image = Math.cos(v.angle.value) < 0 ? face : sprites.back;
      if (flat) {
        this.drawFlat(image);
      } else if (Math.abs(v.tilt.value) > 0.002) {
        // Irisan tidak sejajar dengan piksel saat kartu miring dan akan meninggalkan garis, jadi digambar utuh.
        ctx.scale(spread, 1);
        this.drawFlat(image);
        ctx.globalAlpha = turn * 0.3;
        this.drawFlat(sprites.shade);
      } else {
        this.drawTurning(image, v.angle.value, scale);
        ctx.globalAlpha = turn * 0.3;
        this.drawTurning(sprites.shade, v.angle.value, scale);
      }
    }
    if (v.gold > 0 && flat) {
      ctx.globalAlpha = v.gold;
      this.drawFlat(sprites.frame);
    }
    ctx.globalAlpha = 1;
  }

  private drawFlat(image: HTMLCanvasElement): void {
    const w = this.layout.width * SPRITE_SPAN;
    const h = this.layout.height * SPRITE_SPAN;
    this.ctx.drawImage(image, -w / 2, -h / 2, w, h);
  }

  private drawTurning(image: HTMLCanvasElement, angle: number, scale: number): void {
    const w = this.layout.width * SPRITE_SPAN;
    const h = this.layout.height * SPRITE_SPAN;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const strips = Math.min(MAX_STRIPS, Math.ceil((w * scale) / (STRIP_PX + this.quality.level * 2)));
    const source = image.width / strips;
    // Batas irisan dibulatkan ke piksel layar supaya tidak ada celah atau garis di antaranya.
    let from = Math.round(edge(-0.5, cos, sin) * w * scale) / scale;
    for (let i = 0; i < strips; i++) {
      const to = Math.round(edge((i + 1) / strips - 0.5, cos, sin) * w * scale) / scale;
      const tall = h / (1 + ((i + 0.5) / strips - 0.5) * sin * PERSPECTIVE);
      // Muka kartu ada di sisi belakang, jadi irisannya dibaca dari arah sebaliknya.
      const column = cos < 0 ? strips - 1 - i : i;
      if (from !== to) {
        this.ctx.drawImage(
          image, column * source, 0, source, image.height, Math.min(from, to), -tall / 2, Math.abs(to - from), tall,
        );
      }
      from = to;
    }
  }

  private drawEffects(sprites: Sprites): void {
    const { ctx, dpr } = this;
    const { width, height } = this.layout;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (this.hatVisible) {
      const y = this.height - width * 1.35 * this.hat.value;
      const x = this.width / 2 - width;
      ctx.drawImage(sprites.hatBack, x, y, width * 2, width * 1.5);
      for (let i = 0; i < this.views.length; i++) {
        const v = this.views[i]!;
        // Kartu yang baru keluar digambar lagi di antara bagian belakang dan depan topi.
        if (v.delay <= 0 && this.homeY(i) + v.y.value > y - height) this.drawView(sprites, v, i);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.drawImage(sprites.hatFront, x, y, width * 2, width * 1.5);
    }
    for (const ring of this.rings) {
      const t = ring.age / RING_SECONDS;
      ctx.globalAlpha = (1 - t) * 0.9;
      ctx.strokeStyle = COLORS[0];
      ctx.lineWidth = width * 0.13 * (1 - t);
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, height * (0.45 + (1 - (1 - t) ** 3) * 0.5), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    this.particles.draw(ctx, sprites, dpr);
    this.drawPopups();
  }

  private drawPopups(): void {
    if (this.popups.length === 0) return;
    const { ctx, dpr } = this;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#2a0f52';
    ctx.fillStyle = COLORS[0];
    for (const p of this.popups) {
      const t = p.age / POPUP_SECONDS;
      const grow = this.still ? 1 : 1 - Math.exp(-p.age * 9) * Math.cos(p.age * 16);
      ctx.setTransform(dpr * grow, 0, 0, dpr * grow, p.x * dpr, (p.y - p.size * t * 1.2) * dpr);
      ctx.globalAlpha = Math.min(1, (1 - t) * 3);
      ctx.font = `${Math.round(p.size)}px Limelight, serif`;
      ctx.lineWidth = p.size * 0.24;
      ctx.strokeText(p.text, 0, 0);
      ctx.fillText(p.text, 0, 0);
    }
    ctx.globalAlpha = 1;
  }

  /** Menggambar tiap sprite sekali supaya sudah ada di memori GPU sebelum dibutuhkan. */
  private warmUp(sprites: Sprites): void {
    const { all } = sprites;
    all.forEach((image, i) => this.ctx.drawImage(image, i, 0, 1, 1));
    this.ctx.clearRect(0, 0, all.length, 1);
    this.warm = true;
  }

  // --- Ukuran ---

  private resize(): void {
    const level = QUALITY_LEVELS[this.quality.level]!;
    this.particles.limit = level.particles;
    const rect = this.stage.getBoundingClientRect();
    this.width = this.canvas.clientWidth;
    this.height = this.canvas.clientHeight;
    if (rect.width < 40 || rect.height < 40 || this.views.length === 0) return;
    const dpr = Math.min(devicePixelRatio || 1, level.dpr, Math.sqrt(MAX_PIXELS / (this.width * this.height)));
    const pixelWidth = Math.round(this.width * dpr);
    const pixelHeight = Math.round(this.height * dpr);
    if (this.canvas.width !== pixelWidth || this.canvas.height !== pixelHeight) {
      this.canvas.width = pixelWidth;
      this.canvas.height = pixelHeight;
    }
    this.dpr = dpr;
    this.left = rect.left;
    this.top = rect.top;
    this.layout = computeLayout(this.views.length, rect.width, rect.height);
    this.redrawAll = true;
    this.onLayout?.(this.layout);
    // Sprite lama cukup diskalakan dulu. Digambar ulang setelah ukuran layar berhenti berubah,
    // dan hanya jika hasilnya akan lebih tajam.
    if (this.sprites && this.layout.width * dpr > this.spriteScale * 1.02) {
      clearTimeout(this.rebuildTimer);
      this.rebuildTimer = window.setTimeout(() => {
        if (this.sprites) this.build();
        this.wake();
      }, REBUILD_DELAY_MS);
    }
    this.wake();
  }

  private build(): void {
    this.spriteScale = this.layout.width * this.dpr;
    this.sprites = new Sprites(
      this.spriteScale, THEMES[this.theme], this.sheets.get(this.theme) ?? null, this.views.map((v) => v.face),
    );
    this.warm = false;
    this.redrawAll = true;
  }
}

/** Posisi mendatar suatu titik pada kartu yang berputar, dilihat dengan perspektif. */
const edge = (u: number, cos: number, sin: number): number => (u * cos) / (1 + u * sin * PERSPECTIVE);

export const sheetUrl = (theme: ThemeId): string => `${import.meta.env.BASE_URL}icons/${theme}.svg`;

/** null jika gambar gagal dimuat; kartu lalu memakai nama gambarnya. */
const loadSheet = (theme: ThemeId): Promise<HTMLImageElement | null> =>
  new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = sheetUrl(theme);
  });
