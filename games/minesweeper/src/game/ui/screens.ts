import type { Game } from '../engine/game';
import type { Level } from '../engine/mines';
import type { Prefs, Records } from '../storage';

export interface ScreenActions {
  start(level: Level): void;
  again(): void;
  toggle(pref: 'sound' | 'haptics'): void;
  whole(): void;
}

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;
const LEVEL_NAMES: Record<Level, string> = { mudah: 'Mudah', sedang: 'Sedang', sulit: 'Sulit' };

export function formatTime(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

function setText(el: HTMLElement, text: string): void {
  if (el.textContent !== text) el.textContent = text;
}

export class Screens {
  private readonly setup = $<HTMLDialogElement>('setup');
  private readonly result = $<HTMLDialogElement>('result');
  private readonly form = $<HTMLFormElement>('setup-form');
  private readonly flagMode = $<HTMLInputElement>('mode-flag');
  private readonly whole = $('whole');
  private readonly time = $('time');
  private readonly announcer = $('announcer');
  private game: Game | null = null;

  constructor(actions: ScreenActions, hapticsAvailable: boolean) {
    $('new-game').addEventListener('click', () => this.openSetup());
    $('sound').addEventListener('click', () => actions.toggle('sound'));
    $('haptics').addEventListener('click', () => actions.toggle('haptics'));
    $('haptics').hidden = !hapticsAvailable;
    this.whole.addEventListener('click', () => actions.whole());
    $('setup-cancel').addEventListener('click', () => this.setup.close());
    this.form.addEventListener('submit', () => actions.start(new FormData(this.form).get('level') as Level));
    $('again').addEventListener('click', () => {
      this.result.close();
      actions.again();
    });
    $('look').addEventListener('click', () => this.result.close());
  }

  get dialogOpen(): boolean {
    return this.setup.open || this.result.open;
  }

  /** true jika ketukan memasang bendera. */
  get flagging(): boolean {
    return this.flagMode.checked;
  }

  resetMode(): void {
    $<HTMLInputElement>('mode-open').checked = true;
  }

  openSetup(): void {
    if (this.dialogOpen || !this.game) return;
    const current = this.form.querySelector<HTMLInputElement>(`input[value="${this.game.level}"]`)!;
    current.checked = true;
    $('setup-warning').hidden = this.game.status !== 'playing';
    this.setup.showModal();
    current.focus();
  }

  prefs(prefs: Prefs): void {
    $('sound').setAttribute('aria-pressed', String(prefs.sound));
    $('haptics').setAttribute('aria-pressed', String(prefs.haptics));
  }

  update(game: Game, records: Records): void {
    this.game = game;
    const best = records[game.level];
    setText($('mines'), String(game.flagsLeft));
    setText($('best'), best === null ? '–' : formatTime(best));
    this.tick(game);
  }

  tick(game: Game): void {
    setText(this.time, formatTime(game.ms));
  }

  view(scrolls: boolean, whole: boolean): void {
    this.whole.hidden = !scrolls;
    setText(this.whole, whole ? 'Perbesar' : 'Lihat semua');
  }

  showResult(game: Game, records: Records, isRecord: boolean): void {
    if (this.dialogOpen) return;
    const { level, ms, status, board, openedCount } = game;
    const best = records[level];
    const lines: string[] = [];
    if (status === 'won') {
      $('result-title').textContent = isRecord ? 'Rekor baru!' : 'Kebunnya aman!';
      lines.push(`Tingkat ${LEVEL_NAMES[level]} selesai dalam ${formatTime(ms)}.`);
      if (!isRecord && best !== null) lines.push(`Rekormu ${formatTime(best)}.`);
    } else {
      $('result-title').textContent = 'Kena sarang lebah!';
      const safe = board.cols * board.rows - board.mines;
      lines.push(`${openedCount - 1} dari ${safe} petak aman sudah terbuka.`);
    }
    $('result-text').replaceChildren(...lines.map((line) => {
      const p = document.createElement('p');
      p.textContent = line;
      return p;
    }));
    this.result.showModal();
  }

  announce(text: string): void {
    this.announcer.textContent = text;
  }
}
