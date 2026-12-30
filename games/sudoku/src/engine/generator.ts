import type { Difficulty } from '../types/sudoku';
import { cloneGrid, countSolutions, isValidPlacement } from './solver';

export const DIFFICULTY_CLUES: Record<Difficulty, number> = {
  easy: 38,
  medium: 32,
  hard: 26,
  expert: 22,
};

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function createEmptyGrid(): number[][] {
  return Array.from({ length: 9 }, () => Array<number>(9).fill(0));
}

function fillBox(grid: number[][], startRow: number, startCol: number): void {
  const nums = shuffleArray([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  let idx = 0;
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      grid[startRow + r][startCol + c] = nums[idx++];
    }
  }
}

function fillRemaining(grid: number[][]): boolean {
  let targetRow = -1;
  let targetCol = -1;

  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (grid[r][c] === 0) {
        targetRow = r;
        targetCol = c;
        break;
      }
    }
    if (targetRow !== -1) break;
  }

  if (targetRow === -1) return true;

  const candidates = shuffleArray([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  for (const num of candidates) {
    if (isValidPlacement(grid, targetRow, targetCol, num)) {
      grid[targetRow][targetCol] = num;
      if (fillRemaining(grid)) return true;
      grid[targetRow][targetCol] = 0;
    }
  }

  return false;
}

/**
 * Generate a complete, valid 9x9 Sudoku solution grid.
 */
export function generateSolvedBoard(): number[][] {
  const grid = createEmptyGrid();
  // Diagonal 3x3 boxes are independent, so filling them randomly speeds up generation.
  fillBox(grid, 0, 0);
  fillBox(grid, 3, 3);
  fillBox(grid, 6, 6);
  fillRemaining(grid);
  return grid;
}

function countClues(grid: number[][]): number {
  let clues = 0;
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (grid[r][c] !== 0) clues++;
    }
  }
  return clues;
}

function attemptPuzzleGeneration(
  targetClues: number,
): { puzzle: number[][]; solution: number[][]; clues: number } {
  const solution = generateSolvedBoard();
  const puzzle = cloneGrid(solution);

  const coords: Array<{ r: number; c: number }> = [];
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      coords.push({ r, c });
    }
  }

  const shuffledCoords = shuffleArray(coords);
  let remainingClues = 81;

  for (const { r, c } of shuffledCoords) {
    if (remainingClues <= targetClues) break;
    const backup = puzzle[r][c];
    puzzle[r][c] = 0;

    if (countSolutions(puzzle, 2) !== 1) {
      puzzle[r][c] = backup;
    } else {
      remainingClues--;
    }
  }

  return { puzzle, solution, clues: countClues(puzzle) };
}

/**
 * Generate a unique-solution Sudoku puzzle for the chosen difficulty.
 */
export function generatePuzzle(
  difficulty: Difficulty,
): { puzzle: number[][]; solution: number[][] } {
  const targetClues = DIFFICULTY_CLUES[difficulty];
  const maxAttempts = difficulty === 'hard' || difficulty === 'expert' ? 5 : 2;

  let best = attemptPuzzleGeneration(targetClues);
  if (best.clues <= targetClues + 4) {
    return { puzzle: best.puzzle, solution: best.solution };
  }

  for (let i = 1; i < maxAttempts; i++) {
    const candidate = attemptPuzzleGeneration(targetClues);
    if (candidate.clues < best.clues) {
      best = candidate;
    }
    if (best.clues <= targetClues + 4) {
      break;
    }
  }

  return { puzzle: best.puzzle, solution: best.solution };
}
