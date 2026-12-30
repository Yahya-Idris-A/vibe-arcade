export type Suit = 'spades' | 'hearts' | 'clubs' | 'diamonds';

/** Rank 1 = Ace, 11 = Jack, 12 = Queen, 13 = King */
export type Rank = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13;

export type SuitMode = 1 | 2 | 4;
export type Difficulty = 'easy' | 'medium' | 'hard';
export type DealMode = 'winnable' | 'random';
export type ThemeId = 'emerald' | 'navy' | 'burgundy';

export interface GameConfig {
  suitMode: SuitMode;
  dealMode: DealMode;
  difficulty: Difficulty;
}

export interface Card {
  id: number;
  suit: Suit;
  rank: Rank;
  faceUp: boolean;
}

export interface GameState {
  tableau: Card[][];
  stock: Card[][];
  foundations: Card[][];
  score: number;
  moves: number;
  config: GameConfig;
  seed: number;
  won: boolean;
}

export type SolutionStep =
  | { type: 'move'; from: number; count: number; to: number }
  | { type: 'deal' };

export interface CompletedRunInfo {
  col: number;
  cards: Card[];
  foundationIndex: number;
  flippedCardId: number | null;
}

export type MoveEvent =
  | { type: 'initialDeal' }
  | {
      type: 'move';
      movedCardIds: number[];
      fromCol: number;
      toCol: number;
      flippedCardId: number | null;
      completedRun: CompletedRunInfo | null;
    }
  | {
      type: 'deal';
      dealtCardIds: number[];
      completedRuns: CompletedRunInfo[];
    }
  | {
      type: 'undo';
      movedCardIds: number[];
      fromCol: number;
      toCol: number;
      unflippedCardId: number | null;
      restoredRun: {
        cardIds: number[];
        foundationIndex: number;
        col: number;
        unflippedUnderRunId: number | null;
      } | null;
      wasDeal: boolean;
    };

export interface UndoEntry {
  prevState: GameState;
  movedCardIds: number[];
  fromCol: number;
  toCol: number;
  unflippedCardId: number | null;
  restoredRun: {
    cardIds: number[];
    foundationIndex: number;
    col: number;
    unflippedUnderRunId: number | null;
  } | null;
  wasDeal: boolean;
}

export type HintMove =
  | { type: 'move'; fromCol: number; cardIndex: number; toCol: number; score: number }
  | { type: 'deal' };
