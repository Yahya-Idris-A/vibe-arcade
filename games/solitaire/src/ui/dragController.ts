import { canDropOnColumn, isMovableStack } from '../engine/rules';
import type { GameState } from '../engine/types';
import type { CardAnimator, CardElementMeta } from './animator';
import type { LayoutEngine } from './layout';

export interface DragCallbacks {
  getState: () => GameState;
  onMove: (fromCol: number, cardIndex: number, toCol: number) => boolean;
  onClickCard: (fromCol: number, cardIndex: number) => boolean;
  onPickup: () => void;
  onInvalidClick: (cardId: number) => void;
}

const DRAG_THRESHOLD_PX = 4;

export class DragController {
  private animator: CardAnimator;
  private layout: LayoutEngine;
  private colEls: HTMLElement[];
  private callbacks: DragCallbacks;

  private active: {
    pointerId: number;
    capturedEl: HTMLElement;
    fromCol: number;
    cardIndex: number;
    cardIds: number[];
    startX: number;
    startY: number;
    lastX: number;
    /** Where the pointer sits within the lead card, measured from its left edge */
    grabX: number;
    dx: number;
    dy: number;
    hasDragged: boolean;
    highlightedCol: number | null;
  } | null = null;

  constructor(
    animator: CardAnimator,
    layout: LayoutEngine,
    colEls: HTMLElement[],
    callbacks: DragCallbacks
  ) {
    this.animator = animator;
    this.layout = layout;
    this.colEls = colEls;
    this.callbacks = callbacks;

    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerCancel);
  }

  isDragging(): boolean {
    return this.active?.hasDragged ?? false;
  }

  /** Abandons the current drag, e.g. because the board changed underneath it */
  cancel(): void {
    const current = this.active;
    if (!current) return;
    this.releaseCapture(current.capturedEl, current.pointerId);
    this.setDropHighlight(null);
    this.active = null;
    if (current.hasDragged) this.animator.snapBack(current.cardIds);
  }

  destroy(): void {
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerCancel);
  }

  handleCardPointerDown = (e: PointerEvent, meta: CardElementMeta): void => {
    if (this.active || e.button !== 0 || meta.col < 0) return;
    const state = this.callbacks.getState();
    const col = state.tableau[meta.col];
    if (!col || !isMovableStack(col, meta.index)) {
      if (meta.card.faceUp) {
        this.callbacks.onInvalidClick(meta.card.id);
      }
      return;
    }

    e.preventDefault();
    try {
      meta.el.setPointerCapture(e.pointerId);
    } catch {
      // Ignore in environments/tests without pointer capture support
    }

    const cardIds = col.slice(meta.index).map((c) => c.id);
    const leadX = this.animator.getCurrentPosition(cardIds[0]!)?.x ?? 0;

    this.active = {
      pointerId: e.pointerId,
      capturedEl: meta.el,
      fromCol: meta.col,
      cardIndex: meta.index,
      cardIds,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      grabX: e.clientX - this.layout.getMetrics().boardLeft - leadX,
      dx: 0,
      dy: 0,
      hasDragged: false,
      highlightedCol: null,
    };
  };

  private findBestDropColumn(dx: number): number | null {
    if (!this.active) return null;
    const state = this.callbacks.getState();
    const movingCards = state.tableau[this.active.fromCol]!.slice(this.active.cardIndex);
    const leadPos = this.animator.getCurrentPosition(this.active.cardIds[0]!);
    if (!leadPos) return null;

    const m = this.layout.getMetrics();
    const cardLeft = leadPos.x + dx;
    const cardRight = cardLeft + m.cardWidth;

    let bestCol: number | null = null;
    let bestOverlap = 0;

    for (let colIdx = 0; colIdx < 10; colIdx++) {
      if (colIdx === this.active.fromCol) continue;
      if (!canDropOnColumn(movingCards, state.tableau[colIdx]!)) continue;

      const colPos = m.columnPositions[colIdx]!;
      const colLeft = colPos.x - 10;
      const colRight = colPos.x + m.cardWidth + 10;

      const overlapX = Math.max(0, Math.min(cardRight, colRight) - Math.max(cardLeft, colLeft));
      if (overlapX > bestOverlap && overlapX > m.cardWidth * 0.2) {
        bestOverlap = overlapX;
        bestCol = colIdx;
      }
    }

    if (bestCol !== null) return bestCol;

    // Fallback: the pointer itself is over a valid column
    const pointerX = cardLeft + this.active.grabX;
    for (let colIdx = 0; colIdx < 10; colIdx++) {
      if (colIdx === this.active.fromCol) continue;
      if (!canDropOnColumn(movingCards, state.tableau[colIdx]!)) continue;
      const colX = m.columnPositions[colIdx]!.x;
      if (pointerX >= colX - 8 && pointerX <= colX + m.cardWidth + 8) return colIdx;
    }

    return null;
  }

  private setDropHighlight(colIdx: number | null): void {
    if (this.active && this.active.highlightedCol === colIdx) return;
    for (let i = 0; i < this.colEls.length; i++) {
      this.colEls[i]!.classList.toggle('is-drop-target', i === colIdx);
    }

    if (colIdx !== null) {
      const targetCol = this.callbacks.getState().tableau[colIdx]!;
      const topCard = targetCol.length > 0 ? targetCol[targetCol.length - 1]! : null;
      this.animator.setDropTargetCard(topCard ? topCard.id : null);
    } else {
      this.animator.setDropTargetCard(null);
    }

    if (this.active) {
      this.active.highlightedCol = colIdx;
    }
  }

  private releaseCapture(el: HTMLElement, pointerId: number): void {
    try {
      if (typeof el.hasPointerCapture === 'function' && el.hasPointerCapture(pointerId)) {
        el.releasePointerCapture(pointerId);
      }
    } catch {
      // Ignore
    }
  }

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.active || e.pointerId !== this.active.pointerId) return;

    const dx = e.clientX - this.active.startX;
    const dy = e.clientY - this.active.startY;
    const dist = Math.hypot(dx, dy);

    if (!this.active.hasDragged && dist >= DRAG_THRESHOLD_PX) {
      this.active.hasDragged = true;
      this.callbacks.onPickup();
    }

    if (!this.active.hasDragged) return;

    const vx = e.clientX - this.active.lastX;
    this.active.lastX = e.clientX;
    this.active.dx = dx;
    this.active.dy = dy;

    const tilt = Math.max(-3.5, Math.min(3.5, vx * 0.22));
    this.animator.setDragTransform(this.active.cardIds, dx, dy, tilt);

    const targetCol = this.findBestDropColumn(dx);
    this.setDropHighlight(targetCol);
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (!this.active || e.pointerId !== this.active.pointerId) return;
    const current = this.active;
    const targetCol = current.hasDragged
      ? this.findBestDropColumn(current.dx)
      : null;

    this.releaseCapture(current.capturedEl, e.pointerId);
    this.setDropHighlight(null);
    this.active = null;

    if (!current.hasDragged) {
      const moved = this.callbacks.onClickCard(current.fromCol, current.cardIndex);
      if (!moved) {
        this.callbacks.onInvalidClick(current.cardIds[0]!);
      }
      return;
    }

    if (targetCol !== null) {
      this.animator.commitDragOffset(current.cardIds, current.dx, current.dy);
      const ok = this.callbacks.onMove(current.fromCol, current.cardIndex, targetCol);
      if (!ok) {
        this.animator.snapBack(current.cardIds);
      }
    } else {
      this.animator.snapBack(current.cardIds);
    }
  };

  private handlePointerCancel = (e: PointerEvent): void => {
    if (!this.active || e.pointerId !== this.active.pointerId) return;
    this.cancel();
  };
}
