/**
 * Deep-clone a 9x9 numeric Sudoku grid.
 */
export function cloneGrid(grid: number[][]): number[][] {
  return grid.map((row) => [...row]);
}

/**
 * Check whether placing `num` at (row, col) obeys Sudoku row, column, and 3x3 box rules.
 */
export function isValidPlacement(
  grid: number[][],
  row: number,
  col: number,
  num: number,
): boolean {
  for (let i = 0; i < 9; i++) {
    if (i !== col && grid[row][i] === num) return false;
    if (i !== row && grid[i][col] === num) return false;
  }

  const boxRow = Math.floor(row / 3) * 3;
  const boxCol = Math.floor(col / 3) * 3;
  for (let r = boxRow; r < boxRow + 3; r++) {
    for (let c = boxCol; c < boxCol + 3; c++) {
      if ((r !== row || c !== col) && grid[r][c] === num) {
        return false;
      }
    }
  }

  return true;
}

function getCandidates(grid: number[][], row: number, col: number): number[] {
  const used = new Uint8Array(10);

  for (let i = 0; i < 9; i++) {
    used[grid[row][i]] = 1;
    used[grid[i][col]] = 1;
  }

  const boxRow = Math.floor(row / 3) * 3;
  const boxCol = Math.floor(col / 3) * 3;
  for (let r = boxRow; r < boxRow + 3; r++) {
    for (let c = boxCol; c < boxCol + 3; c++) {
      used[grid[r][c]] = 1;
    }
  }

  const candidates: number[] = [];
  for (let num = 1; num <= 9; num++) {
    if (used[num] === 0) candidates.push(num);
  }
  return candidates;
}

interface MrvCell {
  row: number;
  col: number;
  candidates: number[];
}

/**
 * Find the empty cell with the fewest valid candidates (MRV heuristic).
 * Returns `null` if the grid is completely filled.
 */
function findBestEmptyCell(grid: number[][]): MrvCell | null {
  let best: MrvCell | null = null;

  for (let row = 0; row < 9; row++) {
    for (let col = 0; col < 9; col++) {
      if (grid[row][col] !== 0) continue;
      const candidates = getCandidates(grid, row, col);
      if (candidates.length === 0) {
        return { row, col, candidates };
      }
      if (!best || candidates.length < best.candidates.length) {
        best = { row, col, candidates };
        if (candidates.length === 1) return best;
      }
    }
  }

  return best;
}

function isInitialGridConsistent(grid: number[][]): boolean {
  if (grid.length !== 9) return false;
  for (let r = 0; r < 9; r++) {
    if (grid[r].length !== 9) return false;
    for (let c = 0; c < 9; c++) {
      const val = grid[r][c];
      if (val < 0 || val > 9) return false;
      if (val !== 0 && !isValidPlacement(grid, r, c, val)) {
        return false;
      }
    }
  }
  return true;
}

/**
 * Solve a 9x9 Sudoku grid without mutating the input.
 * Returns a solved grid or `null` if no valid solution exists.
 */
export function solveSudoku(grid: number[][]): number[][] | null {
  if (!isInitialGridConsistent(grid)) return null;
  const working = cloneGrid(grid);

  function backtrack(): boolean {
    const next = findBestEmptyCell(working);
    if (!next) return true;
    if (next.candidates.length === 0) return false;

    for (const num of next.candidates) {
      working[next.row][next.col] = num;
      if (backtrack()) return true;
      working[next.row][next.col] = 0;
    }
    return false;
  }

  return backtrack() ? working : null;
}

/**
 * Count the number of valid solutions for a Sudoku grid, stopping early once `limit` is reached.
 */
export function countSolutions(grid: number[][], limit = 2): number {
  if (!isInitialGridConsistent(grid) || limit <= 0) return 0;
  const working = cloneGrid(grid);
  let count = 0;

  function backtrack(): void {
    if (count >= limit) return;
    const next = findBestEmptyCell(working);
    if (!next) {
      count++;
      return;
    }
    if (next.candidates.length === 0) return;

    for (const num of next.candidates) {
      working[next.row][next.col] = num;
      backtrack();
      working[next.row][next.col] = 0;
      if (count >= limit) return;
    }
  }

  backtrack();
  return count;
}

/**
 * Detect all cells (1-9) that conflict with another cell in the same row, column, or 3x3 box.
 */
export function findConflicts(values: number[][]): boolean[][] {
  const conflicts: boolean[][] = Array.from({ length: 9 }, () =>
    Array<boolean>(9).fill(false),
  );

  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      const val = values[r][c];
      if (val < 1 || val > 9) continue;
      if (!isValidPlacement(values, r, c, val)) {
        conflicts[r][c] = true;
      }
    }
  }

  return conflicts;
}
