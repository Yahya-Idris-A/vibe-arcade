import type { Game, Level, Mode, Settings } from '../engine/game';
import type { Prefs, Records } from '../storage';
import type { ThemeId } from '../themes';

export interface ScreenActions {
  start(settings: Settings): void;
  again(): void;
  toggle(pref: 'sound' | 'haptics'): void;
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
  private readonly players = [$('player-1'), $('player-2')] as const;
  private readonly points = [$('points-1'), $('points-2')] as const;
  private readonly time = $('time');
  private readonly announcer = $('announcer');
  private game: Game | null = null;
  private settings: Settings | null = null;

  constructor(actions: ScreenActions, hapticsAvailable: boolean) {
    $('new-game').addEventListener('click', () => this.openSetup());
    $('sound').addEventListener('click', () => actions.toggle('sound'));
    $('haptics').addEventListener('click', () => actions.toggle('haptics'));
    $('haptics').hidden = !hapticsAvailable;
    $('setup-cancel').addEventListener('click', () => this.setup.close());
    this.form.addEventListener('submit', () => {
      const data = new FormData(this.form);
      actions.start({
        mode: data.get('mode') as Mode, level: data.get('level') as Level, theme: data.get('theme') as ThemeId,
      });
    });
    $('again').addEventListener('click', () => {
      this.result.close();
      actions.again();
    });
    $('change').addEventListener('click', () => {
      this.result.close();
      this.openSetup();
    });
    // Esc di layar hasil tetap memulai permainan baru, supaya tidak tertinggal di papan yang sudah selesai.
    this.result.addEventListener('cancel', () => actions.again());
  }

  get dialogOpen(): boolean {
    return this.setup.open || this.result.open;
  }

  openSetup(): void {
    if (this.dialogOpen || !this.settings) return;
    for (const [name, value] of Object.entries(this.settings)) {
      const input = this.form.querySelector<HTMLInputElement>(`input[name="${name}"][value="${value}"]`);
      if (input) input.checked = true;
    }
    $('setup-warning').hidden = !this.game?.started || this.game.won;
    this.setup.showModal();
  }

  prefs(prefs: Prefs): void {
    $('sound').setAttribute('aria-pressed', String(prefs.sound));
    $('haptics').setAttribute('aria-pressed', String(prefs.haptics));
  }

  update(game: Game, records: Records): void {
    this.game = game;
    const { mode, level, theme, moves, points, turn } = game.data;
    this.settings = { mode, level, theme };
    const duo = mode === 'duo';
    document.body.dataset.turn = duo && !game.won ? String(turn + 1) : '';
    $('solo-stats').hidden = duo;
    $('duo-stats').hidden = !duo;
    setText($('moves'), String(moves));
    setText($('best'), records[level] ? String(records[level].moves) : '–');
    this.tick(game);
    this.points.forEach((el, i) => setText(el, String(points[i])));
    this.players.forEach((el, i) => el.toggleAttribute('data-active', duo && !game.won && turn === i));
  }

  tick(game: Game): void {
    setText(this.time, formatTime(game.data.ms));
  }

  showResult(game: Game, records: Records, isRecord: boolean): void {
    const { mode, level, moves, ms, points, bestCombo } = game.data;
    if (this.dialogOpen) this.setup.close();
    const best = records[level];
    const lines: string[] = [];
    if (mode === 'duo') {
      $('result-title').textContent = game.winner === null ? 'Seri!' : `Pemain ${game.winner + 1} menang!`;
      lines.push(`${points[0]} lawan ${points[1]} pasangan.`);
    } else {
      $('result-title').textContent = isRecord ? 'Rekor baru!' : 'Semua pasangan ketemu!';
      lines.push(`${moves} langkah dalam ${formatTime(ms)}.`);
      if (!isRecord && best) lines.push(`Rekor ${LEVEL_NAMES[level]}: ${best.moves} langkah dalam ${formatTime(best.ms)}.`);
    }
    if (bestCombo >= 2) lines.push(`Combo terpanjang ×${bestCombo}.`);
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
