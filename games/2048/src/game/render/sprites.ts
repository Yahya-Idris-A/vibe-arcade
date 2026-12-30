import { CANDIES } from './palette';

export const FONT = "'Baloo 2'";
/** Sisi sprite dibanding sisi ubin; sisanya ruang untuk bayangan. */
export const SPRITE_SPAN = 1.3;
export const SHINE_FRAMES = 16;
const RADIUS = 0.25;
const DROP_PX = 48;

type Ctx = CanvasRenderingContext2D;

function canvas(width: number, height = width): [HTMLCanvasElement, Ctx] {
  const el = document.createElement('canvas');
  el.width = Math.ceil(width);
  el.height = Math.ceil(height);
  return [el, el.getContext('2d')!];
}

const box = (ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void => {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
};

/** Semua gambar yang mahal dibuat sekali di sini; saat bermain hanya disalin. */
export class Sprites {
  readonly tiles: HTMLCanvasElement[];
  readonly shine: HTMLCanvasElement[];
  /** Selubung abu-abu untuk ubin saat kalah. */
  readonly ash: HTMLCanvasElement;
  readonly tray: HTMLCanvasElement;
  readonly bubble: HTMLCanvasElement;
  /** Tetesan di baris 0, confetti di baris 1; satu kolom per warna. */
  readonly bits: HTMLCanvasElement;

  constructor(tilePx: number, boardPx: number, padPx: number, gapPx: number) {
    this.tiles = CANDIES.map((_, level) => drawTile(tilePx, level));
    this.shine = Array.from({ length: SHINE_FRAMES }, (_, i) => drawShine(tilePx / 2, (i + 0.5) / SHINE_FRAMES));
    this.ash = drawAsh(tilePx);
    this.tray = drawTray(tilePx, boardPx, padPx, gapPx);
    this.bubble = drawBubble();
    this.bits = drawBits();
  }

  bit(ctx: Ctx, confetti: boolean, color: number, x: number, y: number, size: number): void {
    ctx.drawImage(this.bits, color * DROP_PX, confetti ? DROP_PX : 0, DROP_PX, DROP_PX, x - size / 2, y - size / 2, size, size);
  }
}

/** Koordinat di dalam `draw`: ubin menempati 0..1. */
function tileCanvas(tilePx: number, draw: (ctx: Ctx) => void): HTMLCanvasElement {
  const [el, ctx] = canvas(tilePx * SPRITE_SPAN);
  const scale = el.width / SPRITE_SPAN;
  ctx.scale(scale, scale);
  ctx.translate((SPRITE_SPAN - 1) / 2, (SPRITE_SPAN - 1) / 2);
  draw(ctx);
  return el;
}

function drawTile(tilePx: number, level: number): HTMLCanvasElement {
  const { light, base, deep, ink } = CANDIES[level]!;
  return tileCanvas(tilePx, (ctx) => {
    ctx.save();
    ctx.shadowColor = 'rgb(28 6 44 / 0.5)';
    ctx.shadowBlur = tilePx * 0.07;
    ctx.shadowOffsetY = tilePx * 0.045;
    ctx.fillStyle = deep;
    box(ctx, 0, 0, 1, 1, RADIUS);
    ctx.fill();
    ctx.restore();

    ctx.save();
    box(ctx, 0, 0, 1, 1, RADIUS);
    ctx.clip();
    // Badan, sedikit lebih pendek agar tepi bawahnya terlihat tebal.
    const body = ctx.createLinearGradient(0, 0, 0, 1);
    body.addColorStop(0, light);
    body.addColorStop(0.42, base);
    body.addColorStop(1, base);
    ctx.fillStyle = body;
    box(ctx, 0, 0, 1, 0.93, RADIUS);
    ctx.fill();
    // Cahaya yang menembus jelly terkumpul di bagian bawah.
    const inner = ctx.createRadialGradient(0.5, 0.98, 0, 0.5, 0.98, 0.62);
    inner.addColorStop(0, light);
    inner.addColorStop(1, 'rgb(255 255 255 / 0)');
    ctx.globalAlpha = 0.6;
    ctx.fillStyle = inner;
    box(ctx, 0, 0, 1, 0.93, RADIUS);
    ctx.fill();
    ctx.globalAlpha = 1;
    // Pantulan lampu di atas.
    const gloss = ctx.createLinearGradient(0, 0.05, 0, 0.36);
    gloss.addColorStop(0, 'rgb(255 255 255 / 0.78)');
    gloss.addColorStop(1, 'rgb(255 255 255 / 0.06)');
    ctx.fillStyle = gloss;
    box(ctx, 0.09, 0.055, 0.82, 0.29, 0.16);
    ctx.fill();
    ctx.fillStyle = 'rgb(255 255 255 / 0.75)';
    ctx.beginPath();
    ctx.ellipse(0.83, 0.79, 0.045, 0.028, -0.7, 0, 7);
    ctx.fill();
    ctx.restore();

    // Teks memakai satuan 1/100 ubin: browser membulatkan ukuran font di bawah 1px.
    ctx.scale(0.01, 0.01);
    const text = String(2 ** (level + 1));
    const size = [0, 62, 56, 45, 36, 30, 25][text.length]!;
    ctx.font = `800 ${size}px ${FONT}, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const m = ctx.measureText(text);
    const y = 50 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
    ctx.fillStyle = ink === '#fff' ? deep : light;
    ctx.fillText(text, 50, y + 2.2);
    ctx.fillStyle = ink;
    ctx.fillText(text, 50, y);
  });
}

function drawShine(tilePx: number, t: number): HTMLCanvasElement {
  return tileCanvas(tilePx, (ctx) => {
    box(ctx, 0, 0, 1, 0.93, RADIUS);
    ctx.clip();
    const x = -0.5 + t * 2;
    const band = ctx.createLinearGradient(x - 0.22, 0, x + 0.22, 0.16);
    band.addColorStop(0, 'rgb(255 255 255 / 0)');
    band.addColorStop(0.5, 'rgb(255 255 255 / 0.6)');
    band.addColorStop(1, 'rgb(255 255 255 / 0)');
    ctx.fillStyle = band;
    ctx.fillRect(0, 0, 1, 1);
  });
}

function drawAsh(tilePx: number): HTMLCanvasElement {
  return tileCanvas(tilePx, (ctx) => {
    ctx.fillStyle = '#6b5a78';
    box(ctx, 0, 0, 1, 1, RADIUS);
    ctx.fill();
  });
}

function drawTray(tilePx: number, boardPx: number, padPx: number, gapPx: number): HTMLCanvasElement {
  const [el, ctx] = canvas(boardPx);
  const fill = ctx.createLinearGradient(0, 0, 0, boardPx);
  fill.addColorStop(0, '#5a2a78');
  fill.addColorStop(1, '#43195f');
  ctx.fillStyle = '#2f0f47';
  box(ctx, 0, 0, boardPx, boardPx, tilePx * 0.34);
  ctx.fill();
  ctx.fillStyle = fill;
  box(ctx, 0, 0, boardPx, boardPx - padPx * 0.5, tilePx * 0.34);
  ctx.fill();
  for (let i = 0; i < 16; i++) {
    const x = padPx + (i % 4) * (tilePx + gapPx);
    const y = padPx + Math.floor(i / 4) * (tilePx + gapPx);
    ctx.fillStyle = '#371250';
    box(ctx, x, y, tilePx, tilePx, tilePx * RADIUS);
    ctx.fill();
    ctx.fillStyle = '#6a3a89';
    box(ctx, x, y + tilePx * 0.035, tilePx, tilePx * 0.965, tilePx * RADIUS);
    ctx.fill();
  }
  return el;
}

function drawBubble(): HTMLCanvasElement {
  const [el, ctx] = canvas(160);
  ctx.scale(160, 160);
  const fill = ctx.createRadialGradient(0.5, 0.5, 0.2, 0.5, 0.5, 0.48);
  fill.addColorStop(0, 'rgb(255 255 255 / 0.12)');
  fill.addColorStop(1, 'rgb(255 255 255 / 0.55)');
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(0.5, 0.5, 0.48, 0, 7);
  ctx.fill();
  ctx.fillStyle = 'rgb(255 255 255 / 0.85)';
  ctx.beginPath();
  ctx.ellipse(0.32, 0.29, 0.1, 0.06, -0.7, 0, 7);
  ctx.fill();
  return el;
}

function drawBits(): HTMLCanvasElement {
  const [el, ctx] = canvas(DROP_PX * CANDIES.length, DROP_PX * 2);
  CANDIES.forEach(({ light, base, deep }, i) => {
    ctx.save();
    ctx.translate(i * DROP_PX, 0);
    ctx.scale(DROP_PX, DROP_PX);
    ctx.fillStyle = deep;
    ctx.beginPath();
    ctx.arc(0.5, 0.5, 0.46, 0, 7);
    ctx.fill();
    ctx.fillStyle = base;
    ctx.beginPath();
    ctx.arc(0.5, 0.46, 0.42, 0, 7);
    ctx.fill();
    ctx.fillStyle = light;
    ctx.beginPath();
    ctx.ellipse(0.38, 0.3, 0.16, 0.1, -0.6, 0, 7);
    ctx.fill();
    ctx.fillStyle = base;
    box(ctx, 0.08, 1.25, 0.84, 0.5, 0.1);
    ctx.fill();
    ctx.restore();
  });
  return el;
}
