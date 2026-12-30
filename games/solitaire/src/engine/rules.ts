import type {
  Card,
  CompletedRunInfo,
  GameState,
  MoveEvent,
  UndoEntry,
} from './types';

/**
 * Returns true if the slice col[startIndex..end] is faceUp, same suit,
 * and strictly descending by 1 rank.
 */
export function isMovableStack(col: readonly Card[], startIndex: number): boolean {
  if (startIndex < 0 || startIndex >= col.length) return false;
  const first = col[startIndex]!;
  if (!first.faceUp) return false;

  for (let i = startIndex; i < col.length - 1; i++) {
    const curr = col[i]!;
    const next = col[i + 1]!;
    if (!next.faceUp) return false;
    if (curr.suit !== next.suit) return false;
    if (curr.rank !== next.rank + 1) return false;
  }
  return true;
}

/**
 * Returns true if movingCards can be placed onto targetCol.
 * Valid when targetCol is empty or its top card is faceUp with rank === movingCards[0].rank + 1.
 */
export function canDropOnColumn(
  movingCards: readonly Card[],
  targetCol: readonly Card[]
): boolean {
  if (movingCards.length === 0) return false;
  if (targetCol.length === 0) return true;
  const top = targetCol[targetCol.length - 1]!;
  if (!top.faceUp) return false;
  return top.rank === movingCards[0]!.rank + 1;
}

/**
 * Standard Spider Solitaire rule: stock can only be dealt if stock is non-empty
 * and no tableau column is empty.
 */
export function canDealFromStock(state: GameState): boolean {
  if (state.stock.length === 0) return false;
  return state.tableau.every((col) => col.length > 0);
}

/**
 * Returns the start index of a completed K->A same-suit faceUp run at the top of col, or -1.
 */
export function findCompletedRunStart(col: readonly Card[]): number {
  if (col.length < 13) return -1;
  const start = col.length - 13;
  const king = col[start]!;
  if (!king.faceUp || king.rank !== 13) return -1;

  for (let i = 0; i < 13; i++) {
    const card = col[start + i]!;
    if (!card.faceUp || card.suit !== king.suit || card.rank !== 13 - i) {
      return -1;
    }
  }
  return start;
}

/**
 * Shallow working copy that shares every card and every untouched column with `state`.
 * States are immutable once published: callers replace cards instead of mutating them, and
 * may only splice/push on the columns listed in `cols` (plus the outer stock/foundation arrays).
 */
function forkState(state: GameState, cols: readonly number[]): GameState {
  const tableau = state.tableau.slice();
  for (const c of cols) tableau[c] = tableau[c]!.slice();
  return {
    ...state,
    tableau,
    stock: state.stock.slice(),
    foundations: state.foundations.slice(),
  };
}

const ALL_COLUMNS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

function extractCompletedRunIfAny(
  state: GameState,
  colIdx: number
): CompletedRunInfo | null {
  const col = state.tableau[colIdx]!;
  const runStart = findCompletedRunStart(col);
  if (runStart === -1) return null;

  const cards = col.splice(runStart, 13);
  const foundationIndex = state.foundations.length;
  state.foundations.push(cards);
  state.score += 100;

  let flippedCardId: number | null = null;
  if (col.length > 0) {
    const newTop = col[col.length - 1]!;
    if (!newTop.faceUp) {
      col[col.length - 1] = { ...newTop, faceUp: true };
      flippedCardId = newTop.id;
    }
  }

  return {
    col: colIdx,
    cards,
    foundationIndex,
    flippedCardId,
  };
}

export interface MoveResult {
  state: GameState;
  event: MoveEvent;
  undoEntry: UndoEntry;
}

export function applyMove(
  state: GameState,
  fromCol: number,
  cardIndex: number,
  toCol: number
): MoveResult | null {
  if (fromCol === toCol) return null;
  const src = state.tableau[fromCol];
  const dst = state.tableau[toCol];
  if (!src || !dst) return null;
  if (!isMovableStack(src, cardIndex)) return null;

  const movingSlice = src.slice(cardIndex);
  if (!canDropOnColumn(movingSlice, dst)) return null;

  const prevState = state;
  const nextState = forkState(state, [fromCol, toCol]);

  const nextSrc = nextState.tableau[fromCol]!;
  const nextDst = nextState.tableau[toCol]!;
  const movedCards = nextSrc.splice(cardIndex);
  nextDst.push(...movedCards);

  let flippedCardId: number | null = null;
  if (nextSrc.length > 0) {
    const exposed = nextSrc[nextSrc.length - 1]!;
    if (!exposed.faceUp) {
      nextSrc[nextSrc.length - 1] = { ...exposed, faceUp: true };
      flippedCardId = exposed.id;
    }
  }

  const completedRun = extractCompletedRunIfAny(nextState, toCol);

  nextState.moves += 1;
  nextState.score = Math.max(0, nextState.score - 1);
  nextState.won = nextState.foundations.length === 8;

  const movedCardIds = movedCards.map((c) => c.id);

  const event: MoveEvent = {
    type: 'move',
    movedCardIds,
    fromCol,
    toCol,
    flippedCardId,
    completedRun,
  };

  const undoEntry: UndoEntry = {
    prevState,
    movedCardIds,
    fromCol,
    toCol,
    unflippedCardId: flippedCardId,
    restoredRun: completedRun
      ? {
          cardIds: completedRun.cards.map((c) => c.id),
          foundationIndex: completedRun.foundationIndex,
          col: completedRun.col,
          unflippedUnderRunId: completedRun.flippedCardId,
        }
      : null,
    wasDeal: false,
  };

  return { state: nextState, event, undoEntry };
}

export function applyDeal(state: GameState): MoveResult | null {
  if (!canDealFromStock(state)) return null;

  const prevState = state;
  const nextState = forkState(state, ALL_COLUMNS);

  const batch = nextState.stock.pop()!;
  const dealtCardIds: number[] = [];
  const completedRuns: CompletedRunInfo[] = [];

  for (let col = 0; col < 10; col++) {
    const card: Card = { ...batch[col]!, faceUp: true };
    dealtCardIds.push(card.id);
    nextState.tableau[col]!.push(card);

    const run = extractCompletedRunIfAny(nextState, col);
    if (run) {
      completedRuns.push(run);
    }
  }

  nextState.moves += 1;
  nextState.score = Math.max(0, nextState.score - 1);
  nextState.won = nextState.foundations.length === 8;

  const event: MoveEvent = {
    type: 'deal',
    dealtCardIds,
    completedRuns,
  };

  const undoEntry: UndoEntry = {
    prevState,
    movedCardIds: dealtCardIds,
    fromCol: -1,
    toCol: -1,
    unflippedCardId: null,
    restoredRun: null,
    wasDeal: true,
  };

  return { state: nextState, event, undoEntry };
}

export function applyUndo(
  currentState: GameState,
  entry: UndoEntry
): { state: GameState; event: MoveEvent } {
  const restored: GameState = {
    ...entry.prevState,
    moves: currentState.moves + 1,
    score: Math.max(0, currentState.score - 1),
    won: false,
  };

  const event: MoveEvent = {
    type: 'undo',
    movedCardIds: entry.movedCardIds,
    fromCol: entry.toCol,
    toCol: entry.fromCol,
    unflippedCardId: entry.unflippedCardId,
    restoredRun: entry.restoredRun,
    wasDeal: entry.wasDeal,
  };

  return { state: restored, event };
}
