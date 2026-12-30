import { canDealFromStock, canDropOnColumn, findCompletedRunStart, isMovableStack } from './rules';
import type { Card, GameState, HintMove } from './types';

/**
 * Hints come from a small look-ahead search over a static evaluation of the tableau.
 *
 * The search is fair: a face-down card is only ever counted, never read. A line of play that
 * uncovers one ends there, because the player cannot know what comes next either.
 *
 * A move is suggested only if it leads to a strictly better position, so following hints
 * can never go round in circles.
 */
const WEIGHTS = {
  faceDown: -35,
  emptyColumn: 30,
  suitedJoin: 10,
  suitedJoinGrowth: 0.5,
  mixedJoin: 3,
  blockedCard: -2,
  completedRun: 300,
};

/** How many of the most promising moves are followed at each step ahead */
const BEAM_WIDTHS = [10, 6, 4] as const;
/** Among equally good plans the shortest wins, so every suggested move gets closer to the payoff */
const STEP_COST = 0.001;
const EPSILON = 1e-6;

type Tableau = readonly (readonly Card[])[];

interface Move {
  fromCol: number;
  cardIndex: number;
  toCol: number;
}

interface Outcome extends Move {
  tableau: Tableau;
  value: number;
  /** A face-down card would be turned over, so nothing after this move is knowable. */
  revealsCard: boolean;
}

function evaluateColumn(col: readonly Card[]): number {
  if (col.length === 0) return WEIGHTS.emptyColumn;
  let value = 0;
  let suitedLength = 1;
  for (let i = 0; i < col.length; i++) {
    const card = col[i]!;
    if (!card.faceUp) {
      value += WEIGHTS.faceDown;
      continue;
    }
    const under = i > 0 ? col[i - 1]! : null;
    if (!under) continue;
    if (!under.faceUp || under.rank !== card.rank + 1) {
      suitedLength = 1;
      value += WEIGHTS.blockedCard;
    } else if (under.suit === card.suit) {
      value += WEIGHTS.suitedJoin + WEIGHTS.suitedJoinGrowth * suitedLength;
      suitedLength++;
    } else {
      suitedLength = 1;
      value += WEIGHTS.mixedJoin;
    }
  }
  return value;
}

function evaluateTableau(tableau: Tableau): number {
  let value = 0;
  for (const col of tableau) value += evaluateColumn(col);
  return value;
}

function play(tableau: Tableau, value: number, move: Move): Outcome {
  const src = tableau[move.fromCol]!;
  const dst = tableau[move.toCol]!;
  const nextSrc = src.slice(0, move.cardIndex);
  let nextDst = dst.concat(src.slice(move.cardIndex));

  let nextValue = value - evaluateColumn(src) - evaluateColumn(dst);
  let revealsCard = false;

  const runStart = findCompletedRunStart(nextDst);
  if (runStart !== -1) {
    nextDst = nextDst.slice(0, runStart);
    nextValue += WEIGHTS.completedRun;
  }

  nextValue += evaluateColumn(nextSrc) + evaluateColumn(nextDst);

  for (const col of [nextSrc, nextDst]) {
    if (col.length > 0 && !col[col.length - 1]!.faceUp) {
      revealsCard = true;
      nextValue -= WEIGHTS.faceDown;
    }
  }

  const next = tableau.slice();
  next[move.fromCol] = nextSrc;
  next[move.toCol] = nextDst;
  return { ...move, tableau: next, value: nextValue, revealsCard };
}

function listOutcomes(tableau: Tableau, value: number): Outcome[] {
  const outcomes: Outcome[] = [];
  for (let fromCol = 0; fromCol < tableau.length; fromCol++) {
    const src = tableau[fromCol]!;
    for (let cardIndex = src.length - 1; cardIndex >= 0; cardIndex--) {
      if (!isMovableStack(src, cardIndex)) break;
      const lead = [src[cardIndex]!];
      let triedEmpty = false;
      for (let toCol = 0; toCol < tableau.length; toCol++) {
        const dst = tableau[toCol]!;
        if (toCol === fromCol || !canDropOnColumn(lead, dst)) continue;
        if (dst.length === 0) {
          // Empty columns are interchangeable, and moving a whole column into one changes nothing
          if (triedEmpty || cardIndex === 0) continue;
          triedEmpty = true;
        }
        outcomes.push(play(tableau, value, { fromCol, cardIndex, toCol }));
      }
    }
  }
  return outcomes.sort((a, b) => b.value - a.value);
}

