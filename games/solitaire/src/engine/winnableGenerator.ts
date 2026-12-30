import { createPrng, type Prng } from './prng';
import { findCompletedRunStart, isMovableStack } from './rules';
import type {
  Card,
  Difficulty,
  GameConfig,
  GameState,
  Rank,
  SolutionStep,
  Suit,
  SuitMode,
} from './types';

const TARGET_FACE_DOWN = [5, 5, 5, 5, 4, 4, 4, 4, 4, 4] as const;

interface DifficultyParams {
  scrambleMoves: number;
  maxChunkSize: number;
  preferSingleRatio: number;
  suitMixWeight: number;
}

const DIFFICULTY_PARAMS: Record<Difficulty, DifficultyParams> = {
  easy: {
    scrambleMoves: 18,
    maxChunkSize: 5,
    preferSingleRatio: 0.25,
    suitMixWeight: 0.2,
  },
  medium: {
    scrambleMoves: 48,
    maxChunkSize: 3,
    preferSingleRatio: 0.55,
    suitMixWeight: 0.6,
  },
  hard: {
    scrambleMoves: 95,
    maxChunkSize: 2,
    preferSingleRatio: 0.8,
    suitMixWeight: 1.0,
  },
};

export function getSuitsForMode(suitMode: SuitMode): Suit[] {
  if (suitMode === 1) {
    return ['spades', 'spades', 'spades', 'spades', 'spades', 'spades', 'spades', 'spades'];
  }
  if (suitMode === 2) {
    return ['spades', 'hearts', 'spades', 'hearts', 'spades', 'hearts', 'spades', 'hearts'];
  }
  return ['spades', 'hearts', 'clubs', 'diamonds', 'spades', 'hearts', 'clubs', 'diamonds'];
}

export function createDeck(suitMode: SuitMode): Card[] {
  const suits = getSuitsForMode(suitMode);
  const deck: Card[] = [];
  let id = 0;
  for (const suit of suits) {
    for (let r = 13; r >= 1; r--) {
      deck.push({
        id: id++,
        suit,
        rank: r as Rank,
        faceUp: false,
      });
    }
  }
  return deck;
}

export function generateRandomDeal(config: GameConfig, seed: number): GameState {
  const prng = createPrng(seed);
  const deck = prng.shuffle(createDeck(config.suitMode));

  const tableau: Card[][] = Array.from({ length: 10 }, () => []);
  let cursor = 0;

  for (let col = 0; col < 10; col++) {
    const faceDownCount = TARGET_FACE_DOWN[col]!;
    for (let i = 0; i < faceDownCount; i++) {
      const card = deck[cursor++]!;
      card.faceUp = false;
      tableau[col]!.push(card);
    }
    const topCard = deck[cursor++]!;
    topCard.faceUp = true;
    tableau[col]!.push(topCard);
  }

  const stock: Card[][] = [];
  for (let b = 0; b < 5; b++) {
    const batch: Card[] = [];
    for (let col = 0; col < 10; col++) {
      const card = deck[cursor++]!;
      card.faceUp = false;
      batch.push(card);
    }
    stock.push(batch);
  }

  return {
    tableau,
    stock,
    foundations: [],
    score: 500,
    moves: 0,
    config: { ...config },
    seed,
    won: false,
  };
}

interface CandidateReverseMove {
  src: number;
  dst: number;
  count: number;
  flipUnder: boolean;
}

function countFaceDown(col: readonly Card[]): number {
  let n = 0;
  for (const c of col) {
    if (!c.faceUp) n++;
  }
  return n;
}

function countFaceUp(col: readonly Card[]): number {
  let n = 0;
  for (const c of col) {
    if (c.faceUp) n++;
  }
  return n;
}

function canReverseMove(
  tableau: readonly Card[][],
  src: number,
  dst: number,
  count: number,
  flipUnder: boolean
): boolean {
  if (src === dst) return false;
  const srcCol = tableau[src]!;
  const dstCol = tableau[dst]!;
  if (count < 1 || count > srcCol.length) return false;

  const startIdx = srcCol.length - count;
  if (!isMovableStack(srcCol, startIdx)) return false;

  // After removing suffix S from srcCol, forward play must be able to move S back onto srcCol.
  if (startIdx > 0) {
    const under = srcCol[startIdx - 1]!;
    const movingTop = srcCol[startIdx]!;
    if (!under.faceUp || under.rank !== movingTop.rank + 1) {
      return false;
    }
  }

  if (dstCol.length === 0) {
    if (flipUnder) return false;
    return true;
  }

  const dstTop = dstCol[dstCol.length - 1]!;
  if (!dstTop.faceUp) return false;

  if (flipUnder) {
    // Only flip dstTop faceDown if it is the ONLY faceUp card in dstCol,
    // preserving the invariant [faceDown*, faceUp+].
    return countFaceUp(dstCol) === 1;
  }

  // Check that placing S onto dstCol without flipping dstTop doesn't create a completed K..A run.
  const simulated = dstCol.concat(srcCol.slice(startIdx));
  return findCompletedRunStart(simulated) === -1;
}

