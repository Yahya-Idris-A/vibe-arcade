import { isMovableStack } from '../engine/rules';
import type { Card, CompletedRunInfo, GameState, MoveEvent, Rank, Suit } from '../engine/types';
import { CardSprites } from './cardSprites';
import type { CardPosition, LayoutEngine } from './layout';
import {
  createSpring,
  isSpringAtRest,
  isSpringNear,
  snapSpring,
  stepSpring,
  type Spring,
} from './spring';

export interface CardElementMeta {
  /** Element that receives pointer capture while the card is dragged */
  el: HTMLElement;
  card: Card;
  col: number;
  index: number;
}

type GlowKind = 'accent' | 'target';

interface Step {
  /** Seconds to wait after the previous step started */
  delay: number;
  to: CardPosition;
  /** Added to the card's depth while it travels, so it passes over cards at rest */
  elevation: number;
}

/** Area in whole device pixels */
interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

function overlaps(a: Rect, b: Rect): boolean {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

/** Adds an area to a list of separate areas, fusing it with any it touches */
function addArea(areas: Rect[], added: Rect): void {
  let area = added;
  for (let i = areas.length - 1; i >= 0; i--) {
    const other = areas[i]!;
    if (!overlaps(area, other)) continue;
    area = {
      left: Math.min(area.left, other.left),
      top: Math.min(area.top, other.top),
      right: Math.max(area.right, other.right),
      bottom: Math.max(area.bottom, other.bottom),
    };
    areas.splice(i, 1);
    i = areas.length;
  }
  areas.push(area);
}

/** What a card looked like when last drawn, to find out which parts of the canvas are outdated */
interface DrawnCard {
  x: number;
  y: number;
  z: number;
  flip: number;
  lift: number;
  tilt: number;
  glow: number;
  visible: boolean;
  area: Rect;
}

interface CardSprite {
  id: number;
  suit: Suit;
  rank: Rank;
  x: Spring;
  y: Spring;
  /** 0 = face down, 1 = face up */
  flip: Spring;
  lift: Spring;
  tilt: Spring;
  glow: Spring;
  glowKind: GlowKind;
  /** Vertical distance to the lead card's centre: a dragged stack tilts as one piece */
  pivotY: number;
  goal: CardPosition;
  queue: Step[];
  waited: number;
  z: number;
  elevated: boolean;
  shake: number;
  dragging: boolean;
  drawn: DrawnCard | null;
}

interface DragState {
  ids: number[];
  baseX: number;
  baseY: number;
  dx: number;
  dy: number;
  /** How far each card still is from its place in the stack, e.g. when caught mid-flight */
  offsets: { x: Spring; y: Spring }[];
}

const TRAVEL_OMEGA = 19;
const FLIP_OMEGA = 20;
const LIFT_OMEGA = 26;
const TILT_OMEGA = 22;
const GLOW_OMEGA = 22;
const GATHER_OMEGA = 34;

const FLY = 1000;
const FLY_RUN = 2000;
const FLY_DRAG = 3000;

const DEAL_STAGGER = 0.017;
const STOCK_STAGGER = 0.045;
const LANDING_TIME = 0.26;
const RUN_STAGGER = 0.032;
const RUN_DURATION = RUN_STAGGER * 12;

const SHAKE_DURATION = 0.32;
const LIFT_SCALE = 0.045;
/** Longest time a single frame may advance, so a stall slows motion down instead of skipping it */
const MAX_FRAME = 1 / 20;
const SPRITE_REBUILD_DELAY = 140;
const WAITING_PILE = 99;

function samePlace(a: CardPosition, b: CardPosition): boolean {
  return (
    Math.abs(a.x - b.x) < 0.01 &&
    Math.abs(a.y - b.y) < 0.01 &&
    a.z === b.z &&
    a.faceUp === b.faceUp &&
    a.pile === b.pile
  );
}

/**
 * Draws every card on one canvas and owns all card motion.
 *
 * Each card has an on-screen position and a goal. Game events only ever change goals, so an
 * interrupted card always continues from exactly where it is. The frame loop stops as soon as
 * everything is at rest.
 */
export class CardAnimator {
  readonly sprites = new CardSprites();

  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private layout: LayoutEngine;
  private captureEl: HTMLElement;

  private cards = new Map<number, CardSprite>();
  private drawOrder: CardSprite[] = [];
  private meta = new Map<number, CardElementMeta>();
  private movable = new Set<number>();
  private drag: DragState | null = null;
  private dropTargetId: number | null = null;
  private needsFullDraw = true;
  private pileTop = new Map<number, number>();

  private frameId: number | null = null;
  private lastFrame = 0;
  private rebuildTimer: number | null = null;
  private onIdle: (() => void) | null = null;
  private reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  constructor(canvas: HTMLCanvasElement, layout: LayoutEngine, captureEl: HTMLElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.layout = layout;
    this.captureEl = captureEl;
  }

  getCardMeta(cardId: number): CardElementMeta | undefined {
    return this.meta.get(cardId);
  }

  isMovable(cardId: number): boolean {
    return this.movable.has(cardId);
  }

  /** Where the card is on screen right now. For a dragged card: where it was picked up. */
  getCurrentPosition(cardId: number): CardPosition | undefined {
    const c = this.cards.get(cardId);
    if (!c) return undefined;
    if (c.dragging && this.drag && this.drag.ids[0] === cardId) {
      return { ...c.goal, x: this.drag.baseX, y: this.drag.baseY };
    }
    return { ...c.goal, x: c.x.value, y: c.y.value, z: c.z };
  }

  /** Topmost card under a point given in board coordinates */
  hitTest(x: number, y: number): CardElementMeta | null {
    const { cardWidth, cardHeight } = this.layout.getMetrics();
    let best: CardSprite | null = null;
    for (const c of this.cards.values()) {
      if (x < c.x.value || x > c.x.value + cardWidth) continue;
      if (y < c.y.value || y > c.y.value + cardHeight) continue;
      if (!best || c.z > best.z) best = c;
    }
    return best ? (this.meta.get(best.id) ?? null) : null;
  }

  /** Runs `callback` once everything on the table has come to rest */
  whenIdle(callback: () => void): void {
    this.onIdle = callback;
    this.wake();
  }

  /** Creates the card sprites for a new deck, all resting at their final positions */
  mountDeck(state: GameState): void {
    this.cards.clear();
    this.drag = null;
    this.dropTargetId = null;
    this.onIdle = null;
    this.syncSize();

    const positions = this.layout.computeCardPositions(state);
    const all = [...state.tableau.flat(), ...state.stock.flat(), ...state.foundations.flat()];
    for (const card of all) {
      const pos = positions.get(card.id)!;
      this.cards.set(card.id, {
        id: card.id,
        suit: card.suit,
        rank: card.rank,
        x: createSpring(pos.x),
        y: createSpring(pos.y),
        flip: createSpring(pos.faceUp ? 1 : 0),
        lift: createSpring(0),
        tilt: createSpring(0),
        glow: createSpring(0),
        glowKind: 'accent',
        pivotY: 0,
        goal: pos,
        queue: [],
        waited: 0,
        z: pos.z,
        elevated: false,
        shake: 0,
        dragging: false,
        drawn: null,
      });
    }
    this.drawOrder = [...this.cards.values()];
    this.needsFullDraw = true;
    this.syncMeta(state);
    this.wake();
  }

  /** Moves cards to match `state`. Without an event the board was only resized or refreshed. */
  render(state: GameState, event: MoveEvent | null): void {
    this.syncMeta(state);
    const final = this.layout.computeCardPositions(state);

    if (this.reducedMotion.matches) {
      for (const [id, pos] of final) this.place(this.cards.get(id)!, pos);
    } else if (!event) {
      this.relayout(final);
    } else if (event.type === 'initialDeal') {
      this.startInitialDeal(state, final);
    } else {
      this.startMoves(state, event, final);
    }
    this.wake();
  }

  private startInitialDeal(state: GameState, final: Map<number, CardPosition>): void {
    const { stockPos } = this.layout.getMetrics();
    const total = state.tableau.reduce((n, col) => n + col.length, 0);
    const rows = Math.max(...state.tableau.map((col) => col.length));
    let order = 0;
    for (let row = 0; row < rows; row++) {
      for (const col of state.tableau) {
        const card = col[row];
        if (!card) continue;
        const sprite = this.cards.get(card.id)!;
        this.place(sprite, {
          x: stockPos.x,
          y: stockPos.y,
          z: 200 + total - order,
          visible: true,
          faceUp: false,
          pile: WAITING_PILE,
        });
        sprite.queue = [
          { delay: 0.12 + order * DEAL_STAGGER, to: final.get(card.id)!, elevation: FLY },
        ];
        order++;
      }
    }
  }

  private startMoves(
    state: GameState,
    event: Exclude<MoveEvent, { type: 'initialDeal' }>,
    final: Map<number, CardPosition>
  ): void {
    const plans = new Map<number, Step[]>();
    const plan = (id: number, delay: number, elevation: number) => {
      plans.set(id, [{ delay, to: final.get(id)!, elevation }]);
    };

    if (event.type === 'move') {
      for (const id of event.movedCardIds) plan(id, 0, FLY);
      if (event.flippedCardId !== null) plan(event.flippedCardId, 0.05, 0);
      if (event.completedRun) {
        this.planCompletedRun(state, event.completedRun, LANDING_TIME, plans, final);
      }
    } else if (event.type === 'deal') {
      event.dealtCardIds.forEach((id, i) => plan(id, i * STOCK_STAGGER, FLY));
      event.completedRuns.forEach((run, i) => {
        const landed = run.col * STOCK_STAGGER + LANDING_TIME;
        this.planCompletedRun(state, run, landed + i * RUN_DURATION, plans, final);
      });
    } else {
      for (const id of event.movedCardIds) plan(id, 0, FLY);
      for (const id of event.restoredRun?.cardIds ?? []) plan(id, 0, FLY);
    }

    for (const [id, pos] of final) {
      const card = this.cards.get(id)!;
      const steps = plans.get(id);
      const destination = card.queue.at(-1)?.to ?? card.goal;
      // Cards already on their way to the right place are left alone
      if (!steps && samePlace(destination, pos)) continue;
      card.queue = steps ?? [{ delay: 0, to: pos, elevation: 0 }];
      card.waited = 0;
    }
  }

  /**
   * The rules remove a finished run instantly. On screen the last cards first land in the
   * column, then the run is collected ace first, and only then is the card below turned over.
   */
  private planCompletedRun(
    state: GameState,
    run: CompletedRunInfo,
    startAt: number,
    plans: Map<number, Step[]>,
    final: Map<number, CardPosition>
  ): void {
    const remaining = state.tableau[run.col]!.map((c) =>
      c.id === run.flippedCardId ? { ...c, faceUp: false } : c
    );
    const landed = new Map<number, CardPosition>();
    this.layout.placeColumn([...remaining, ...run.cards], run.col, landed);

    const add = (id: number, leaveAt: number, elevation: number) => {
      const arrival = plans.get(id)?.[0];
      const arriveAt = arrival?.delay ?? 0;
      plans.set(id, [
        { delay: arriveAt, to: landed.get(id)!, elevation: arrival?.elevation ?? 0 },
        { delay: leaveAt - arriveAt, to: final.get(id)!, elevation },
      ]);
    };
    run.cards.forEach((c, i) => add(c.id, startAt + (12 - i) * RUN_STAGGER, FLY_RUN));
    for (const c of remaining) add(c.id, startAt + RUN_DURATION, 0);
  }

  /** Follows a new board size: resting cards jump with their slots, moving cards are redirected */
  private relayout(final: Map<number, CardPosition>): void {
    this.syncSize();
    const { stockPos } = this.layout.getMetrics();
    for (const [id, pos] of final) {
      const c = this.cards.get(id);
      if (!c) continue;
      const last = c.queue.at(-1);
      if (samePlace(last?.to ?? c.goal, pos)) continue;
      if (last) {
        const delay = c.queue.reduce((sum, step) => sum + step.delay, 0);
        c.queue = [{ ...last, delay, to: pos }];
        if (c.goal.pile === WAITING_PILE) {
          this.moveTo(c, stockPos.x, stockPos.y);
          c.goal = { ...c.goal, ...stockPos };
        }
      } else if (this.isParked(c) && c.goal.faceUp === pos.faceUp) {
        this.place(c, pos);
      } else {
        this.setGoal(c, pos, c.elevated ? FLY : 0);
      }
    }
  }

  private syncMeta(state: GameState): void {
    this.meta.clear();
    this.movable.clear();
    state.tableau.forEach((column, col) => {
      column.forEach((card, index) => {
        this.meta.set(card.id, { el: this.captureEl, card, col, index });
      });
      for (let i = column.length - 1; i >= 0 && isMovableStack(column, i); i--) {
        this.movable.add(column[i]!.id);
      }
    });
    for (const card of state.stock.flat()) {
      this.meta.set(card.id, { el: this.captureEl, card, col: -1, index: -1 });
    }
    for (const card of state.foundations.flat()) {
      this.meta.set(card.id, { el: this.captureEl, card, col: -2, index: -1 });
    }
  }

  private syncSize(): void {
    const m = this.layout.getMetrics();
    const width = Math.round(m.boardWidth * m.dpr);
    const height = Math.round(m.boardHeight * m.dpr);
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
      this.needsFullDraw = true;
      // Resizing clears the canvas; repaint now so no blank frame is ever shown
      this.draw();
      this.wake();
    }

    const cardW = Math.round(m.cardWidth * m.dpr);
    const cardH = Math.round(m.cardHeight * m.dpr);
    if (this.sprites.matches(cardW, cardH)) return;
    if (!this.sprites.isReady()) {
      this.sprites.build(cardW, cardH);
      return;
    }
    // While the window is being resized the old artwork is scaled; redraw it once that settles
    if (this.rebuildTimer !== null) window.clearTimeout(this.rebuildTimer);
    this.rebuildTimer = window.setTimeout(() => {
      this.rebuildTimer = null;
      const now = this.layout.getMetrics();
      this.sprites.build(Math.round(now.cardWidth * now.dpr), Math.round(now.cardHeight * now.dpr));
      this.needsFullDraw = true;
      this.wake();
    }, SPRITE_REBUILD_DELAY);
  }

  refreshTheme(): void {
    this.sprites.buildThemed();
    this.needsFullDraw = true;
    this.wake();
  }

  // ---- Direct manipulation -------------------------------------------------

  /** Records the drag offset; the next frame draws it. Safe to call for every pointer event. */
  setDragTransform(cardIds: number[], dx: number, dy: number, tiltDeg: number): void {
    if (!this.drag) this.drag = this.beginDrag(cardIds);
    this.drag.dx = dx;
    this.drag.dy = dy;
    for (const id of cardIds) {
      const c = this.cards.get(id);
      if (c) c.tilt.target = this.reducedMotion.matches ? 0 : (tiltDeg * Math.PI) / 180;
    }
    this.wake();
  }

  private beginDrag(ids: number[]): DragState {
    const lead = this.cards.get(ids[0]!)!;
    const leadGoal = lead.queue.at(-1)?.to ?? lead.goal;
    const baseX = lead.x.value;
    const baseY = lead.y.value;
    const offsets = ids.map((id, i) => {
      const c = this.cards.get(id)!;
      const goal = c.queue.at(-1)?.to ?? c.goal;
      const stackY = goal.y - leadGoal.y;
      const offset = {
        x: createSpring(c.x.value - baseX),
        y: createSpring(c.y.value - baseY),
      };
      offset.x.target = 0;
      offset.y.target = stackY;
      c.goal = goal;
      c.queue = [];
      c.x.target = goal.x;
      c.y.target = goal.y;
      c.flip.target = goal.faceUp ? 1 : 0;
      c.pivotY = -stackY;
      c.dragging = true;
      c.elevated = true;
      c.shake = 0;
      c.z = FLY_DRAG + i;
      c.lift.target = 1;
      return offset;
    });
    return { ids, baseX, baseY, dx: 0, dy: 0, offsets };
  }

  private endDrag(): void {
    if (!this.drag) return;
    for (const id of this.drag.ids) {
      const c = this.cards.get(id);
      if (!c) continue;
      c.dragging = false;
      c.lift.target = 0;
      c.tilt.target = 0;
      c.x.velocity = 0;
      c.y.velocity = 0;
      c.z = FLY + c.goal.z;
    }
    this.drag = null;
    this.wake();
  }

  /** Lets go of a dragged stack where it is; the following render sends it to its new column */
  commitDragOffset(_cardIds: number[], dx: number, dy: number): void {
    if (this.drag) {
      this.drag.dx = dx;
      this.drag.dy = dy;
      this.followPointer(0);
    }
    this.endDrag();
  }

  /** Lets go of a dragged stack and returns it to the column it came from */
  snapBack(cardIds: number[]): void {
    this.endDrag();
    if (this.reducedMotion.matches) {
      for (const id of cardIds) {
        const c = this.cards.get(id);
        if (c) this.place(c, c.goal);
      }
    }
    this.wake();
  }

  shakeCard(cardId: number): void {
    const c = this.cards.get(cardId);
    if (!c || this.reducedMotion.matches) return;
    c.shake = SHAKE_DURATION;
    this.wake();
  }

  setDropTargetCard(cardId: number | null): void {
    if (this.dropTargetId === cardId) return;
    if (this.dropTargetId !== null) this.setGlow(this.dropTargetId, null);
    if (cardId !== null) this.setGlow(cardId, 'accent');
    this.dropTargetId = cardId;
  }

  showHint(sourceIds: number[], targetId: number | null): void {
    for (const id of sourceIds) this.setGlow(id, 'accent');
    if (targetId !== null) this.setGlow(targetId, 'target');
  }

  clearHint(): void {
    for (const c of this.cards.values()) {
      if (c.id !== this.dropTargetId) this.setGlow(c.id, null);
    }
  }

  private setGlow(cardId: number, kind: GlowKind | null): void {
    const c = this.cards.get(cardId);
    if (!c) return;
    const target = kind ? 1 : 0;
    if (c.glow.target === target && (!kind || c.glowKind === kind)) return;
    if (kind) c.glowKind = kind;
    c.glow.target = target;
    this.wake();
  }

  // ---- Motion --------------------------------------------------------------

  private setGoal(c: CardSprite, goal: CardPosition, elevation: number): void {
    c.goal = goal;
    c.x.target = goal.x;
    c.y.target = goal.y;
    c.flip.target = goal.faceUp ? 1 : 0;
    c.elevated = elevation > 0;
    c.z = elevation + goal.z;
  }

  private moveTo(c: CardSprite, x: number, y: number): void {
    snapSpring(c.x, x);
    snapSpring(c.y, y);
  }

  private place(c: CardSprite, pos: CardPosition): void {
    this.setGoal(c, pos, 0);
    this.moveTo(c, pos.x, pos.y);
    snapSpring(c.flip, pos.faceUp ? 1 : 0);
    c.queue = [];
    c.waited = 0;
  }

  /** The card is not travelling (it may still be waiting for its next step) */
  private isParked(c: CardSprite): boolean {
    return (
      !c.dragging &&
      !c.elevated &&
      isSpringAtRest(c.x, 0.04, 2) &&
      isSpringAtRest(c.y, 0.04, 2) &&
      isSpringNear(c.flip, 0.002)
    );
  }

  private followPointer(dt: number): void {
    const drag = this.drag;
    if (!drag) return;
    drag.ids.forEach((id, i) => {
      const c = this.cards.get(id)!;
      const offset = drag.offsets[i]!;
      stepSpring(offset.x, GATHER_OMEGA, dt);
      stepSpring(offset.y, GATHER_OMEGA, dt);
      c.x.value = drag.baseX + drag.dx + offset.x.value;
      c.y.value = drag.baseY + drag.dy + offset.y.value;
      // Straighten up again when the pointer rests
      c.tilt.target *= Math.exp(-9 * dt);
    });
  }

  private travel(c: CardSprite, dt: number): void {
    stepSpring(c.x, TRAVEL_OMEGA, dt);
    stepSpring(c.y, TRAVEL_OMEGA, dt);
    stepSpring(c.flip, FLIP_OMEGA, dt);
  }

  /** Advances one card and reports whether it still has something to do */
  private stepCard(c: CardSprite, dt: number): boolean {
    let remaining = dt;
    while (c.queue.length > 0) {
      const next = c.queue[0]!;
      const wait = next.delay - c.waited;
      if (wait > remaining) {
        c.waited += remaining;
        break;
      }
      // Start exactly on time even when that moment falls between two frames
      if (wait > 0) {
        if (!c.dragging) this.travel(c, wait);
        remaining -= wait;
      }
      c.queue.shift();
      c.waited = 0;
      this.setGoal(c, next.to, next.elevation);
    }
    if (c.dragging) stepSpring(c.flip, FLIP_OMEGA, remaining);
    else this.travel(c, remaining);

    stepSpring(c.lift, LIFT_OMEGA, dt);
    stepSpring(c.tilt, TILT_OMEGA, dt);
    stepSpring(c.glow, GLOW_OMEGA, dt);
    c.shake = Math.max(0, c.shake - dt);

    if (c.elevated && !c.dragging && isSpringNear(c.x, 1) && isSpringNear(c.y, 1)) {
      c.elevated = false;
      c.z = c.goal.z;
    }

    const parked = this.isParked(c);
    if (parked) {
      this.moveTo(c, c.goal.x, c.goal.y);
      snapSpring(c.flip, c.flip.target);
    }
    const settled =
      isSpringAtRest(c.lift, 0.004, 0.05) &&
      isSpringAtRest(c.tilt, 0.0005, 0.005) &&
      isSpringAtRest(c.glow, 0.01, 0.1);
    if (settled) {
      snapSpring(c.lift, c.lift.target);
      snapSpring(c.tilt, c.tilt.target);
      snapSpring(c.glow, c.glow.target);
    }
    // A drag held still needs no frames: the next pointer event wakes the loop again
    const moving = c.dragging ? !isSpringNear(c.flip, 0.002) : !parked;
    return moving || !settled || c.queue.length > 0 || c.shake > 0;
  }

  private wake(): void {
    if (this.frameId !== null) return;
    this.lastFrame = 0;
    this.frameId = requestAnimationFrame(this.tick);
  }

  private tick = (now: number): void => {
    const dt = this.lastFrame === 0 ? 1 / 120 : Math.min(MAX_FRAME, (now - this.lastFrame) / 1000);
    this.lastFrame = now;

    this.followPointer(dt);
    let busy = false;
    for (const c of this.cards.values()) {
      if (this.stepCard(c, dt)) busy = true;
    }
    if (this.drag?.offsets.some((o) => !isSpringNear(o.x, 0.05) || !isSpringNear(o.y, 0.05))) {
      busy = true;
    }
    this.draw();

    if (busy) {
      this.frameId = requestAnimationFrame(this.tick);
      return;
    }
    this.frameId = null;
    const callback = this.onIdle;
    this.onIdle = null;
    callback?.();
  };

  // ---- Drawing -------------------------------------------------------------

  /** Repaints only the areas where a card changed since the previous frame */
  private draw(): void {
    const { ctx } = this;
    const m = this.layout.getMetrics();
    const w = Math.round(m.cardWidth * m.dpr);
    const h = Math.round(m.cardHeight * m.dpr);

    this.drawOrder.sort((a, b) => a.z - b.z);

    // In the stock and foundations only the top resting card can be seen. Skipping the rest
    // also keeps a dozen identical shadows from adding up to a black edge.
    this.pileTop.clear();
    for (const c of this.drawOrder) {
      if (c.goal.pile > 0 && this.isParked(c)) this.pileTop.set(c.goal.pile, c.id);
    }

    const outdated: Rect[] = [];
    for (const c of this.drawOrder) {
      const visible =
        c.goal.pile === 0 || this.pileTop.get(c.goal.pile) === c.id || !this.isParked(c);
      const x = c.x.value + this.shakeOffset(c);
      const y = c.y.value;
      const old = c.drawn;
      if (
        old &&
        old.x === x &&
        old.y === y &&
        old.z === c.z &&
        old.flip === c.flip.value &&
        old.lift === c.lift.value &&
        old.tilt === c.tilt.value &&
        old.glow === c.glow.value &&
        old.visible === visible
      ) {
        continue;
      }
      const area = this.paintedArea(c, x * m.dpr, y * m.dpr, w, h);
      if (old?.visible) addArea(outdated, old.area);
      if (visible) addArea(outdated, area);
      c.drawn = {
        x,
        y,
        z: c.z,
        flip: c.flip.value,
        lift: c.lift.value,
        tilt: c.tilt.value,
        glow: c.glow.value,
        visible,
        area,
      };
    }

    const { width, height } = this.canvas;
    const areas = this.needsFullDraw
      ? [{ left: 0, top: 0, right: width, bottom: height }]
      : outdated;
    this.needsFullDraw = false;

    for (const area of areas) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.beginPath();
      ctx.rect(area.left, area.top, area.right - area.left, area.bottom - area.top);
      ctx.clip();
      ctx.clearRect(area.left, area.top, area.right - area.left, area.bottom - area.top);
      for (const c of this.drawOrder) {
        if (c.drawn!.visible && overlaps(c.drawn!.area, area)) this.drawCard(c, w, h, m.dpr);
      }
      ctx.restore();
    }
  }

  /** Everything the card may touch, including its shadow, glow, tilt and enlargement */
  private paintedArea(c: CardSprite, x: number, y: number, w: number, h: number): Rect {
    const lifted = c.lift.value > 0 || c.tilt.value !== 0;
    let margin = w * (c.glow.value > 0 ? 0.19 : 0.13);
    if (lifted) {
      const reach = Math.abs(c.pivotY) * this.layout.getMetrics().dpr + h;
      margin = w * 0.52 + reach * (LIFT_SCALE + Math.abs(Math.sin(c.tilt.value)));
    }
    return {
      left: Math.floor(x - margin),
      top: Math.floor(y - margin),
      right: Math.ceil(x + w + margin),
      bottom: Math.ceil(y + h + margin),
    };
  }

  private shakeOffset(c: CardSprite): number {
    if (c.shake <= 0) return 0;
    const progress = 1 - c.shake / SHAKE_DURATION;
    return Math.sin(progress * Math.PI * 5) * (1 - progress) * 7;
  }

  private drawCard(c: CardSprite, w: number, h: number, dpr: number): void {
    const { ctx, sprites } = this;
    const cx = (c.x.value + this.shakeOffset(c)) * dpr + w / 2;
    const cy = c.y.value * dpr + h / 2;
    const turn = Math.cos(c.flip.value * Math.PI);
    const width = Math.max(0.02, Math.abs(turn));

    if (c.tilt.value === 0 && c.lift.value === 0) {
      ctx.setTransform(width, 0, 0, 1, cx, cy);
    } else {
      const scale = 1 + LIFT_SCALE * c.lift.value;
      const pivot = c.pivotY * dpr;
      const cos = Math.cos(c.tilt.value) * scale;
      const sin = Math.sin(c.tilt.value) * scale;
      ctx.setTransform(
        cos * width,
        sin * width,
        -sin,
        cos,
        cx + sin * pivot,
        cy + pivot - cos * pivot
      );
    }

    sprites.drawShadow(ctx, w, h);
    if (c.lift.value > 0.01) {
      ctx.globalAlpha = Math.min(1, c.lift.value);
      sprites.drawLiftShadow(ctx, w, h);
      ctx.globalAlpha = 1;
    }
    if (turn < 0) sprites.drawFace(ctx, c.suit, c.rank, w, h);
    else sprites.drawBack(ctx, w, h);
    if (c.glow.value > 0.01) {
      ctx.globalAlpha = Math.min(1, c.glow.value);
      sprites.drawGlow(ctx, c.glowKind, w, h);
      ctx.globalAlpha = 1;
    }
  }
}
