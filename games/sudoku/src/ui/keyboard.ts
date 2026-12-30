import type { GameStore } from '../state/gameStore';

export function attachKeyboardControls(store: GameStore): () => void {
  const onKeyDown = (e: KeyboardEvent): void => {
    if (document.querySelector('dialog[open]')) {
      return;
    }

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      store.undo();
      return;
    }

    if (e.ctrlKey || e.metaKey || e.altKey) {
      return;
    }

    switch (e.key) {
      case 'ArrowUp':
      case 'w':
      case 'W':
        e.preventDefault();
        store.moveSelection(-1, 0);
        return;
      case 'ArrowDown':
      case 's':
      case 'S':
        e.preventDefault();
        store.moveSelection(1, 0);
        return;
      case 'ArrowLeft':
      case 'a':
      case 'A':
        e.preventDefault();
        store.moveSelection(0, -1);
        return;
      case 'ArrowRight':
      case 'd':
      case 'D':
        e.preventDefault();
        store.moveSelection(0, 1);
        return;
      case 'n':
      case 'N':
      case ' ':
        e.preventDefault();
        store.toggleNotesMode();
        return;
      case 'Backspace':
      case 'Delete':
        e.preventDefault();
        store.eraseCell();
        return;
      default:
        if (/^[1-9]$/.test(e.key)) {
          e.preventDefault();
          store.inputNumber(Number(e.key));
        }
    }
  };

  window.addEventListener('keydown', onKeyDown);
  return () => {
    window.removeEventListener('keydown', onKeyDown);
  };
}
