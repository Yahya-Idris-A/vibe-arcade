import { describe, expect, it } from 'vitest';
import { findBestHint } from '../src/engine/hintEngine';
import { applyDeal, applyMove } from '../src/engine/rules';
import { createDeal } from '../src/engine/winnableGenerator';
import type { Card, GameState, Rank, Suit } from '../src/engine/types';

function card(id: number, suit: Suit, rank: Rank, faceUp = true): Card {
  return { id, suit, rank, faceUp };
}

describe('Hint Engine', () => {
  it('prefers completing a K->A same-suit run over unrelated moves', () => {
    const runPrefix: Card[] = [];
    for (let r = 13; r >= 2; r--) {
      runPrefix.push(card(100 - r, 'spades', r as Rank, true));
    }

    const state: GameState = {
      tableau: [
        runPrefix,
        [card(1, 'spades', 1, true)],
        [card(2, 'hearts', 2, true)],
        [card(3, 'clubs', 9, true)],
        [card(4, 'diamonds', 8, true)],
        [card(5, 'spades', 7, true)],
        [card(6, 'hearts', 6, true)],
        [card(7, 'clubs', 5, true)],
        [card(8, 'diamonds', 4, true)],
        [card(9, 'spades', 3, true)],
      ],
      stock: [],
      foundations: [],
      score: 500,
      moves: 0,
      config: { suitMode: 4, dealMode: 'winnable', difficulty: 'medium' },
      seed: 1,
      won: false,
    };

    const hint = findBestHint(state);
    expect(hint).not.toBeNull();
    expect(hint!.type).toBe('move');
    if (hint && hint.type === 'move') {
      expect(hint.fromCol).toBe(1);
      expect(hint.toCol).toBe(0);
    }
  });

  it('suggests dealing from stock when no productive move exists', () => {
    const state: GameState = {
      tableau: [
        [card(1, 'spades', 13)],
        [card(2, 'spades', 13)],
        [card(3, 'spades', 13)],
        [card(4, 'spades', 13)],
        [card(5, 'spades', 13)],
        [card(6, 'spades', 13)],
        [card(7, 'spades', 13)],
        [card(8, 'spades', 13)],
        [card(9, 'spades', 5)],
        [card(10, 'spades', 8)],
      ],
      stock: [Array.from({ length: 10 }, (_, i) => card(20 + i, 'spades', 2, false))],
      foundations: [],
      score: 500,
      moves: 0,
      config: { suitMode: 1, dealMode: 'random', difficulty: 'easy' },
      seed: 1,
      won: false,
    };

    const hint = findBestHint(state);
    expect(hint).toEqual({ type: 'deal' });
  });

  it('never goes round in circles when every hint is followed', () => {
    for (const suitMode of [1, 2, 4] as const) {
      for (let seed = 1; seed <= 4; seed++) {
        let state = createDeal({ suitMode, dealMode: 'random', difficulty: 'medium' }, seed);
        const seen = new Set<string>();
        for (let hint = findBestHint(state); hint && !state.won; hint = findBestHint(state)) {
          const key = JSON.stringify([state.tableau, state.stock.length]);
          expect(seen.has(key)).toBe(false);
          seen.add(key);
          state =
            hint.type === 'deal'
              ? applyDeal(state)!.state
              : applyMove(state, hint.fromCol, hint.cardIndex, hint.toCol)!.state;
        }
      }
    }
  });

  it('does not depend on what the face-down cards are', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const state = createDeal({ suitMode: 4, dealMode: 'random', difficulty: 'medium' }, seed);
      const disguised: GameState = {
        ...state,
        tableau: state.tableau.map((col) =>
          col.map((c) => (c.faceUp ? c : { ...c, suit: 'hearts', rank: 1 }))
        ),
        stock: state.stock.map((b) => b.map((c) => ({ ...c, suit: 'hearts', rank: 1 }))),
      };
      expect(findBestHint(disguised)).toEqual(findBestHint(state));
    }
  });
});
