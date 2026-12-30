import { SHEET_COLS, type Theme } from '../themes';

/** Sisi sprite kartu dibanding kartunya: tepi transparan tipis supaya pinggirannya halus saat miring. */
export const SPRITE_SPAN = 1.04;
/** Bayangan butuh ruang lebih untuk bagian yang memudar. */
export const SHADOW_SPAN = 1.3;
export const COLORS = ['#ffd257', '#fff3c4', '#ff5d7d', '#b58cff', '#5fe0d0', '#ff9f43'] as const;

const GOLD = '#f2bd4a';
const GOLD_DEEP = '#a86a1c';
const BIT = 48;
/** Kartu digambar dalam satuan 100 × TALL. */
const TALL = 100 / 0.78;
const RADIUS = 11;

type Ctx = CanvasRenderingContext2D;

function canvas(width: number, height: number): [HTMLCanvasElement, Ctx] {
  const el = document.createElement('canvas');
  el.width = Math.max(1, Math.ceil(width));
  el.height = Math.max(1, Math.ceil(height));
  return [el, el.getContext('2d')!];
}

function box(ctx: Ctx, inset: number, radius: number): void {
  ctx.beginPath();
  ctx.roundRect(inset, inset, 100 - inset * 2, TALL - inset * 2, radius);
}

function star(ctx: Ctx, x: number, y: number, points: number, outer: number, inner: number): void {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 ? inner : outer;
    const a = (i * Math.PI) / points - Math.PI / 2;
    ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  ctx.closePath();
}

/** Semua gambar yang mahal dibuat sekali di sini; saat bermain hanya disalin. */
export class Sprites {
  readonly back: HTMLCanvasElement;
  readonly faces = new Map<number, HTMLCanvasElement>();
  /** Bingkai emas untuk pasangan yang sudah ditemukan. */
  readonly frame: HTMLCanvasElement;
  readonly shade: HTMLCanvasElement;
  readonly shadow: HTMLCanvasElement;
  readonly hatBack: HTMLCanvasElement;
  readonly hatFront: HTMLCanvasElement;
  /** Satu baris per jenis partikel, satu kolom per warna. */
  private readonly bits: HTMLCanvasElement;

  constructor(widthPx: number, theme: Theme, sheet: HTMLImageElement | null, used: Iterable<number>) {
    const card = (draw: (ctx: Ctx) => void) => cardCanvas(widthPx, SPRITE_SPAN, draw);
    this.back = card(drawBack);
    this.frame = card(drawFrame);
    this.shade = card((ctx) => {
      ctx.fillStyle = '#120722';
      box(ctx, 0, RADIUS);
      ctx.fill();
    });
    this.shadow = cardCanvas(widthPx, SHADOW_SPAN, (ctx) => {
      ctx.shadowColor = 'rgb(8 2 20 / 0.75)';
      ctx.shadowBlur = widthPx * 0.09;
      ctx.fillStyle = 'rgb(8 2 20 / 0.6)';
      box(ctx, 2, RADIUS);
      ctx.fill();
    });

    // SVG diraster sekali saja, lalu tiap gambar dipotong dari hasilnya.
    const iconPx = Math.ceil(widthPx * 0.7);
    const [icons, iconsCtx] = canvas(iconPx * SHEET_COLS, iconPx * SHEET_COLS);
    if (sheet) iconsCtx.drawImage(sheet, 0, 0, icons.width, icons.height);
    for (const id of new Set(used)) {
      this.faces.set(id, card((ctx) => {
        drawFace(ctx);
        if (sheet) {
          const x = (id % SHEET_COLS) * iconPx;
          const y = Math.floor(id / SHEET_COLS) * iconPx;
          ctx.drawImage(icons, x, y, iconPx, iconPx, 15, TALL / 2 - 35, 70, 70);
        } else {
          drawName(ctx, theme.pictures[id]!.name);
        }
      }));
    }
    this.hatBack = drawHat(widthPx, true);
    this.hatFront = drawHat(widthPx, false);
    this.bits = drawBits();
  }

  bit(ctx: Ctx, kind: number, color: number, size: number): void {
    ctx.drawImage(this.bits, color * BIT, kind * BIT, BIT, BIT, -size / 2, -size / 2, size, size);
  }

  get all(): HTMLCanvasElement[] {
    return [
      this.back, this.frame, this.shade, this.shadow, this.hatBack, this.hatFront, this.bits, ...this.faces.values(),
    ];
  }
}

function cardCanvas(widthPx: number, span: number, draw: (ctx: Ctx) => void): HTMLCanvasElement {
  const heightPx = widthPx / 0.78;
  const [el, ctx] = canvas(widthPx * span, heightPx * span);
  ctx.scale(el.width / span / 100, el.height / span / TALL);
  ctx.translate((100 * (span - 1)) / 2, (TALL * (span - 1)) / 2);
  draw(ctx);
  return el;
}

function gold(ctx: Ctx): CanvasGradient {
  const fill = ctx.createLinearGradient(0, 0, 100, TALL);
  fill.addColorStop(0, '#ffe7a0');
  fill.addColorStop(0.35, GOLD);
  fill.addColorStop(0.55, '#ffdf8a');
  fill.addColorStop(1, GOLD_DEEP);
  return fill;
}

