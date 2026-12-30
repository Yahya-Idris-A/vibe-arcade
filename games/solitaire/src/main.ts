import { GameController } from './engine/gameController';
import type { GameConfig } from './engine/types';
import { createDeal } from './engine/winnableGenerator';
import { flushSession, loadSession, recordGamePlayed, scheduleSessionSave } from './storage';
import { BoardView } from './ui/boardView';

const DEFAULT_CONFIG: GameConfig = {
  suitMode: 1,
  dealMode: 'winnable',
  difficulty: 'medium',
};

function bootstrap(): void {
  const existingSession = loadSession();
  const initialState = existingSession
    ? existingSession.state
    : createDeal(DEFAULT_CONFIG, Math.floor(Math.random() * 1_000_000_000));

  if (!existingSession) {
    recordGamePlayed(initialState.config.suitMode);
  }

  let boardView: BoardView;

  const controller = new GameController(
    initialState,
    existingSession?.elapsedSeconds ?? 0,
    (seconds) => {
      boardView?.updateTimerDisplay(seconds);
      scheduleSessionSave(() => ({
        state: controller.getState(),
        elapsedSeconds: controller.getElapsedSeconds(),
      }));
    }
  );

  boardView = new BoardView(controller);

  if (import.meta.env.DEV) {
    Object.assign(window, { __solitaire: { controller, boardView } });
  }

  window.addEventListener('pagehide', flushSession);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushSession();
  });

  window.addEventListener('keydown', (e) => {
    const activeDialog = document.querySelector('dialog[open]');
    if (activeDialog) return;

    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
      return;
    }

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      controller.undo();
      return;
    }

    switch (e.key.toLowerCase()) {
      case 'u':
        controller.undo();
        break;
      case 'h':
        boardView.showHint();
        break;
      case 'd':
      case ' ':
        e.preventDefault();
        boardView.triggerDeal();
        break;
      case 'n':
        boardView.openNewGameModal();
        break;
    }
  });
}

bootstrap();
