import type { Dir, Grid } from '../engine/board';
import { maxValue } from '../engine/board';
import type { Game } from '../engine/game';
import type { Prefs } from '../storage';

export type DialogName = 'win' | 'lose' | 'confirm';
export type Action = 'continue' | 'restart' | 'undo' | 'close';

export interface ScreenActions {
  dialog(action: Action): void;
  undo(): void;
  newGame(): void;
  toggle(pref: keyof Prefs): void;
}

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;
const number = new Intl.NumberFormat('id-ID');
const DIR_NAMES = ['atas', 'kanan', 'bawah', 'kiri'];

export class Screens {
  private readonly dialogs = {
    win: $<HTMLDialogElement>('win'),
    lose: $<HTMLDialogElement>('lose'),
    confirm: $<HTMLDialogElement>('confirm'),
  };
  private readonly score = $('score');
  private readonly best = $('best');
  private readonly undoButton = $<HTMLButtonElement>('undo');
  private readonly canvas = $('canvas');
  private readonly announcer = $('announcer');
  private shownScore = 0;
  private announceTimer = 0;

  constructor(actions: ScreenActions, hapticsAvailable: boolean) {
    this.undoButton.addEventListener('click', () => actions.undo());
    $('new-game').addEventListener('click', () => actions.newGame());
    $('sound').addEventListener('click', () => actions.toggle('sound'));
    $('haptics').addEventListener('click', () => actions.toggle('haptics'));
    $('haptics').hidden = !hapticsAvailable;
    for (const [name, dialog] of Object.entries(this.dialogs)) {
      dialog.addEventListener('click', (e) => {
        const button = (e.target as HTMLElement).closest<HTMLElement>('[data-action]');
        if (!button) return;
        dialog.close();
        actions.dialog(button.dataset.action as Action);
      });
      // Esc: di layar menang berarti lanjut; di layar lain cukup menutup.
      dialog.addEventListener('cancel', () => actions.dialog(name === 'win' ? 'continue' : 'close'));
    }
  }

  get dialogOpen(): boolean {
    return Object.values(this.dialogs).some((d) => d.open);
  }

  open(name: DialogName, game: Game): void {
    if (this.dialogOpen) return;
    const dialog = this.dialogs[name];
    dialog.querySelectorAll('[data-score]').forEach((el) => (el.textContent = number.format(game.score)));
    dialog.querySelectorAll('[data-tile]').forEach((el) => (el.textContent = String(maxValue(game.grid))));
    dialog.showModal();
  }

  prefs(prefs: Prefs): void {
    $('sound').setAttribute('aria-pressed', String(prefs.sound));
    $('haptics').setAttribute('aria-pressed', String(prefs.haptics));
  }

  update(game: Game, best: number): void {
    if (game.score !== this.shownScore) {
      if (game.score > this.shownScore) {
        this.score.animate([{ transform: 'scale(1.3)' }, { transform: 'none' }], { duration: 240, easing: 'ease-out' });
      }
      this.shownScore = game.score;
      this.score.textContent = number.format(game.score);
    }
    this.best.textContent = number.format(best);
    this.undoButton.disabled = game.history.length === 0;
  }

  /** Ditunda sebentar supaya geseran cepat hanya diumumkan sekali. */
  announce(game: Game, dir: Dir | null): void {
    clearTimeout(this.announceTimer);
    this.announceTimer = window.setTimeout(() => {
      this.canvas.setAttribute('aria-label', describe(game.grid));
      this.announcer.textContent = `${dir === null ? '' : `Geser ${DIR_NAMES[dir]}. `}Skor ${game.score}. ${describe(game.grid)}`;
    }, 500);
  }
}

function describe(grid: Grid): string {
  const rows = [0, 4, 8, 12].map((start, i) =>
    `baris ${i + 1}: ${grid.slice(start, start + 4).map((t) => t?.value ?? 'kosong').join(', ')}`);
  return `Papan 2048, ${rows.join('; ')}.`;
}
