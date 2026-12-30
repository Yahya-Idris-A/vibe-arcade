import type { GameController } from '../engine/gameController';
import type { GameState, MoveEvent, ThemeId } from '../engine/types';
import {
  loadPreferences,
  recordGamePlayed,
  recordGameWon,
  resetStreakIfLost,
  savePreferences,
  scheduleSessionSave,
} from '../storage';
import { CardAnimator } from './animator';
import { DialogManager, formatTime } from './dialogs';
import { DragController } from './dragController';
import { LayoutEngine } from './layout';
import { SoundManager } from './sound';
import { VictoryCanvas } from './victoryCanvas';

const THEMES: ThemeId[] = ['emerald', 'navy', 'burgundy'];

export class BoardView {
  private controller: GameController;
  private layout: LayoutEngine;
  private animator: CardAnimator;
  private drag: DragController;
  private sound: SoundManager;
  private victoryCanvas: VictoryCanvas;
  private dialogs: DialogManager;

  private scoreEl: HTMLElement;
  private movesEl: HTMLElement;
  private timeEl: HTMLElement;
  private modeBadgeEl: HTMLElement;
  private stockBadgeEl: HTMLElement;
  private stockBtn: HTMLButtonElement;
  private undoBtn: HTMLButtonElement;
  private soundBtn: HTMLButtonElement;
  private colEls: HTMLElement[];
  private toastEl: HTMLElement;

  private prefs = loadPreferences();
  private toastTimer: number | null = null;
  private hintTimer: number | null = null;
  private hasRecordedWinForCurrentGame = false;

  constructor(controller: GameController) {
    this.controller = controller;
    this.sound = new SoundManager(this.prefs.muted);

    const boardEl = document.getElementById('board')!;
    const cardLayerEl = document.getElementById('card-layer') as HTMLCanvasElement;
    this.stockBtn = document.getElementById('stock-slot') as HTMLButtonElement;
    const foundationEls = Array.from(
      document.querySelectorAll<HTMLElement>('.foundation-slot')
    );
    this.colEls = Array.from(
      document.querySelectorAll<HTMLElement>('.tableau-col-slot')
    );

    this.scoreEl = document.getElementById('hud-score')!;
    this.movesEl = document.getElementById('hud-moves')!;
    this.timeEl = document.getElementById('hud-time')!;
    this.modeBadgeEl = document.getElementById('mode-badge')!;
    this.stockBadgeEl = document.getElementById('stock-count-badge')!;
    this.undoBtn = document.getElementById('btn-undo') as HTMLButtonElement;
    this.soundBtn = document.getElementById('btn-sound') as HTMLButtonElement;
    this.toastEl = document.getElementById('toast-banner')!;

    // Theme colours must be in place before the card artwork is painted
    this.applyTheme(this.prefs.theme);

    this.layout = new LayoutEngine(boardEl, this.stockBtn, foundationEls, this.colEls, () => {
      this.drag.cancel();
      this.animator.render(this.controller.getState(), null);
    });

    this.animator = new CardAnimator(cardLayerEl, this.layout, boardEl);

    this.drag = new DragController(this.animator, this.layout, this.colEls, {
      getState: () => this.controller.getState(),
      onMove: (fromCol, cardIndex, toCol) => this.controller.moveCard(fromCol, cardIndex, toCol),
      onClickCard: (fromCol, cardIndex) => this.controller.clickCard(fromCol, cardIndex),
      onPickup: () => this.sound.playCardFlick(),
      onInvalidClick: (cardId) => this.animator.shakeCard(cardId),
    });

    this.victoryCanvas = new VictoryCanvas(
      document.getElementById('victory-overlay')!,
      document.getElementById('victory-canvas') as HTMLCanvasElement,
      document.getElementById('btn-stop-cascade') as HTMLButtonElement,
      this.animator.sprites
    );

    this.dialogs = new DialogManager({
      onStartNewGame: (config, seed) => {
        const prev = this.controller.getState();
        if (!prev.won && prev.moves > 0) {
          resetStreakIfLost(prev.config.suitMode);
        }
        this.victoryCanvas.stop();
        this.hasRecordedWinForCurrentGame = false;
        recordGamePlayed(config.suitMode);
        this.controller.newGame(config, seed);
      },
      onPlayAgain: () => {
        // User chose "View Board"
      },
      onStopVictoryCascade: () => this.victoryCanvas.stop(),
    });

    this.syncSoundButton();
    this.wireHudButtons();
    this.wireBoardPointer(boardEl);

    this.controller.subscribe((state, event) => this.onStateChange(state, event));

    // Initial mount
    const initialState = this.controller.getState();
    this.animator.mountDeck(initialState);
    this.updateHud(initialState);
    this.animator.render(initialState, { type: 'initialDeal' });
  }

