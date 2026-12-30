import { describe, expect, it } from 'vitest';
import { applyDeal, applyMove } from '../src/engine/rules';
import type { Difficulty, GameState, SuitMode } from '../src/engine/types';
import { generateWinnableDeal } from '../src/engine/winnableGenerator';

function assertValidInitialLayout(state: GameState): void {
  expect(state.tableau).toHaveLength(10);
  expect(state.stock).toHaveLength(5);
  expect(state.foundations).toHaveLength(0);

  const expectedLengths = [6, 6, 6, 6, 5, 5, 5, 5, 5, 5];
  const seenIds = new Set<number>();

  for (let c = 0; c < 10; c++) {
    const col = state.tableau[c]!;
    expect(col).toHaveLength(expectedLengths[c]!);
    for (let i = 0; i < col.length - 1; i++) {
      expect(col[i]!.faceUp).toBe(false);
      seenIds.add(col[i]!.id);
    }
    expect(col[col.length - 1]!.faceUp).toBe(true);
    seenIds.add(col[col.length - 1]!.id);
  }

  for (const batch of state.stock) {
    expect(batch).toHaveLength(10);
    for (const card of batch) {
      expect(card.faceUp).toBe(false);
      seenIds.add(card.id);
    }
  }

  expect(seenIds.size).toBe(104);
}

describe('Winnable-Only Shuffle Generator', () => {
  const suitModes: SuitMode[] = [1, 2, 4];
  const difficulties: Difficulty[] = ['easy', 'medium', 'hard'];

  it('guarantees 100% winnable deals across all 1/2/4 suit modes and easy/medium/hard difficulties', () => {
    for (const suitMode of suitModes) {
      for (const difficulty of difficulties) {
        for (let sample = 0; sample < 4; sample++) {
          const seed = 1000 + suitMode * 100 + sample * 37;
          const { initialState, solutionSteps } = generateWinnableDeal(
            { suitMode, dealMode: 'winnable', difficulty },
            seed
          );

          assertValidInitialLayout(initialState);

          let current = initialState;
          for (const step of solutionSteps) {
            if (step.type === 'deal') {
              const res = applyDeal(current);
              expect(res).not.toBeNull();
              current = res!.state;
            } else {
              const col = current.tableau[step.from]!;
              const cardIndex = col.length - step.count;
              const res = applyMove(current, step.from, cardIndex, step.to);
              expect(res).not.toBeNull();
              current = res!.state;
            }
          }

          expect(current.won).toBe(true);
          expect(current.foundations).toHaveLength(8);
          expect(current.stock).toHaveLength(0);
          expect(current.tableau.every((col) => col.length === 0)).toBe(true);
        }
      }
    }
  });
});
