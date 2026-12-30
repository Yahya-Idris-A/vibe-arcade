import { GameStore } from './state/gameStore';
import { createBoardRenderer } from './ui/boardRenderer';
import { createControlsRenderer } from './ui/controlsRenderer';
import { attachKeyboardControls } from './ui/keyboard';
import { createModalRenderer } from './ui/modalRenderer';

const boardEl = document.getElementById('sudoku-board');
if (!boardEl) {
  throw new Error('Elemen #sudoku-board tidak ditemukan.');
}

const store = new GameStore();
const renderBoard = createBoardRenderer(boardEl, store);
const modalController = createModalRenderer(store);
const renderControls = createControlsRenderer(
  store,
  modalController.requestNewGame,
);

function renderAll(): void {
  const state = store.getState();
  renderBoard(state);
  renderControls(state);
  modalController.render(state);
}

store.subscribe(renderAll);
attachKeyboardControls(store);
renderAll();

window.setInterval(() => {
  store.tickTimer();
}, 1000);
