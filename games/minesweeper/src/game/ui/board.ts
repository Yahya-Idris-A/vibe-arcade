import { Gestures, type GestureActions } from './gestures';

export interface BoardActions extends GestureActions {
  /** Klik kanan. */
  flag(x: number, y: number): void;
  hover(x: number, y: number): void;
  leave(): void;
  step(dx: number, dy: number): void;
  openCursor(): void;
  flagCursor(): void;
  blur(): void;
}

const STEPS: Record<string, readonly [number, number]> = {
  ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
};

/** Menghubungkan sentuhan, mouse, dan keyboard di papan dengan aksinya. Koordinat dihitung dari pojok papan. */
export function listen(root: HTMLElement, actions: BoardActions): void {
  const gestures = new Gestures(actions);
  const at = (e: MouseEvent) => {
    const rect = root.getBoundingClientRect();
    return [e.clientX - rect.left, e.clientY - rect.top] as const;
  };

  root.addEventListener('pointerdown', (e) => {
    const [x, y] = at(e);
    const touch = e.pointerType !== 'mouse';
    if (!touch && (e.button === 2 || (e.button === 0 && e.ctrlKey))) actions.flag(x, y);
    else if (touch || e.button === 0) {
      root.setPointerCapture(e.pointerId);
      gestures.down(e.pointerId, x, y, touch);
    }
  });
  root.addEventListener('pointermove', (e) => {
    const [x, y] = at(e);
    gestures.move(e.pointerId, x, y, e.timeStamp);
    if (e.pointerType === 'mouse') actions.hover(x, y);
  });
  root.addEventListener('pointerup', (e) => gestures.up(e.pointerId, e.timeStamp));
  root.addEventListener('pointercancel', (e) => gestures.cancel(e.pointerId));
  root.addEventListener('pointerleave', () => actions.leave());
  // Tanpa ini, klik susulan dari ketukan bisa mengenai tombol dialog yang baru terbuka di bawah jari.
  root.addEventListener('touchend', (e) => e.cancelable && e.preventDefault(), { passive: false });
  root.addEventListener('contextmenu', (e) => e.preventDefault());
  root.addEventListener('wheel', (e) => {
    e.preventDefault();
    const [x, y] = at(e);
    const lines = e.deltaMode === WheelEvent.DOM_DELTA_LINE ? 30 : 1;
    // Cubitan di trackpad datang sebagai roda dengan ctrlKey dan nilainya jauh lebih kecil.
    actions.zoom(x, y, Math.exp(-e.deltaY * lines * (e.ctrlKey ? 0.01 : 0.0018)));
  }, { passive: false });

  root.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const step = STEPS[e.key];
    if (step) actions.step(...step);
    else if (e.key === 'Enter' || e.key === ' ') {
      if (!e.repeat) actions.openCursor();
    } else if (e.code === 'KeyF') {
      if (!e.repeat) actions.flagCursor();
    } else return;
    e.preventDefault();
  });
  root.addEventListener('blur', () => actions.blur());
}
