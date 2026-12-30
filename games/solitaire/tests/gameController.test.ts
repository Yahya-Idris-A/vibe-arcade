import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GameController } from '../src/engine/gameController';
import { applyDeal, applyMove } from '../src/engine/rules';
import { createDeal, generateWinnableDeal } from '../src/engine/winnableGenerator';

describe('GameController', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('window', globalThis);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('stops the clock on a win and restarts it when the winning move is undone', () => {
    const { initialState, solutionSteps } = generateWinnableDeal(
      { suitMode: 1, dealMode: 'winnable', difficulty: 'easy' },
      1
    );
    const game = new GameController(initialState);
    for (const step of solutionSteps) {
      if (step.type === 'deal') game.dealFromStock();
      else {
        const col = game.getState().tableau[step.from]!;
        game.moveCard(step.from, col.length - step.count, step.to);
      }
    }
    expect(game.getState().won).toBe(true);
    vi.advanceTimersByTime(5000);
    expect(game.getElapsedSeconds()).toBe(0);

    game.undo();
    expect(game.getState().won).toBe(false);
    vi.advanceTimersByTime(3000);
    expect(game.getElapsedSeconds()).toBe(3);
    game.stopTimer();
  });

  it('never changes a published state, so undo can rely on it', () => {
    let state = createDeal({ suitMode: 2, dealMode: 'random', difficulty: 'easy' }, 5);
    const before = JSON.stringify(state);
    const original = state;
    state = applyDeal(state)!.state;
    for (let from = 0; from < 10; from++) {
      for (let to = 0; to < 10; to++) {
        const result = applyMove(state, from, state.tableau[from]!.length - 1, to);
        if (result) state = result.state;
      }
    }
    expect(JSON.stringify(original)).toBe(before);
  });
});
