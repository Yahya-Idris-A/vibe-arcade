import { findBestHint, findBestTargetForCard } from './hintEngine';
import { applyDeal, applyMove, applyUndo, canDealFromStock } from './rules';
import type { GameConfig, GameState, HintMove, MoveEvent, UndoEntry } from './types';
import { createDeal } from './winnableGenerator';

export type GameChangeListener = (state: GameState, event: MoveEvent | null) => void;

export class GameController {
  private state: GameState;
  private undoStack: UndoEntry[] = [];
  private listeners = new Set<GameChangeListener>();
  private elapsedSeconds = 0;
  private timerId: number | null = null;
  private hasStartedPlaying = false;
  private onTick?: (seconds: number) => void;

  constructor(initialState: GameState, elapsedSeconds = 0, onTick?: (seconds: number) => void) {
    this.state = initialState;
    this.elapsedSeconds = elapsedSeconds;
    this.onTick = onTick;
  }

  getState(): GameState {
    return this.state;
  }

  getElapsedSeconds(): number {
    return this.elapsedSeconds;
  }

  canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  canDeal(): boolean {
    return canDealFromStock(this.state);
  }

  subscribe(listener: GameChangeListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(event: MoveEvent | null): void {
    for (const listener of this.listeners) {
      listener(this.state, event);
    }
  }

  private ensureTimerRunning(): void {
    if (this.hasStartedPlaying || this.state.won) return;
    this.hasStartedPlaying = true;
    if (this.timerId !== null) return;
    this.timerId = window.setInterval(() => {
      if (!this.state.won) {
        this.elapsedSeconds += 1;
        this.onTick?.(this.elapsedSeconds);
      }
    }, 1000);
  }

  stopTimer(): void {
    // Lets the next action restart the clock (e.g. undoing the winning move)
    this.hasStartedPlaying = false;
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  newGame(config: GameConfig, seed = Math.floor(Math.random() * 1_000_000_000)): void {
    this.stopTimer();
    this.elapsedSeconds = 0;
    this.undoStack = [];
    this.state = createDeal(config, seed);
    this.onTick?.(0);
    this.emit({ type: 'initialDeal' });
  }

  restartDeal(): void {
    this.newGame(this.state.config, this.state.seed);
  }

  moveCard(fromCol: number, cardIndex: number, toCol: number): boolean {
    const result = applyMove(this.state, fromCol, cardIndex, toCol);
    if (!result) return false;

    this.ensureTimerRunning();
    this.undoStack.push(result.undoEntry);
    this.state = result.state;
    if (this.state.won) this.stopTimer();
    this.emit(result.event);
    return true;
  }

  clickCard(fromCol: number, cardIndex: number): boolean {
    const targetCol = findBestTargetForCard(this.state, fromCol, cardIndex);
    if (targetCol === null) return false;
    return this.moveCard(fromCol, cardIndex, targetCol);
  }

  dealFromStock(): boolean {
    const result = applyDeal(this.state);
    if (!result) return false;

    this.ensureTimerRunning();
    this.undoStack.push(result.undoEntry);
    this.state = result.state;
    if (this.state.won) this.stopTimer();
    this.emit(result.event);
    return true;
  }

  undo(): boolean {
    const entry = this.undoStack.pop();
    if (!entry) return false;

    const result = applyUndo(this.state, entry);
    this.state = result.state;
    this.ensureTimerRunning();
    this.emit(result.event);
    return true;
  }

  getHint(): HintMove | null {
    return findBestHint(this.state);
  }
}
