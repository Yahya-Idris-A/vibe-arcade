import { describe, expect, it } from 'vitest';
import {
  applyDeal,
  applyMove,
  applyUndo,
  canDealFromStock,
  canDropOnColumn,
  findCompletedRunStart,
  isMovableStack,
} from '../src/engine/rules';
import type { Card, GameState, Rank, Suit } from '../src/engine/types';

function card(id: number, suit: Suit, rank: Rank, faceUp = true): Card {
  return { id, suit, rank, faceUp };
}

function emptyState(): GameState {
  return {
    tableau: Array.from({ length: 10 }, () => []),
    stock: [],
    foundations: [],
    score: 500,
    moves: 0,
    config: { suitMode: 1, dealMode: 'winnable', difficulty: 'medium' },
    seed: 12345,
    won: false,
  };
}

describe('Spider Solitaire Rules', () => {
  it('validates movable same-suit descending face-up stacks', () => {
    const col = [
      card(1, 'spades', 9, false),
      card(2, 'spades', 8, true),
      card(3, 'spades', 7, true),
      card(4, 'hearts', 6, true),
    ];

    expect(isMovableStack(col, 0)).toBe(false); // faceDown
    expect(isMovableStack(col, 1)).toBe(false); // mixed suit at index 3
    expect(isMovableStack(col, 3)).toBe(true);  // single top card

    const pure = [card(10, 'hearts', 5), card(11, 'hearts', 4), card(12, 'hearts', 3)];
    expect(isMovableStack(pure, 0)).toBe(true);
    expect(isMovableStack(pure, 1)).toBe(true);
  });

  it('allows dropping onto empty column or rank + 1 of any suit', () => {
    const moving = [card(1, 'hearts', 6)];
    expect(canDropOnColumn(moving, [])).toBe(true);
    expect(canDropOnColumn(moving, [card(2, 'clubs', 7)])).toBe(true);
    expect(canDropOnColumn(moving, [card(3, 'spades', 8)])).toBe(false);
    expect(canDropOnColumn(moving, [card(4, 'spades', 7, false)])).toBe(false);
  });

  it('auto-flips exposed face-down card on move and supports exact undo', () => {
    const state = emptyState();
    state.tableau[0] = [card(1, 'spades', 9, false), card(2, 'spades', 6, true)];
    state.tableau[1] = [card(3, 'hearts', 7, true)];

    const res = applyMove(state, 0, 1, 1);
    expect(res).not.toBeNull();
    expect(res!.state.tableau[0]![0]!.faceUp).toBe(true);
    expect(res!.state.tableau[1]!.map((c) => c.id)).toEqual([3, 2]);
    expect(res!.state.score).toBe(499);
    expect(res!.state.moves).toBe(1);

    const undone = applyUndo(res!.state, res!.undoEntry);
    expect(undone.state.tableau[0]![0]!.faceUp).toBe(false);
    expect(undone.state.tableau[0]![1]!.id).toBe(2);
    expect(undone.state.tableau[1]!.map((c) => c.id)).toEqual([3]);
    expect(undone.state.moves).toBe(2);
  });

  it('extracts completed K->A same-suit run to foundation and adds +100 score', () => {
    const state = emptyState();
    const run12: Card[] = [];
    for (let r = 13; r >= 2; r--) {
      run12.push(card(100 - r, 'spades', r as Rank, true));
    }
    state.tableau[0] = [card(200, 'hearts', 5, false), ...run12];
    state.tableau[1] = [card(1, 'spades', 1, true)];

    expect(findCompletedRunStart(state.tableau[0]!)).toBe(-1);

    const res = applyMove(state, 1, 0, 0);
    expect(res).not.toBeNull();
    expect(res!.state.foundations).toHaveLength(1);
    expect(res!.state.foundations[0]).toHaveLength(13);
    expect(res!.state.tableau[0]).toHaveLength(1);
    expect(res!.state.tableau[0]![0]!.faceUp).toBe(true);
    expect(res!.state.score).toBe(599); // 500 - 1 + 100
  });

  it('forbids dealing from stock when any tableau column is empty', () => {
    const state = emptyState();
    for (let c = 0; c < 9; c++) {
      state.tableau[c] = [card(c + 1, 'spades', 5, true)];
    }
    // Column 9 is empty
    state.stock = [
      Array.from({ length: 10 }, (_, i) => card(50 + i, 'spades', 2, false)),
    ];

    expect(canDealFromStock(state)).toBe(false);
    expect(applyDeal(state)).toBeNull();

    state.tableau[9] = [card(10, 'spades', 5, true)];
    expect(canDealFromStock(state)).toBe(true);
    const dealt = applyDeal(state);
    expect(dealt).not.toBeNull();
    expect(dealt!.state.stock).toHaveLength(0);
    expect(dealt!.state.tableau.every((col) => col.length === 2)).toBe(true);
  });
});