function executeReverseMove(
  tableau: Card[][],
  move: CandidateReverseMove,
  reverseSteps: SolutionStep[]
): void {
  const srcCol = tableau[move.src]!;
  const dstCol = tableau[move.dst]!;
  const moving = srcCol.splice(srcCol.length - move.count, move.count);

  if (move.flipUnder && dstCol.length > 0) {
    dstCol[dstCol.length - 1]!.faceUp = false;
  }
  dstCol.push(...moving);

  // Forward step moves `move.count` cards from `dst` back to `src`.
  reverseSteps.push({
    type: 'move',
    from: move.dst,
    count: move.count,
    to: move.src,
  });
}

function canReverseDeal(tableau: readonly Card[][], dealsRemaining: number): boolean {
  if (dealsRemaining <= 0) return false;
  return tableau.every((col) => {
    const len = col.length;
    return len >= 2 && col[len - 1]!.faceUp && col[len - 2]!.faceUp;
  });
}

function executeReverseDeal(
  tableau: Card[][],
  stock: Card[][],
  reverseSteps: SolutionStep[]
): void {
  const batch: Card[] = [];
  for (let col = 0; col < 10; col++) {
    const card = tableau[col]!.pop()!;
    card.faceUp = false;
    batch.push(card);
  }
  stock.push(batch);
  reverseSteps.push({ type: 'deal' });
}

function listValidReverseMoves(
  tableau: readonly Card[][],
  maxChunkSize = 13
): CandidateReverseMove[] {
  const moves: CandidateReverseMove[] = [];
  for (let src = 0; src < 10; src++) {
    const srcCol = tableau[src]!;
    if (srcCol.length === 0) continue;

    for (let count = 1; count <= Math.min(maxChunkSize, srcCol.length); count++) {
      const startIdx = srcCol.length - count;
      if (!isMovableStack(srcCol, startIdx)) break;
      if (startIdx > 0) {
        const under = srcCol[startIdx - 1]!;
        const movingTop = srcCol[startIdx]!;
        if (!under.faceUp || under.rank !== movingTop.rank + 1) continue;
      }

      for (let dst = 0; dst < 10; dst++) {
        if (dst === src) continue;
        const dstCol = tableau[dst]!;
        if (dstCol.length === 0) {
          moves.push({ src, dst, count, flipUnder: false });
        } else {
          if (canReverseMove(tableau, src, dst, count, false)) {
            moves.push({ src, dst, count, flipUnder: false });
          }
          if (canReverseMove(tableau, src, dst, count, true)) {
            moves.push({ src, dst, count, flipUnder: true });
          }
        }
      }
    }
  }
  return moves;
}

