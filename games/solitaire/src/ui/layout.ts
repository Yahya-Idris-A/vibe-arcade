import type { Card, GameState } from '../engine/types';

export interface CardPosition {
  x: number;
  y: number;
  z: number;
  visible: boolean;
  faceUp: boolean;
  /** Cards sharing a pile lie exactly on top of each other; 0 means the card is not in one */
  pile: number;
}

export interface BoardMetrics {
  /** Board position in the viewport, for converting pointer coordinates */
  boardLeft: number;
  boardTop: number;
  boardWidth: number;
  boardHeight: number;
  /** Device pixels per CSS pixel, capped so very dense screens stay cheap to draw */
  dpr: number;
  cardWidth: number;
  cardHeight: number;
  stockPos: { x: number; y: number };
  foundationPositions: { x: number; y: number }[];
  columnPositions: { x: number; y: number }[];
  tableauMaxHeight: number;
}

const MAX_DPR = 2;
const FOUNDATION_PILE = 1;
const STOCK_PILE = 10;

export class LayoutEngine {
  private boardEl: HTMLElement;
  private stockSlotEl: HTMLElement;
  private foundationEls: HTMLElement[];
  private colEls: HTMLElement[];
  private metrics: BoardMetrics | null = null;
  private resizeObserver: ResizeObserver;
  private onResizeCb: () => void;

  constructor(
    boardEl: HTMLElement,
    stockSlotEl: HTMLElement,
    foundationEls: HTMLElement[],
    colEls: HTMLElement[],
    onResize: () => void
  ) {
    this.boardEl = boardEl;
    this.stockSlotEl = stockSlotEl;
    this.foundationEls = foundationEls;
    this.colEls = colEls;
    this.onResizeCb = onResize;

    this.resizeObserver = new ResizeObserver(() => {
      this.measure();
      this.onResizeCb();
    });
    this.resizeObserver.observe(this.boardEl);
    this.measure();
  }

  destroy(): void {
    this.resizeObserver.disconnect();
  }

  measure(): BoardMetrics {
    const boardRect = this.boardEl.getBoundingClientRect();
    const stockRect = this.stockSlotEl.getBoundingClientRect();

    const firstColRect = this.colEls[0]!.getBoundingClientRect();
    const dpr = Math.min(MAX_DPR, window.devicePixelRatio || 1);
    // Whole device pixels keep resting cards perfectly sharp
    const snap = (v: number) => Math.round(v * dpr) / dpr;
    const cardWidth = Math.max(1 / dpr, snap(firstColRect.width));
    const cardHeight = snap(cardWidth * 1.4);

    const stockPos = {
      x: snap(stockRect.left - boardRect.left),
      y: snap(stockRect.top - boardRect.top),
    };

    const foundationPositions = this.foundationEls.map((el) => {
      const r = el.getBoundingClientRect();
      return {
        x: snap(r.left - boardRect.left),
        y: snap(r.top - boardRect.top),
      };
    });

    const columnPositions = this.colEls.map((el) => {
      const r = el.getBoundingClientRect();
      return {
        x: snap(r.left - boardRect.left),
        y: snap(r.top - boardRect.top),
      };
    });

    const tableauMaxHeight = Math.max(200, boardRect.height - (firstColRect.top - boardRect.top) - 10);

    this.metrics = {
      boardLeft: boardRect.left,
      boardTop: boardRect.top,
      boardWidth: boardRect.width,
      boardHeight: boardRect.height,
      dpr,
      cardWidth,
      cardHeight,
      stockPos,
      foundationPositions,
      columnPositions,
      tableauMaxHeight,
    };
    return this.metrics;
  }

  getMetrics(): BoardMetrics {
    return this.metrics ?? this.measure();
  }

  /**
   * Computes exact (x, y, z, visible, faceUp) for all 104 card IDs in GameState,
   * dynamically compressing vertical spacing in tall columns so cards stay inside the viewport.
   */
  computeCardPositions(state: GameState): Map<number, CardPosition> {
    const m = this.getMetrics();
    const map = new Map<number, CardPosition>();

    // Stock cards stacked cleanly on stockPos
    for (let b = 0; b < state.stock.length; b++) {
      const batch = state.stock[b]!;
      const offset = b * Math.min(2, m.cardWidth * 0.02);
      for (let i = 0; i < batch.length; i++) {
        const card = batch[i]!;
        map.set(card.id, {
          x: m.stockPos.x + offset,
          y: m.stockPos.y - offset * 0.5,
          z: 5 + b * 10 + i,
          visible: i === batch.length - 1,
          faceUp: false,
          pile: STOCK_PILE + b,
        });
      }
    }

    // Foundation cards: the ace lands first and the king ends up on top
    for (let f = 0; f < state.foundations.length; f++) {
      const run = state.foundations[f]!;
      const fPos = m.foundationPositions[f] ?? m.foundationPositions[0]!;
      for (let i = 0; i < run.length; i++) {
        const card = run[i]!;
        map.set(card.id, {
          x: fPos.x,
          y: fPos.y,
          z: 10 + (run.length - 1 - i),
          visible: i === 0,
          faceUp: true,
          pile: FOUNDATION_PILE + f,
        });
      }
    }

    for (let colIdx = 0; colIdx < 10; colIdx++) {
      this.placeColumn(state.tableau[colIdx]!, colIdx, map);
    }

    return map;
  }

  /**
   * Adds the positions of one tableau column to `out`. When the column is too tall for the
   * viewport, face-down cards are squeezed first so the readable ones keep their spacing longest.
   */
  placeColumn(col: readonly Card[], colIdx: number, out: Map<number, CardPosition>): void {
    const m = this.getMetrics();
    const colPos = m.columnPositions[colIdx]!;
    let downGap = Math.max(5, m.cardHeight * 0.11);
    // Small cards fan out further so each rank stays easy to read and to tap
    let upGap = m.cardHeight * (m.cardHeight < 90 ? 0.38 : 0.25);

    let downCount = 0;
    let upCount = 0;
    for (let i = 0; i < col.length - 1; i++) {
      if (col[i]!.faceUp) upCount++;
      else downCount++;
    }

    const maxSpan = Math.max(40, m.tableauMaxHeight - m.cardHeight);
    const overflow = downCount * downGap + upCount * upGap - maxSpan;
    if (overflow > 0) {
      const minDownGap = Math.min(downGap, Math.max(3, m.cardHeight * 0.035));
      const squeezed = Math.min(overflow, downCount * (downGap - minDownGap));
      if (downCount > 0) downGap -= squeezed / downCount;
      if (upCount > 0) upGap = Math.max(2, upGap - (overflow - squeezed) / upCount);
    }

    let y = colPos.y;
    for (let i = 0; i < col.length; i++) {
      const card = col[i]!;
      out.set(card.id, {
        x: colPos.x,
        y: Math.round(y * m.dpr) / m.dpr,
        z: 20 + i,
        visible: true,
        faceUp: card.faceUp,
        pile: 0,
      });
      y += card.faceUp ? upGap : downGap;
    }
  }
}
