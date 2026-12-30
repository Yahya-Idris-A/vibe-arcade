import type { Rank, Suit } from '../engine/types';

const SUITS: Suit[] = ['spades', 'hearts', 'clubs', 'diamonds'];

const RANK_LABELS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'] as const;

const INK: Record<Suit, string> = {
  spades: '#1b2027',
  clubs: '#1b2027',
  hearts: '#c4262e',
  diamonds: '#c4262e',
};

const FONT_SANS = "'Inter', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
const FONT_SERIF = "Georgia, 'Times New Roman', serif";

/** Suit outlines in a 100x100 box. Drawn as paths because glyphs like ♥ vary (or turn into emoji) per system. */
const SUIT_OUTLINES: Record<Suit, string> = {
  spades:
    'M50 5C54 22 94 40 94 63C94 76 84 83 74 83C65 83 58 78 54 71C55 82 59 89 66 95L34 95C41 89 45 82 46 71C42 78 35 83 26 83C16 83 6 76 6 63C6 40 46 22 50 5Z',
  hearts:
    'M50 93C20 67 5 49 5 31C5 16 16 8 28 8C38 8 46 14 50 23C54 14 62 8 72 8C84 8 95 16 95 31C95 49 80 67 50 93Z',
  clubs:
    'M50 5A21 21 0 0 1 67 38A21 21 0 1 1 54 73C55 83 59 90 66 95L34 95C41 90 45 83 46 73A21 21 0 1 1 33 38A21 21 0 0 1 50 5Z',
  diamonds: 'M50 3C58 22 72 38 88 50C72 62 58 78 50 97C42 78 28 62 12 50C28 38 42 22 50 3Z',
};

const CROWN_OUTLINE = 'M8 80L2 28L28 50L50 12L72 50L98 28L92 80ZM8 87L92 87L92 97L8 97Z';
const TIARA_OUTLINE = 'M6 88C4 66 4 52 2 40C16 56 26 54 33 34C38 54 44 48 50 14C56 48 62 54 67 34C74 54 84 56 98 40C96 52 96 66 94 88Z';

const LEFT = 0.29;
const MID = 0.5;
const RIGHT = 0.71;

/** Traditional pip arrangement: [x across the card, y within the pip area from 0 to 1] */
const PIPS: Record<number, readonly (readonly [number, number])[]> = (() => {
  const pair = (y: number) => [[LEFT, y], [RIGHT, y]] as const;
  const six = [...pair(0), ...pair(0.5), ...pair(1)];
  const eight = [...pair(0), ...pair(1 / 3), ...pair(2 / 3), ...pair(1)];
  return {
    2: [[MID, 0], [MID, 1]],
    3: [[MID, 0], [MID, 0.5], [MID, 1]],
    4: [...pair(0), ...pair(1)],
    5: [...pair(0), [MID, 0.5], ...pair(1)],
    6: six,
    7: [...six, [MID, 0.25]],
    8: [...six, [MID, 0.25], [MID, 0.75]],
    9: [...eight, [MID, 0.5]],
    10: [...eight, [MID, 1 / 6], [MID, 5 / 6]],
  };
})();

const GUTTER = 2;
const ATLAS_COLUMNS = 13;

interface PaddedSprite {
  canvas: HTMLCanvasElement;
  /** Transparent margin around the card area, in device pixels */
  pad: number;
}

function createCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(w));
  canvas.height = Math.max(1, Math.ceil(h));
  return [canvas, canvas.getContext('2d')!];
}

/**
 * Pre-rendered card artwork. All text, gradients and blurs are paid for once per card size,
 * so drawing a card during animation is only an image copy.
 */
export class CardSprites {
  private atlas: HTMLCanvasElement | null = null;
  private shadow: PaddedSprite | null = null;
  private liftShadow: PaddedSprite | null = null;
  private glowAccent: PaddedSprite | null = null;
  private glowTarget: PaddedSprite | null = null;
  private outlines = new Map<string, Path2D>();
  /** Card size in device pixels that the current sprites were rendered for */
  private w = 0;
  private h = 0;

