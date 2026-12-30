import type { Rank, Suit } from '../engine/types';
import type { CardSprites } from './cardSprites';

interface BouncingCard {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rank: Rank;
  suit: Suit;
  /** Recent positions, newest last, sampled at a fixed rate */
  trail: { x: number; y: number }[];
}

// Speeds in CSS pixels per second, so the cascade looks the same at any refresh rate
const GRAVITY = 1250;
const BOUNCE = 0.82;
const MIN_BOUNCE_SPEED = 620;
const TRAIL_LENGTH = 7;
const TRAIL_INTERVAL = 1 / 40;
const CARD_W = 76;
const CARD_H = CARD_W * 1.4;

export class VictoryCanvas {
  private overlayEl: HTMLElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private sprites: CardSprites;
  private rafId: number | null = null;
  private cards: BouncingCard[] = [];
  private width = 0;
  private height = 0;
  private dpr = 1;
  private lastFrame = 0;
  private trailClock = 0;

  constructor(
    overlayEl: HTMLElement,
    canvas: HTMLCanvasElement,
    stopBtn: HTMLButtonElement,
    sprites: CardSprites
  ) {
    this.overlayEl = overlayEl;
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.sprites = sprites;
    stopBtn.addEventListener('click', () => this.stop());
    window.addEventListener('resize', () => {
      if (this.rafId !== null) this.fitToWindow();
    });
  }

  private fitToWindow(): void {
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
  }

  start(): void {
    this.stop();
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    this.overlayEl.hidden = false;
    this.fitToWindow();

    const suits: Suit[] = ['spades', 'hearts', 'clubs', 'diamonds'];
    this.cards = Array.from({ length: 16 }, (_, i) => ({
      x: (this.width * (i + 1)) / 17 - CARD_W / 2,
      y: 60 + (i % 4) * 20,
      vx: (Math.random() > 0.5 ? 1 : -1) * (150 + Math.random() * 180),
      vy: -120 - Math.random() * 240,
      rank: ((i % 13) + 1) as Rank,
      suit: suits[i % 4]!,
      trail: [],
    }));
    this.lastFrame = 0;
    this.trailClock = 0;
    this.rafId = requestAnimationFrame(this.tick);
  }

  private tick = (now: number): void => {
    const dt = this.lastFrame === 0 ? 0 : Math.min(1 / 20, (now - this.lastFrame) / 1000);
    this.lastFrame = now;

    this.trailClock += dt;
    const sampleTrail = this.trailClock >= TRAIL_INTERVAL;
    if (sampleTrail) this.trailClock %= TRAIL_INTERVAL;

    const { ctx, dpr } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    for (const c of this.cards) {
      if (sampleTrail) {
        c.trail.push({ x: c.x, y: c.y });
        if (c.trail.length > TRAIL_LENGTH) c.trail.shift();
      }
      this.move(c, dt);

      c.trail.forEach((p, i) => {
        ctx.globalAlpha = ((i + 1) / (TRAIL_LENGTH + 1)) * 0.35;
        this.drawCard(c, p.x, p.y, dpr);
      });
      ctx.globalAlpha = 1;
      this.drawCard(c, c.x, c.y, dpr);
    }

    this.rafId = requestAnimationFrame(this.tick);
  };

  private move(c: BouncingCard, dt: number): void {
    c.x += c.vx * dt;
    c.y += c.vy * dt + 0.5 * GRAVITY * dt * dt;
    c.vy += GRAVITY * dt;

    const floor = this.height - CARD_H;
    if (c.y > floor) {
      c.y = floor;
      c.vy = -Math.max(MIN_BOUNCE_SPEED, Math.abs(c.vy) * BOUNCE);
    }
    const maxX = this.width - CARD_W;
    if (c.x < 0) {
      c.x = 0;
      c.vx = Math.abs(c.vx);
    } else if (c.x > maxX) {
      c.x = maxX;
      c.vx = -Math.abs(c.vx);
    }
  }

  private drawCard(c: BouncingCard, x: number, y: number, dpr: number): void {
    this.ctx.setTransform(dpr, 0, 0, dpr, (x + CARD_W / 2) * dpr, (y + CARD_H / 2) * dpr);
    this.sprites.drawFace(this.ctx, c.suit, c.rank, CARD_W, CARD_H);
  }

  stop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.cards = [];
    this.overlayEl.hidden = true;
  }
}