function drawBack(ctx: Ctx): void {
  ctx.fillStyle = gold(ctx);
  box(ctx, 0, RADIUS);
  ctx.fill();
  const velvet = ctx.createRadialGradient(50, TALL / 2, 5, 50, TALL / 2, 80);
  velvet.addColorStop(0, '#6a2fa8');
  velvet.addColorStop(1, '#2c1159');
  ctx.fillStyle = velvet;
  box(ctx, 4, RADIUS - 3);
  ctx.fill();

  ctx.save();
  box(ctx, 9, RADIUS - 6);
  ctx.clip();
  ctx.strokeStyle = 'rgb(242 189 74 / 0.32)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = -TALL; i < 100 + TALL; i += 13.67) {
    ctx.moveTo(i, 0);
    ctx.lineTo(i + TALL, TALL);
    ctx.moveTo(i, 0);
    ctx.lineTo(i - TALL, TALL);
  }
  ctx.stroke();
  ctx.restore();

  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 1.6;
  box(ctx, 9, RADIUS - 6);
  ctx.stroke();

  const y = TALL / 2;
  ctx.fillStyle = gold(ctx);
  star(ctx, 50, y, 16, 34, 26);
  ctx.fill();
  ctx.fillStyle = '#341468';
  ctx.beginPath();
  ctx.arc(50, y, 24, 0, 7);
  ctx.fill();
  ctx.fillStyle = gold(ctx);
  star(ctx, 50, y + 1, 5, 19, 8);
  ctx.fill();
}

function drawFace(ctx: Ctx): void {
  ctx.fillStyle = '#d9c39a';
  box(ctx, 0, RADIUS);
  ctx.fill();
  const paper = ctx.createRadialGradient(50, TALL / 2, 10, 50, TALL / 2, 82);
  paper.addColorStop(0, '#fffdf6');
  paper.addColorStop(1, '#f9e8c6');
  ctx.fillStyle = paper;
  box(ctx, 1.5, RADIUS - 1);
  ctx.fill();
  ctx.fillStyle = '#c99a45';
  for (const [x, y] of [[11, 12], [89, 12], [11, TALL - 12], [89, TALL - 12]] as const) {
    star(ctx, x, y, 4, 5, 1.8);
    ctx.fill();
  }
}

/** Cadangan jika gambar gagal dimuat: game tetap bisa dimainkan. */
function drawName(ctx: Ctx, name: string): void {
  ctx.fillStyle = '#3b1a66';
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const words = name.split(' ');
  words.forEach((word, i) => ctx.fillText(word, 50, TALL / 2 + (i - (words.length - 1) / 2) * 20, 88));
}

function drawFrame(ctx: Ctx): void {
  ctx.strokeStyle = gold(ctx);
  ctx.lineWidth = 6;
  box(ctx, 3, RADIUS - 2);
  ctx.stroke();
  ctx.strokeStyle = GOLD_DEEP;
  ctx.lineWidth = 0.8;
  box(ctx, 6.4, RADIUS - 4);
  ctx.stroke();
}

/** Topi terbalik, lebar 200 dan tinggi 150 satuan. Bagian belakang digambar di balik kartu yang keluar. */
function drawHat(widthPx: number, back: boolean): HTMLCanvasElement {
  const [el, ctx] = canvas(widthPx * 2, widthPx * 1.5);
  ctx.scale(el.width / 200, el.height / 150);
  if (back) {
    ctx.fillStyle = '#4b2a78';
    ctx.beginPath();
    ctx.ellipse(100, 26, 96, 22, 0, 0, 7);
    ctx.fill();
    ctx.fillStyle = '#0d0418';
    ctx.beginPath();
    ctx.ellipse(100, 26, 66, 14, 0, 0, 7);
    ctx.fill();
    return el;
  }
  const body = ctx.createLinearGradient(34, 0, 166, 0);
  body.addColorStop(0, '#321a55');
  body.addColorStop(0.35, '#5c3a8c');
  body.addColorStop(1, '#2b1549');
  // Setengah tepi depan topi menutupi kartu, bagian belakangnya tidak.
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(34, 26);
  ctx.ellipse(100, 26, 66, 14, 0, Math.PI, 0, true);
  ctx.lineTo(178, 150);
  ctx.lineTo(22, 150);
  ctx.fill();
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.moveTo(32, 48);
  ctx.quadraticCurveTo(100, 74, 168, 48);
  ctx.lineTo(171, 70);
  ctx.quadraticCurveTo(100, 96, 29, 70);
  ctx.fill();
  ctx.fillStyle = '#5c3a8c';
  ctx.beginPath();
  ctx.ellipse(100, 26, 96, 22, 0, 0, Math.PI);
  ctx.ellipse(100, 26, 66, 14, 0, Math.PI, 0, true);
  ctx.fill();
  return el;
}

function drawBits(): HTMLCanvasElement {
  const [el, ctx] = canvas(BIT * COLORS.length, BIT * 3);
  COLORS.forEach((color, i) => {
    const x = (i + 0.5) * BIT;
    const glow = ctx.createRadialGradient(x, BIT / 2, 0, x, BIT / 2, BIT / 2);
    glow.addColorStop(0, '#fff');
    glow.addColorStop(0.3, color);
    glow.addColorStop(1, `${color}00`);
    ctx.fillStyle = glow;
    ctx.fillRect(i * BIT, 0, BIT, BIT);
    ctx.fillStyle = color;
    star(ctx, x, BIT * 1.52, 5, BIT * 0.46, BIT * 0.2);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(i * BIT + 6, BIT * 2 + 13, BIT - 12, BIT - 26, 4);
    ctx.fill();
  });
  return el;
}