  matches(w: number, h: number): boolean {
    return this.atlas !== null && this.w === w && this.h === h;
  }

  isReady(): boolean {
    return this.atlas !== null;
  }

  build(w: number, h: number): void {
    this.w = w;
    this.h = h;

    const cellW = w + GUTTER;
    const cellH = h + GUTTER;
    const [atlas, ctx] = createCanvas(cellW * ATLAS_COLUMNS, cellH * (SUITS.length + 1));
    SUITS.forEach((suit, row) => {
      for (let rank = 1; rank <= 13; rank++) {
        ctx.save();
        ctx.translate((rank - 1) * cellW, row * cellH);
        this.paintFace(ctx, suit, rank as Rank);
        ctx.restore();
      }
    });
    this.atlas = atlas;
    this.shadow = this.paintShadow(0.075, 0.02, 0.34);
    this.liftShadow = this.paintShadow(0.26, 0.13, 0.5);
    this.buildThemed();
  }

  /** Repaints only what depends on the table theme */
  buildThemed(): void {
    if (!this.atlas) return;
    const styles = getComputedStyle(document.documentElement);
    const read = (name: string) => styles.getPropertyValue(name).trim();

    const ctx = this.atlas.getContext('2d')!;
    const y = SUITS.length * (this.h + GUTTER);
    ctx.clearRect(0, y, this.w, this.h);
    ctx.save();
    ctx.translate(0, y);
    this.paintBack(ctx, read('--card-back-a'), read('--card-back-b'), read('--card-back-line'));
    ctx.restore();

    this.glowAccent = this.paintGlow(read('--accent'));
    this.glowTarget = this.paintGlow('#5ee597');
  }

  /** The draw methods paint a card centred on the origin at `w` x `h` */
  drawFace(ctx: CanvasRenderingContext2D, suit: Suit, rank: Rank, w: number, h: number): void {
    this.drawCell(ctx, rank - 1, SUITS.indexOf(suit), w, h);
  }

  drawBack(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    this.drawCell(ctx, 0, SUITS.length, w, h);
  }

  drawShadow(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    this.drawPadded(ctx, this.shadow, w, h);
  }

  drawLiftShadow(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    this.drawPadded(ctx, this.liftShadow, w, h);
  }

  drawGlow(ctx: CanvasRenderingContext2D, kind: 'accent' | 'target', w: number, h: number): void {
    this.drawPadded(ctx, kind === 'accent' ? this.glowAccent : this.glowTarget, w, h);
  }

  private drawCell(
    ctx: CanvasRenderingContext2D,
    col: number,
    row: number,
    w: number,
    h: number
  ): void {
    if (!this.atlas) return;
    ctx.drawImage(
      this.atlas,
      col * (this.w + GUTTER),
      row * (this.h + GUTTER),
      this.w,
      this.h,
      -w / 2,
      -h / 2,
      w,
      h
    );
  }

  private drawPadded(
    ctx: CanvasRenderingContext2D,
    sprite: PaddedSprite | null,
    w: number,
    h: number
  ): void {
    if (!sprite) return;
    const scale = w / this.w;
    const pad = sprite.pad * scale;
    ctx.drawImage(sprite.canvas, -w / 2 - pad, -h / 2 - pad, w + pad * 2, h + pad * 2);
  }

  private get radius(): number {
    return this.w * 0.085;
  }

  private outline(d: string): Path2D {
    let path = this.outlines.get(d);
    if (!path) {
      path = new Path2D(d);
      this.outlines.set(d, path);
    }
    return path;
  }

  /** Fills a 100x100 outline centred on (cx, cy), scaled to `size` */
  private stamp(
    ctx: CanvasRenderingContext2D,
    d: string,
    cx: number,
    cy: number,
    size: number,
    flipped = false
  ): void {
    ctx.save();
    ctx.translate(cx, cy);
    if (flipped) ctx.rotate(Math.PI);
    ctx.scale(size / 100, size / 100);
    ctx.translate(-50, -50);
    ctx.fill(this.outline(d));
    ctx.restore();
  }

