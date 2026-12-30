import type { Sprites } from './sprites';

const CAPACITY = 600;

/** Pool partikel berukuran tetap. Tidak mengalokasikan memori saat bermain. Satuan: piksel CSS dan detik. */
export class Particles {
  limit = CAPACITY;
  count = 0;
  private readonly x = new Float32Array(CAPACITY);
  private readonly y = new Float32Array(CAPACITY);
  private readonly vx = new Float32Array(CAPACITY);
  private readonly vy = new Float32Array(CAPACITY);
  private readonly life = new Float32Array(CAPACITY);
  private readonly maxLife = new Float32Array(CAPACITY);
  private readonly size = new Float32Array(CAPACITY);
  private readonly spin = new Float32Array(CAPACITY);
  private readonly color = new Uint8Array(CAPACITY);
  private readonly confetti = new Uint8Array(CAPACITY);
  private readonly fields = [
    this.x, this.y, this.vx, this.vy, this.life, this.maxLife, this.size, this.spin, this.color, this.confetti,
  ];

  /** Jumlah partikel setelah disesuaikan dengan tingkat kualitas. */
  scaled(amount: number): number {
    return Math.ceil(amount * (this.limit / CAPACITY));
  }

  emit(x: number, y: number, angle: number, speed: number, life: number, size: number, color: number, confetti = false): void {
    if (this.count >= this.limit) return;
    const i = this.count++;
    this.x[i] = x;
    this.y[i] = y;
    this.vx[i] = Math.cos(angle) * speed;
    this.vy[i] = Math.sin(angle) * speed;
    this.life[i] = this.maxLife[i] = life;
    this.size[i] = size;
    this.spin[i] = Math.random() * 6.28;
    this.color[i] = color;
    this.confetti[i] = confetti ? 1 : 0;
  }

  update(dt: number, gravity: number): void {
    const dropDrag = Math.exp(-1.6 * dt);
    const confettiDrag = Math.exp(-2.4 * dt);
    for (let i = 0; i < this.count; ) {
      this.life[i]! -= dt;
      if (this.life[i]! <= 0) {
        const last = --this.count;
        for (let f = 0; f < this.fields.length; f++) this.fields[f]![i] = this.fields[f]![last]!;
        continue;
      }
      const isConfetti = this.confetti[i] === 1;
      const drag = isConfetti ? confettiDrag : dropDrag;
      this.vx[i]! *= drag;
      this.vy[i] = this.vy[i]! * drag + gravity * (isConfetti ? 0.45 : 1) * dt;
      this.x[i]! += this.vx[i]! * dt;
      this.y[i]! += this.vy[i]! * dt;
      this.spin[i]! += dt * (isConfetti ? 7 : 0);
      i++;
    }
  }

  draw(ctx: CanvasRenderingContext2D, sprites: Sprites, dpr: number): void {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (let i = 0; i < this.count; i++) {
      if (this.confetti[i]) continue;
      // Tetesan mengecil sampai habis, jadi tidak perlu transparansi.
      const t = this.life[i]! / this.maxLife[i]!;
      sprites.bit(ctx, false, this.color[i]!, this.x[i]!, this.y[i]!, this.size[i]! * Math.min(1, t * 1.8));
    }
    for (let i = 0; i < this.count; i++) {
      if (!this.confetti[i]) continue;
      const a = this.spin[i]!;
      const flip = Math.cos(a * 1.7);
      const cos = Math.cos(a * 0.4) * dpr;
      const sin = Math.sin(a * 0.4) * dpr;
      ctx.globalAlpha = Math.min(1, this.life[i]! * 2);
      ctx.setTransform(cos, sin, -sin * flip, cos * flip, this.x[i]! * dpr, this.y[i]! * dpr);
      sprites.bit(ctx, true, this.color[i]!, 0, 0, this.size[i]!);
    }
    ctx.globalAlpha = 1;
  }
}
