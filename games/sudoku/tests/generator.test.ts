import { describe, expect, it } from 'vitest';
import { DIFFICULTY_CLUES, generatePuzzle } from '../src/engine/generator';
import { countSolutions } from '../src/engine/solver';
import type { Difficulty } from '../src/types/sudoku';

function countClues(grid: number[][]): number {
  let clues = 0;
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (grid[r][c] !== 0) clues++;
    }
  }
  return clues;
}

describe('puzzle generator', () => {
  const difficulties: Difficulty[] = ['easy', 'medium', 'hard', 'expert'];

  it.each(difficulties)(
    'generates a unique-solution puzzle for %s difficulty',
    (difficulty) => {
      const { puzzle, solution } = generatePuzzle(difficulty);
      expect(countSolutions(puzzle, 2)).toBe(1);

      const clues = countClues(puzzle);
      expect(clues).toBeGreaterThanOrEqual(DIFFICULTY_CLUES[difficulty]);
      expect(clues).toBeLessThanOrEqual(DIFFICULTY_CLUES[difficulty] + 8);

      // Verify every given cell matches the solution
      for (let r = 0; r < 9; r++) {
        for (let c = 0; c < 9; c++) {
          if (puzzle[r][c] !== 0) {
            expect(puzzle[r][c]).toBe(solution[r][c]);
          }
        }
      }
    },
  );
});
