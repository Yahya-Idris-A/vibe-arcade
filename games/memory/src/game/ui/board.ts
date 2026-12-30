import type { Game } from '../engine/game';
import type { Layout } from '../render/layout';
import { THEMES } from '../themes';

export interface BoardActions {
  flip(index: number): void;
  hover(index: number): void;
}

const MOVES: Record<string, (cols: number) => number> = {
  ArrowLeft: () => -1,
  ArrowRight: () => 1,
  ArrowUp: (cols) => -cols,
  ArrowDown: (cols) => cols,
};

/** Tombol transparan di atas canvas: sentuhan, mouse, keyboard, dan pembaca layar memakai jalur yang sama. */
export class Board {
  private buttons: HTMLButtonElement[] = [];
  private cols = 1;

  constructor(private readonly root: HTMLElement, actions: BoardActions) {
    const indexOf = (e: Event) => this.buttons.indexOf((e.target as Element).closest('button')!);
    root.addEventListener('click', (e) => {
      const index = indexOf(e);
      if (index >= 0) actions.flip(index);
    });
    root.addEventListener('pointerover', (e) => {
      if (e.pointerType === 'mouse') actions.hover(indexOf(e));
    });
    root.addEventListener('pointerleave', () => actions.hover(-1));
    root.addEventListener('focusin', (e) => this.focusable(indexOf(e)));
    root.addEventListener('keydown', (e) => {
      const move = MOVES[e.key]?.(this.cols);
      if (move === undefined) return;
      e.preventDefault();
      const from = indexOf(e);
      const to = from + move;
      const sameRow = Math.floor(from / this.cols) === Math.floor(to / this.cols);
      if (Math.abs(move) === 1 && this.cols > 1 && !sameRow) return;
      this.buttons[to]?.focus();
    });
  }

  layout({ cols, width, height, gap, left, top }: Layout): void {
    this.cols = cols;
    this.root.style.cssText =
      `left:${left}px;top:${top}px;gap:${gap}px;grid-template-columns:repeat(${cols},${width}px);grid-auto-rows:${height}px`;
  }

  /** Nama gambar hanya ditulis untuk kartu yang terbuka, supaya jawabannya tidak bocor. */
  update(game: Game): void {
    const { cards, matched, open, theme } = game.data;
    if (this.buttons.length !== cards.length) {
      this.buttons = cards.map((_, i) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.tabIndex = i === 0 ? 0 : -1;
        return button;
      });
      this.root.replaceChildren(...this.buttons);
    }
    this.buttons.forEach((button, i) => {
      const name = THEMES[theme].pictures[cards[i]!]!.name;
      const state = matched[i] ? `${name}, sudah cocok` : open.includes(i) ? name : 'tertutup';
      const label = `Kartu ${i + 1}, ${state}`;
      if (button.ariaLabel !== label) button.setAttribute('aria-label', label);
      button.setAttribute('aria-disabled', String(matched[i]));
    });
  }

  private focusable(index: number): void {
    this.buttons.forEach((button, i) => (button.tabIndex = i === index ? 0 : -1));
  }
}
