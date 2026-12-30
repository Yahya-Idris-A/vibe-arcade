import { DOUBLE_MS, SLOW_MS, type Game } from '../engine/game';
import type { DifficultyId } from '../engine/types';

export type Screen = 'menu' | 'pause' | 'gameover' | null;

export interface ScreenActions {
  start(id: DifficultyId): void;
  pause(): void;
  resume(): void;
  restart(): void;
  menu(): void;
}

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;

export class Screens {
  private readonly overlays = { menu: $('menu'), pause: $('pause'), gameover: $('gameover') };
  private readonly hud = $('hud');
  private readonly score = $('score');
  private readonly length = $('length');
  private readonly level = $('level');
  private readonly slow = $('effect-slow');
  private readonly double = $('effect-double');
  private shownScore = -1;
  private shownLength = -1;

  constructor(actions: ScreenActions) {
    const cards = [...document.querySelectorAll<HTMLButtonElement>('[data-difficulty]')];
    cards.forEach((card, i) => {
      card.addEventListener('click', () => actions.start(card.dataset.difficulty as DifficultyId));
      card.addEventListener('keydown', (e) => {
        const move = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0;
        if (move === 0) return;
        e.preventDefault();
        cards[(i + move + cards.length) % cards.length]!.focus();
      });
    });
    $('pause-button').addEventListener('click', () => actions.pause());
    $('resume').addEventListener('click', () => actions.resume());
    $('restart').addEventListener('click', () => actions.restart());
    document.querySelectorAll('[data-menu]').forEach((b) => b.addEventListener('click', () => actions.menu()));
  }

  show(screen: Screen): void {
    // Fokus dilepas supaya Spasi tidak menekan tombol yang sudah tersembunyi.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    for (const [name, el] of Object.entries(this.overlays)) el.hidden = name !== screen;
    this.hud.classList.toggle('idle', screen === 'menu');
    document.body.classList.toggle('playing', screen === null);
    if (screen) this.overlays[screen].querySelector<HTMLElement>('[data-autofocus]')?.focus({ preventScroll: true });
  }

  begin(game: Game): void {
    this.level.textContent = game.difficulty.name;
    this.update(game);
  }

  update(game: Game): void {
    if (game.score !== this.shownScore) {
      if (game.score > this.shownScore && game.score > 0) {
        this.score.animate([{ transform: 'scale(1.35)' }, { transform: 'none' }], { duration: 220, easing: 'ease-out' });
      }
      this.shownScore = game.score;
      this.score.textContent = String(game.score);
    }
    if (game.snake.length !== this.shownLength) {
      this.shownLength = game.snake.length;
      this.length.textContent = String(game.snake.length);
    }
    this.effect(this.slow, game.slowMs / SLOW_MS);
    this.effect(this.double, game.doubleMs / DOUBLE_MS);
  }

  gameOver(game: Game): void {
    $('gameover-title').textContent = game.status === 'won' ? 'Papan penuh, kamu menang!' : 'Ularnya menabrak';
    $('final-score').textContent = String(game.score);
    $('final-detail').textContent = `Tingkat ${game.difficulty.name}, panjang ular ${game.snake.length}`;
    this.show('gameover');
  }

  private effect(el: HTMLElement, fraction: number): void {
    const active = fraction > 0;
    if (el.classList.contains('active') !== active) el.classList.toggle('active', active);
    if (active) el.style.setProperty('--left', fraction.toFixed(3));
  }
}
