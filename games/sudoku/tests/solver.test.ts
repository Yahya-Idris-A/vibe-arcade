import { describe, expect, it } from 'vitest';
import {
  countSolutions,
  findConflicts,
  isValidPlacement,
  solveSudoku,
} from '../src/engine/solver';

const VALID_PUZZLE = [
  [5, 3, 0, 0, 7, 0, 0, 0, 0],
  [6, 0, 0, 1, 9, 5, 0, 0, 0],
  [0, 9, 8, 0, 0, 0, 0, 6, 0],
  [8, 0, 0, 0, 6, 0, 0, 0, 3],
  [4, 0, 0, 8, 0, 3, 0, 0, 1],
  [7, 0, 0, 0, 2, 0, 0, 0, 6],
  [0, 6, 0, 0, 0, 0, 2, 8, 0],
  [0, 0, 0, 4, 1, 9, 0, 0, 5],
  [0, 0, 0, 0, 8, 0, 0, 7, 9],
];

describe('solver engine', () => {
  it('validates row, column, and 3x3 box placements', () => {
    expect(isValidPlacement(VALID_PUZZLE, 0, 2, 4)).toBe(true);
    expect(isValidPlacement(VALID_PUZZLE, 0, 2, 5)).toBe(false); // same row
    expect(isValidPlacement(VALID_PUZZLE, 0, 2, 8)).toBe(false); // same box & col
    expect(isValidPlacement(VALID_PUZZLE, 0, 2, 9)).toBe(false); // same box
  });

  it('solves a valid Sudoku puzzle without mutating the input', () => {
    const snapshot = VALID_PUZZLE.map((r) => [...r]);
    const solved = solveSudoku(VALID_PUZZLE);

    expect(VALID_PUZZLE).toEqual(snapshot);
    expect(solved).not.toBeNull();
    expect(solved![0]).toEqual([5, 3, 4, 6, 7, 8, 9, 1, 2]);
    expect(solved![8]).toEqual([3, 4, 5, 2, 8, 6, 1, 7, 9]);
  });

  it('returns null for an invalid or unsolvable board', () => {
    const invalid = VALID_PUZZLE.map((r) => [...r]);
    invalid[0][2] = 5; // duplicate 5 in row 0
    expect(solveSudoku(invalid)).toBeNull();
    expect(countSolutions(invalid, 2)).toBe(0);
  });

  it('distinguishes unique-solution puzzles from multi-solution puzzles', () => {
    expect(countSolutions(VALID_PUZZLE, 2)).toBe(1);

    const multiSolution = Array.from({ length: 9 }, () => Array<number>(9).fill(0));
    multiSolution[0][0] = 1;
    expect(countSolutions(multiSolution, 2)).toBe(2);
  });

  it('detects conflicts across rows, columns, and boxes', () => {
    const grid = VALID_PUZZLE.map((r) => [...r]);
    grid[0][2] = 5; // conflicts with (0,0)

    const conflicts = findConflicts(grid);
    expect(conflicts[0][0]).toBe(true);
    expect(conflicts[0][2]).toBe(true);
    expect(conflicts[1][0]).toBe(false);
  });
});