/**
 * What a position is worth if play stops there. While stock remains, every empty column has to
 * be filled before the next deal, so an empty column only counts for what filling it achieves.
 * Without this, hints would alternate between filling a column and emptying it again.
 */
function settledValue(tableau: Tableau, value: number, mustFill: boolean): number {
  if (!mustFill) return value;
  let columns = tableau.slice();
  let settled = value;
  for (let empty = columns.findIndex((c) => c.length === 0); empty !== -1; ) {
    let bestGain = -Infinity;
    let bestCol = -1;
    let bestIndex = -1;
    columns.forEach((col, i) => {
      const whole = evaluateColumn(col);
      for (let k = col.length - 1; k > 0 && isMovableStack(col, k); k--) {
        const rest = col.slice(0, k);
        let gain = evaluateColumn(rest) + evaluateColumn(col.slice(k)) - whole;
        if (!rest[k - 1]!.faceUp) gain -= WEIGHTS.faceDown;
        if (gain > bestGain) {
          bestGain = gain;
          bestCol = i;
          bestIndex = k;
        }
      }
    });
    settled -= WEIGHTS.emptyColumn;
    if (bestCol === -1) return settled;
    settled += bestGain;
    const source = columns[bestCol]!;
    columns = columns.slice();
    columns[bestCol] = source.slice(0, bestIndex);
    columns[empty] = source.slice(bestIndex);
    empty = columns.findIndex((c) => c.length === 0);
  }
  return settled;
}

/** Best value reachable after `outcome`, the move at position `step` of a plan, including stopping there. */
function bestReachable(outcome: Outcome, step: number, mustFill: boolean): number {
  let best = settledValue(outcome.tableau, outcome.value, mustFill) - step * STEP_COST;
  const width = BEAM_WIDTHS[step + 1];
  if (width === undefined || outcome.revealsCard) return best;
  const next = listOutcomes(outcome.tableau, outcome.value);
  for (let i = 0; i < next.length && i < width; i++) {
    best = Math.max(best, bestReachable(next[i]!, step + 1, mustFill));
  }
  return best;
}

export function findBestHint(state: GameState): HintMove | null {
  const baseValue = evaluateTableau(state.tableau);
  const outcomes = listOutcomes(state.tableau, baseValue);

  let best: Outcome | null = null;
  const mustFill = state.stock.length > 0;
  const settledBase = settledValue(state.tableau, baseValue, mustFill);
  let bestValue = settledBase;
  for (let i = 0; i < outcomes.length && i < BEAM_WIDTHS[0]; i++) {
    // Outcomes are sorted by immediate gain, so ties go to the move that pays off sooner
    const reachable = bestReachable(outcomes[i]!, 0, mustFill);
    if (reachable > bestValue + EPSILON) {
      bestValue = reachable;
      best = outcomes[i]!;
    }
  }

  if (!best) {
    if (canDealFromStock(state)) return { type: 'deal' };
    if (state.stock.length > 0) {
      // Dealing is blocked by an empty column: suggest the least costly way to fill it
      best = outcomes.find((o) => state.tableau[o.toCol]!.length === 0) ?? null;
      if (best) bestValue = best.value;
    }
  }
  if (!best) return null;

  return {
    type: 'move',
    fromCol: best.fromCol,
    cardIndex: best.cardIndex,
    toCol: best.toCol,
    score: bestValue - settledBase,
  };
}

export function findBestTargetForCard(
  state: GameState,
  fromCol: number,
  cardIndex: number
): number | null {
  const src = state.tableau[fromCol];
  if (!src || !isMovableStack(src, cardIndex)) return null;
  const moving = src.slice(cardIndex);

  let bestCol: number | null = null;
  let bestValue = -Infinity;
  for (let toCol = 0; toCol < state.tableau.length; toCol++) {
    if (toCol === fromCol || !canDropOnColumn(moving, state.tableau[toCol]!)) continue;
    const { value } = play(state.tableau, 0, { fromCol, cardIndex, toCol });
    if (value > bestValue) {
      bestValue = value;
      bestCol = toCol;
    }
  }
  return bestCol;
}