  updateTimerDisplay(seconds: number): void {
    this.timeEl.textContent = formatTime(seconds);
  }

  private wireBoardPointer(boardEl: HTMLElement): void {
    const cardAt = (e: PointerEvent) => {
      if (e.target instanceof Element && e.target.closest('button')) return null;
      const m = this.layout.getMetrics();
      return this.animator.hitTest(e.clientX - m.boardLeft, e.clientY - m.boardTop);
    };

    boardEl.addEventListener('pointerdown', (e) => {
      const meta = cardAt(e);
      if (!meta) return;
      this.clearHintHighlights();
      this.drag.handleCardPointerDown(e, meta);
    });

    let cursor = '';
    boardEl.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      let next = 'grabbing';
      if (!this.drag.isDragging()) {
        const meta = cardAt(e);
        next = meta && this.animator.isMovable(meta.card.id) ? 'grab' : '';
      }
      if (next === cursor) return;
      cursor = next;
      boardEl.style.cursor = next;
    });
  }

  private wireHudButtons(): void {
    document.getElementById('btn-new-game')!.addEventListener('click', () => {
      this.dialogs.openNewGame(this.controller.getState().config);
    });

    this.undoBtn.addEventListener('click', () => {
      this.clearHintHighlights();
      this.controller.undo();
    });

    document.getElementById('btn-hint')!.addEventListener('click', () => {
      this.showHint();
    });

    document.getElementById('btn-restart')!.addEventListener('click', () => {
      this.victoryCanvas.stop();
      this.hasRecordedWinForCurrentGame = false;
      this.controller.restartDeal();
      this.showToast('Deal restarted');
    });

    document.getElementById('btn-stats')!.addEventListener('click', () => {
      this.dialogs.openStats();
    });

    document.getElementById('btn-theme')!.addEventListener('click', () => {
      const idx = THEMES.indexOf(this.prefs.theme);
      const next = THEMES[(idx + 1) % THEMES.length]!;
      this.prefs.theme = next;
      this.applyTheme(next);
      this.animator.refreshTheme();
      savePreferences(this.prefs);
      this.showToast(`Theme: ${next[0]!.toUpperCase() + next.slice(1)}`);
    });

    this.soundBtn.addEventListener('click', () => {
      this.prefs.muted = !this.prefs.muted;
      this.sound.setMuted(this.prefs.muted);
      savePreferences(this.prefs);
      this.syncSoundButton();
    });

    document.getElementById('btn-help')!.addEventListener('click', () => {
      this.dialogs.openHelp();
    });

    this.stockBtn.addEventListener('click', () => {
      this.triggerDeal();
    });
  }

  triggerDeal(): void {
    this.clearHintHighlights();
    const state = this.controller.getState();
    if (state.stock.length === 0) return;

    const ok = this.controller.dealFromStock();
    if (!ok) {
      // Highlight empty columns to explain why dealing is blocked
      state.tableau.forEach((col, i) => {
        if (col.length === 0) {
          this.colEls[i]!.classList.add('is-empty-warning');
          window.setTimeout(() => this.colEls[i]!.classList.remove('is-empty-warning'), 900);
        }
      });
      this.showToast('Fill all empty columns before dealing from stock');
    }
  }

  showHint(): void {
    this.clearHintHighlights();
    const hint = this.controller.getHint();
    if (!hint) {
      this.showToast('No helpful moves available — try Undo or New Game');
      return;
    }

    if (hint.type === 'deal') {
      this.stockBtn.classList.add('is-drop-target');
      const topStockCard = this.controller.getState().stock.at(-1)?.at(-1);
      if (topStockCard) this.animator.showHint([topStockCard.id], null);
      this.showToast('Hint: Deal 10 cards from stock');
      this.hintTimer = window.setTimeout(() => this.clearHintHighlights(), 1800);
      return;
    }

    const state = this.controller.getState();
    const srcCol = state.tableau[hint.fromCol]!;
    const sourceIds = srcCol.slice(hint.cardIndex).map((c) => c.id);
    const targetCard = state.tableau[hint.toCol]!.at(-1);
    this.animator.showHint(sourceIds, targetCard?.id ?? null);
    if (!targetCard) this.colEls[hint.toCol]!.classList.add('is-drop-target');

    this.hintTimer = window.setTimeout(() => this.clearHintHighlights(), 1800);
  }

  clearHintHighlights(): void {
    if (this.hintTimer !== null) {
      window.clearTimeout(this.hintTimer);
      this.hintTimer = null;
    }
    this.animator.clearHint();
    this.colEls.forEach((el) => el.classList.remove('is-drop-target'));
    this.stockBtn.classList.remove('is-drop-target');
  }

  private onStateChange(state: GameState, event: MoveEvent | null): void {
    // A drag in progress refers to the previous board (e.g. undo pressed while holding a card)
    this.drag.cancel();
    this.clearHintHighlights();
    if (event?.type === 'initialDeal') {
      this.animator.mountDeck(state);
    }

    this.updateHud(state);
    this.animator.render(state, event);
    scheduleSessionSave(() => ({
      state: this.controller.getState(),
      elapsedSeconds: this.controller.getElapsedSeconds(),
    }));

    if (event?.type === 'move') {
      this.sound.playCardPlace();
      if (event.completedRun) this.sound.playRunComplete(0.26);
    } else if (event?.type === 'deal') {
      this.sound.playCardFlick();
      if (event.completedRuns.length > 0) {
        this.sound.playRunComplete(0.5);
      }
    } else if (event?.type === 'undo') {
      this.sound.playCardFlick();
    }

    if (state.won) this.celebrate(state);
  }

  private celebrate(state: GameState): void {
    const elapsed = this.controller.getElapsedSeconds();
    if (!this.hasRecordedWinForCurrentGame) {
      this.hasRecordedWinForCurrentGame = true;
      recordGameWon(state.config.suitMode, state.score, elapsed);
    }
    // Wait for the last run to reach its foundation; the player may still undo until then
    this.animator.whenIdle(() => {
      if (this.controller.getState() !== state) return;
      this.sound.playVictory();
      this.victoryCanvas.start();
      this.dialogs.openVictory(state.score, state.moves, elapsed);
    });
  }

  private updateHud(state: GameState): void {
    this.scoreEl.textContent = String(state.score);
    this.movesEl.textContent = String(state.moves);
    this.timeEl.textContent = formatTime(this.controller.getElapsedSeconds());
    this.undoBtn.disabled = !this.controller.canUndo();

    const suitLabel =
      state.config.suitMode === 1 ? '1 Suit' : `${state.config.suitMode} Suits`;
    const dealLabel =
      state.config.dealMode === 'winnable'
        ? `Winnable · ${state.config.difficulty[0]!.toUpperCase() + state.config.difficulty.slice(1)}`
        : 'Random';
    this.modeBadgeEl.textContent = `${suitLabel} · ${dealLabel}`;

    const stockCount = state.stock.length;
    this.stockBadgeEl.textContent = String(stockCount);
    this.stockBadgeEl.hidden = stockCount === 0;
    this.stockBtn.classList.toggle('is-empty', stockCount === 0);
    this.stockBtn.disabled = stockCount === 0;
  }

  private applyTheme(theme: ThemeId): void {
    document.documentElement.dataset.theme = theme;
  }

  private syncSoundButton(): void {
    const label = this.prefs.muted ? 'Sound Off' : 'Sound On';
    this.soundBtn.querySelector('.btn-label')!.textContent = label;
    this.soundBtn.setAttribute('aria-label', label);
    this.soundBtn.classList.toggle('is-muted', this.prefs.muted);
    this.soundBtn.setAttribute('aria-pressed', String(this.prefs.muted));
  }

  private showToast(message: string): void {
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
    }
    this.toastEl.textContent = message;
    this.toastEl.hidden = false;
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.hidden = true;
    }, 2600);
  }

  openNewGameModal(): void {
    this.dialogs.openNewGame(this.controller.getState().config);
  }
}
