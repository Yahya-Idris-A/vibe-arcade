import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import type { Card, GameState, Rank, Suit } from '../src/engine/types';
import { DragController } from '../src/ui/dragController';
import type { CardAnimator, CardElementMeta } from '../src/ui/animator';
import type { LayoutEngine } from '../src/ui/layout';

function card(id: number, suit: Suit, rank: Rank, faceUp = true): Card {
  return { id, suit, rank, faceUp };
}

function makeFakeElement() {
  const classes = new Set<string>();
  return {
    classList: {
      toggle: (name: string, force?: boolean) => {
        if (force === undefined) {
          if (classes.has(name)) classes.delete(name);
          else classes.add(name);
        } else if (force) {
          classes.add(name);
        } else {
          classes.delete(name);
        }
      },
      contains: (name: string) => classes.has(name),
    },
    getBoundingClientRect: () => ({ left: 0, right: 0, width: 0 }),
    setPointerCapture: vi.fn(),
    hasPointerCapture: vi.fn(() => true),
    releasePointerCapture: vi.fn(),
  } as unknown as HTMLElement;
}

describe('DragController', () => {
  const listeners = new Map<string, Set<(e: PointerEvent) => void>>();

  beforeEach(() => {
    listeners.clear();
    vi.stubGlobal('window', {
      addEventListener: (type: string, cb: (e: PointerEvent) => void) => {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type)!.add(cb);
      },
      removeEventListener: (type: string, cb: (e: PointerEvent) => void) => {
        listeners.get(type)?.delete(cb);
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function emitWindow(type: string, event: Partial<PointerEvent>) {
    for (const cb of listeners.get(type) ?? []) {
      cb(event as PointerEvent);
    }
  }

  function setup() {
    const state: GameState = {
      tableau: [
        [card(1, 'spades', 6, true)], // col 0
        [card(2, 'hearts', 7, true)], // col 1 (valid target for 6)
        [card(3, 'clubs', 9, true)],  // col 2 (invalid target for 6)
        [], [], [], [], [], [], [],
      ],
      stock: [],
      foundations: [],
      score: 500,
      moves: 0,
      config: { suitMode: 4, dealMode: 'winnable', difficulty: 'medium' },
      seed: 1,
      won: false,
    };

    const colEls = Array.from({ length: 10 }, () => makeFakeElement());
    const cardEl = makeFakeElement();

    const animator = {
      getCurrentPosition: vi.fn(() => ({ x: 0, y: 0, z: 20, visible: true, faceUp: true })),
      setDragTransform: vi.fn(),
      setDropTargetCard: vi.fn(),
      commitDragOffset: vi.fn(),
      snapBack: vi.fn(),
    } as unknown as CardAnimator;

    const layout = {
      getMetrics: vi.fn(() => ({
        cardWidth: 80,
        cardHeight: 112,
        stockPos: { x: 0, y: 0 },
        foundationPositions: [],
        columnPositions: Array.from({ length: 10 }, (_, i) => ({ x: i * 90, y: 140 })),
        tableauMaxHeight: 500,
      })),
    } as unknown as LayoutEngine;

    const callbacks = {
      getState: () => state,
      onMove: vi.fn(() => true),
      onClickCard: vi.fn(() => true),
      onPickup: vi.fn(),
      onInvalidClick: vi.fn(),
    };

    const controller = new DragController(animator, layout, colEls, callbacks);
    const meta: CardElementMeta = { el: cardEl, card: state.tableau[0]![0]!, col: 0, index: 0 };

    return { controller, animator, callbacks, colEls, meta };
  }

  it('triggers click-to-move when pointer moves less than threshold', () => {
    const { controller, callbacks, meta } = setup();

    controller.handleCardPointerDown(
      { button: 0, pointerId: 1, clientX: 40, clientY: 180, preventDefault: vi.fn() } as unknown as PointerEvent,
      meta
    );
    emitWindow('pointerup', { pointerId: 1, clientX: 41, clientY: 181 });

    expect(callbacks.onClickCard).toHaveBeenCalledWith(0, 0);
    expect(callbacks.onMove).not.toHaveBeenCalled();
    controller.destroy();
  });

  it('drags card 1:1, highlights valid target, and drops onto target column', () => {
    const { controller, animator, callbacks, colEls, meta } = setup();

    controller.handleCardPointerDown(
      { button: 0, pointerId: 1, clientX: 40, clientY: 180, preventDefault: vi.fn() } as unknown as PointerEvent,
      meta
    );

    // Drag 90px right (onto col 1)
    emitWindow('pointermove', { pointerId: 1, clientX: 130, clientY: 180 });

    expect(callbacks.onPickup).toHaveBeenCalledTimes(1);
    expect(animator.setDragTransform).toHaveBeenCalledWith([1], 90, 0, expect.any(Number));
    expect(colEls[1]!.classList.contains('is-drop-target')).toBe(true);
    expect(animator.setDropTargetCard).toHaveBeenCalledWith(2);

    emitWindow('pointerup', { pointerId: 1, clientX: 130, clientY: 180 });

    expect(animator.commitDragOffset).toHaveBeenCalledWith([1], 90, 0);
    expect(callbacks.onMove).toHaveBeenCalledWith(0, 0, 1);
    expect(animator.setDropTargetCard).toHaveBeenLastCalledWith(null);
    controller.destroy();
  });

  it('snaps back when dropped on an invalid column', () => {
    const { controller, animator, callbacks, meta } = setup();

    controller.handleCardPointerDown(
      { button: 0, pointerId: 1, clientX: 40, clientY: 180, preventDefault: vi.fn() } as unknown as PointerEvent,
      meta
    );

    // Drag 180px right (onto col 2, which has 9 of clubs — invalid for 6 of spades)
    emitWindow('pointermove', { pointerId: 1, clientX: 220, clientY: 180 });
    emitWindow('pointerup', { pointerId: 1, clientX: 220, clientY: 180 });

    expect(callbacks.onMove).not.toHaveBeenCalled();
    expect(animator.snapBack).toHaveBeenCalledWith([1]);
    controller.destroy();
  });
});