function tryBuildWinnableAttempt(
  config: GameConfig,
  seed: number
): { initialState: GameState; solutionSteps: SolutionStep[] } | null {
  const prng = createPrng(seed);
  const params = DIFFICULTY_PARAMS[config.difficulty];
  const suits = prng.shuffle(getSuitsForMode(config.suitMode));

  const tableau: Card[][] = Array.from({ length: 10 }, () => []);
  const stock: Card[][] = [];
  const reverseSteps: SolutionStep[] = [];

  // Build 8 complete K->A runs with unique IDs 0..103
  let nextId = 0;
  const runs: Card[][] = suits.map((suit) => {
    const run: Card[] = [];
    for (let r = 13; r >= 1; r--) {
      run.push({
        id: nextId++,
        suit,
        rank: r as Rank,
        faceUp: true,
      });
    }
    return run;
  });

  // Step 1 & Phase A combined:
  // Introduce the 8 runs sequentially on colOrder[0..7].
  // For each run i:
  // - Place P1 = [K] on colA = colOrder[i].
  // - Place P2 = [Q..A] on a staging column colB (empty colOrder[8..9] first, then any column
  //   that already met its TARGET_FACE_DOWN and has <= 4 faceUp cards).
  // - Peel TARGET_FACE_DOWN[colA] (4 or 5) cards one-by-one from colB onto colA with flipUnder=true!
  //   (And also feed colOrder[8] & colOrder[9] once they are down to 1 faceUp card.)
  const colOrder = prng.shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);

  for (let i = 0; i < runs.length; i++) {
    const run = runs[i]!;
    const p1 = run.slice(0, 1); // [K]
    const p2 = run.slice(1);    // [Q..A] (12 cards)
    const colA = colOrder[i]!;

    // Pick staging column colB !== colA:
    // i=0 -> colOrder[8] (empty), i=1 -> colOrder[9] (empty),
    // i>=2 -> an already-initialized column in colOrder[0..i-1] with fewest faceUp cards.
    let colB: number;
    if (i === 0) {
      colB = colOrder[8]!;
    } else if (i === 1) {
      colB = colOrder[9]!;
    } else {
      const candidates = colOrder.slice(0, i);
      candidates.sort((a, b) => countFaceUp(tableau[a]!) - countFaceUp(tableau[b]!));
      colB = candidates[0]!;
    }

    tableau[colA]!.push(...p1);
    tableau[colB]!.push(...p2);
    reverseSteps.push({ type: 'move', from: colB, count: p2.length, to: colA });

    // Peel TARGET_FACE_DOWN[colA] cards onto colA (flipUnder=true)
    const needA = TARGET_FACE_DOWN[colA]!;
    for (let k = 0; k < needA; k++) {
      executeReverseMove(tableau, { src: colB, dst: colA, count: 1, flipUnder: true }, reverseSteps);
    }
  }

  // Now colOrder[0..7] have all their faceDown cards.
  // colOrder[8] and colOrder[9] still need 4 faceDown cards each!
  // Peel cards from the columns with the most faceUp cards onto colOrder[8] and colOrder[9].
  for (const targetCol of [colOrder[8]!, colOrder[9]!]) {
    const excess = countFaceUp(tableau[targetCol]!) - 1;
    if (excess > 0) {
      const others = colOrder
        .filter((c) => c !== targetCol)
        .sort((a, b) => countFaceUp(tableau[a]!) - countFaceUp(tableau[b]!));
      executeReverseMove(
        tableau,
        { src: targetCol, dst: others[0]!, count: excess, flipUnder: false },
        reverseSteps
      );
    }
    if (countFaceUp(tableau[targetCol]!) !== 1) return null;

    const need = TARGET_FACE_DOWN[targetCol]!;
    for (let k = 0; k < need; k++) {
      // Pick a donor column with >= 2 peelable faceUp cards
      const donors = colOrder.filter((c) => {
        if (c === targetCol) return false;
        const col = tableau[c]!;
        if (countFaceUp(col) < 2) return false;
        const top = col[col.length - 1]!;
        const under = col[col.length - 2]!;
        return under.faceUp && under.rank === top.rank + 1;
      });
      if (donors.length === 0) return null;
      donors.sort((a, b) => countFaceUp(tableau[b]!) - countFaceUp(tableau[a]!));
      executeReverseMove(
        tableau,
        { src: donors[0]!, dst: targetCol, count: 1, flipUnder: true },
        reverseSteps
      );
    }
  }

  // Verify Phase A succeeded (all 44 faceDown cards placed)
  if (!tableau.every((col, c) => countFaceDown(col) === TARGET_FACE_DOWN[c]!)) {
    return null;
  }

  // Phase B: Scramble the 60 faceUp cards across the 10 columns (keeping all faceDowns intact).
  // Only allow rank-matched (dstTop.rank === movingCard.rank + 1) or empty-column moves
  // so no locked junctions are created and Phase C can always balance cleanly.
  let dealsRemaining = 5;
  for (let step = 0; step < params.scrambleMoves; step++) {
    const allMoves = listValidReverseMoves(tableau, params.maxChunkSize).filter((m) => {
      if (m.flipUnder) return false;
      const dstCol = tableau[m.dst]!;
      if (dstCol.length === 0) return true;
      const srcCol = tableau[m.src]!;
      const movingCard = srcCol[srcCol.length - m.count]!;
      return dstCol[dstCol.length - 1]!.rank === movingCard.rank + 1;
    });
    if (allMoves.length === 0) break;

    let bestMove = allMoves[0]!;
    let bestScore = -Infinity;
    const sampleCount = Math.min(30, allMoves.length);
    for (let s = 0; s < sampleCount; s++) {
      const m = allMoves[prng.int(0, allMoves.length - 1)]!;
      let score = prng.next() * 2;

      const srcCol = tableau[m.src]!;
      const dstCol = tableau[m.dst]!;
      const movingCard = srcCol[srcCol.length - m.count]!;

      if (m.count === 1 && prng.next() < params.preferSingleRatio) {
        score += 2.5;
      }
      if (dstCol.length > 0) {
        const dstTop = dstCol[dstCol.length - 1]!;
        if (dstTop.suit !== movingCard.suit) {
          score += 2.0 * params.suitMixWeight;
        }
        if (dstTop.rank !== movingCard.rank + 1) {
          score += 1.5 * params.suitMixWeight;
        }
      } else {
        score -= 1.0;
      }
      score += (countFaceUp(srcCol) - countFaceUp(dstCol)) * 0.4;

      if (score > bestScore) {
        bestScore = score;
        bestMove = m;
      }
    }

    executeReverseMove(tableau, bestMove, reverseSteps);

    // Interleave reverse deals mid-scramble if every column has >= 2 faceUp cards
    if (
      dealsRemaining > 2 &&
      step > params.scrambleMoves * 0.35 &&
      step % 15 === 0 &&
      canReverseDeal(tableau, dealsRemaining)
    ) {
      executeReverseDeal(tableau, stock, reverseSteps);
      dealsRemaining--;
    }
  }

  // Phase C: Balance faceUp counts to (1 + dealsRemaining) and execute remaining Reverse-Deals
  for (let iter = 0; iter < 300; iter++) {
    const faceUps = tableau.map(countFaceUp);
    if (dealsRemaining === 0 && faceUps.every((fu) => fu === 1)) {
      return {
        initialState: {
          tableau,
          stock,
          foundations: [],
          score: 500,
          moves: 0,
          config: { ...config },
          seed,
          won: false,
        },
        solutionSteps: reverseSteps.slice().reverse(),
      };
    }

    if (dealsRemaining > 0 && canReverseDeal(tableau, dealsRemaining)) {
      if (faceUps.every((fu) => fu >= 1 + dealsRemaining)) {
        executeReverseDeal(tableau, stock, reverseSteps);
        dealsRemaining--;
        continue;
      }
    }

    const candidates = listValidReverseMoves(tableau, 13).filter((m) => !m.flipUnder);
    if (candidates.length === 0) return null;

    let bestMove: CandidateReverseMove | null = null;
    let bestScore = -Infinity;
    const targetFu = 1 + dealsRemaining;

    for (const m of candidates) {
      const fuSrc = faceUps[m.src]!;
      const fuDst = faceUps[m.dst]!;
      let score = prng.next() * 0.3;

      if (fuSrc > targetFu && fuDst < targetFu) {
        const idealChunk = Math.min(fuSrc - targetFu, targetFu - fuDst);
        score += 40 + (m.count === idealChunk ? 20 : -Math.abs(m.count - idealChunk) * 2);
      } else if (fuSrc - m.count >= targetFu && fuDst <= targetFu) {
        score += 8;
      } else if (fuDst < targetFu && fuSrc > 1) {
        score += 10;
      } else {
        score -= 20;
      }

      if (score > bestScore) {
        bestScore = score;
        bestMove = m;
      }
    }

    if (!bestMove) return null;
    executeReverseMove(tableau, bestMove, reverseSteps);
  }

  console.error('Phase C timeout', dealsRemaining, tableau.map(countFaceUp));
  return null;
}

export function generateWinnableDeal(
  config: GameConfig,
  seed: number
): { initialState: GameState; solutionSteps: SolutionStep[] } {
  for (let attempt = 0; attempt < 80; attempt++) {
    const attemptSeed = (seed + attempt * 7919) >>> 0;
    const result = tryBuildWinnableAttempt(config, attemptSeed);
    if (result) {
      result.initialState.seed = seed;
      return result;
    }
  }
  throw new Error(
    `Failed to generate winnable deal for suitMode=${config.suitMode}, difficulty=${config.difficulty}, seed=${seed}`
  );
}

export function createDeal(config: GameConfig, seed: number): GameState {
  if (config.dealMode === 'winnable') {
    return generateWinnableDeal(config, seed).initialState;
  }
  return generateRandomDeal(config, seed);
}