  private paintFace(ctx: CanvasRenderingContext2D, suit: Suit, rank: Rank): void {
    const { w, h } = this;
    const px = Math.max(1, w / 110);
    const symbol = SUIT_OUTLINES[suit];

    const paper = ctx.createLinearGradient(0, 0, w * 0.3, h);
    paper.addColorStop(0, '#fffefb');
    paper.addColorStop(1, '#f4f0e7');
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, this.radius);
    ctx.fillStyle = paper;
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(px / 2, px / 2, w - px, h - px, this.radius - px / 2);
    ctx.strokeStyle = 'rgb(40 30 15 / 0.28)';
    ctx.lineWidth = px;
    ctx.stroke();

    ctx.fillStyle = INK[suit];

    if (rank > 10) {
      this.paintCourt(ctx, suit, rank, px);
    } else if (rank === 1) {
      this.stamp(ctx, symbol, w / 2, h / 2, w * 0.5);
    } else {
      const top = h * 0.255;
      const span = h - top * 2;
      for (const [x, y] of PIPS[rank]!) {
        this.stamp(ctx, symbol, x * w, top + y * span, w * 0.19, y > 0.5);
      }
    }

    // Rank and suit sit side by side so both stay readable in a tightly fanned column
    for (const upsideDown of [false, true]) {
      ctx.save();
      if (upsideDown) {
        ctx.translate(w, h);
        ctx.rotate(Math.PI);
      }
      ctx.fillStyle = INK[suit];
      ctx.font = `800 ${w * 0.235}px ${FONT_SANS}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      const label = RANK_LABELS[rank - 1]!;
      const x = w * 0.065;
      ctx.fillText(label, x, h * 0.158);
      const labelW = ctx.measureText(label).width;
      this.stamp(ctx, symbol, x + labelW + w * 0.125, h * 0.099, w * 0.175);
      ctx.restore();
    }
  }

  private paintCourt(ctx: CanvasRenderingContext2D, suit: Suit, rank: Rank, px: number): void {
    const { w, h } = this;
    const ink = INK[suit];
    const fx = w * 0.17;
    const fy = h * 0.2;
    const fw = w - fx * 2;
    const fh = h - fy * 2;

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(fx, fy, fw, fh, w * 0.04);
    ctx.clip();
    const isRed = suit === 'hearts' || suit === 'diamonds';
    ctx.fillStyle = isRed ? '#f8e6dc' : '#e6e8ea';
    ctx.fillRect(fx, fy, fw, fh);
    // Fine diagonal lattice
    ctx.strokeStyle = ink;
    ctx.globalAlpha = 0.1;
    ctx.lineWidth = px;
    ctx.beginPath();
    for (let d = -fh; d < fw + fh; d += w * 0.085) {
      ctx.moveTo(fx + d, fy);
      ctx.lineTo(fx + d + fh, fy + fh);
      ctx.moveTo(fx + d, fy);
      ctx.lineTo(fx + d - fh, fy + fh);
    }
    ctx.stroke();
    ctx.restore();

    ctx.strokeStyle = '#b98a2f';
    ctx.lineWidth = px * 1.6;
    ctx.beginPath();
    ctx.roundRect(fx, fy, fw, fh, w * 0.04);
    ctx.stroke();
    ctx.lineWidth = px * 0.8;
    const inset = w * 0.03;
    ctx.beginPath();
    ctx.roundRect(fx + inset, fy + inset, fw - inset * 2, fh - inset * 2, w * 0.025);
    ctx.stroke();

    ctx.font = `700 ${w * 0.44}px ${FONT_SERIF}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const label = RANK_LABELS[rank - 1]!;
    const box = ctx.measureText(label);
    const baseline = h / 2 + (box.actualBoundingBoxAscent - box.actualBoundingBoxDescent) / 2;
    ctx.fillStyle = ink;
    ctx.fillText(label, w / 2, baseline);

    const ornamentY = fy + h * 0.105;
    const ornament =
      rank === 13 ? CROWN_OUTLINE : rank === 12 ? TIARA_OUTLINE : SUIT_OUTLINES[suit];
    ctx.fillStyle = rank === 11 ? ink : '#b98a2f';
    this.stamp(ctx, ornament, w / 2, ornamentY, w * 0.17);
    ctx.fillStyle = ink;
    this.stamp(ctx, SUIT_OUTLINES[suit], w / 2, h - ornamentY, w * 0.17, true);
  }

  private paintBack(ctx: CanvasRenderingContext2D, a: string, b: string, line: string): void {
    const { w, h } = this;
    const px = Math.max(1, w / 110);
    const inset = w * 0.055;

    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, this.radius);
    ctx.fillStyle = '#f7f3ea';
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(px / 2, px / 2, w - px, h - px, this.radius - px / 2);
    ctx.strokeStyle = 'rgb(40 30 15 / 0.3)';
    ctx.lineWidth = px;
    ctx.stroke();

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(inset, inset, w - inset * 2, h - inset * 2, this.radius * 0.6);
    ctx.clip();
    const fill = ctx.createLinearGradient(0, 0, w, h);
    fill.addColorStop(0, a);
    fill.addColorStop(1, b);
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, w, h);

    // Diamond lattice with a dot in each cell
    ctx.strokeStyle = line;
    ctx.fillStyle = line;
    ctx.globalAlpha = 0.34;
    ctx.lineWidth = px * 0.9;
    const stepX = (w - inset * 2) / 6;
    const stepY = (h - inset * 2) / 8;
    ctx.beginPath();
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 6; col++) {
        const x = inset + col * stepX;
        const y = inset + row * stepY;
        ctx.moveTo(x + stepX / 2, y);
        ctx.lineTo(x + stepX, y + stepY / 2);
        ctx.lineTo(x + stepX / 2, y + stepY);
        ctx.lineTo(x, y + stepY / 2);
        ctx.closePath();
      }
    }
    ctx.stroke();
    ctx.beginPath();
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 6; col++) {
        const x = inset + (col + 0.5) * stepX;
        const y = inset + (row + 0.5) * stepY;
        ctx.moveTo(x + px * 1.4, y);
        ctx.arc(x, y, px * 1.4, 0, Math.PI * 2);
      }
    }
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = 0.75;
    ctx.strokeStyle = line;
    ctx.lineWidth = px;
    const frame = inset + w * 0.04;
    ctx.beginPath();
    ctx.roundRect(frame, frame, w - frame * 2, h - frame * 2, this.radius * 0.35);
    ctx.stroke();
    ctx.restore();

    // Centre medallion
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, w * 0.19, 0, Math.PI * 2);
    ctx.fillStyle = b;
    ctx.fill();
    ctx.strokeStyle = line;
    ctx.lineWidth = px * 1.2;
    ctx.stroke();
    ctx.fillStyle = line;
    this.stamp(ctx, SUIT_OUTLINES.spades, w / 2, h / 2, w * 0.2);
  }

  private paintShadow(blur: number, offset: number, alpha: number): PaddedSprite {
    const { w, h } = this;
    const pad = Math.ceil(w * (blur + offset) * 1.2);
    const [canvas, ctx] = createCanvas(w + pad * 2, h + pad * 2);
    ctx.shadowColor = `rgb(0 0 0 / ${alpha})`;
    ctx.shadowBlur = w * blur;
    // Only the shadow should land on the canvas, so the shape itself is drawn far outside it
    const away = (w + pad * 2) * 2;
    ctx.shadowOffsetX = away;
    ctx.shadowOffsetY = w * offset;
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.roundRect(pad - away, pad, w, h, this.radius);
    ctx.fill();
    return { canvas, pad };
  }

  private paintGlow(color: string): PaddedSprite {
    const { w, h } = this;
    const line = Math.max(2, w * 0.034);
    const pad = Math.ceil(w * 0.17);
    const [canvas, ctx] = createCanvas(w + pad * 2, h + pad * 2);
    ctx.strokeStyle = color;
    ctx.lineWidth = line;
    ctx.shadowColor = color;
    ctx.shadowBlur = w * 0.11;
    ctx.beginPath();
    ctx.roundRect(pad - line / 2, pad - line / 2, w + line, h + line, this.radius + line / 2);
    ctx.stroke();
    return { canvas, pad };
  }
}
