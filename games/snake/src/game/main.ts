import { autopilot } from './engine/autopilot';
import { getDifficulty } from './engine/difficulty';
import { Game } from './engine/game';
import type { DifficultyId } from './engine/types';
import { Renderer } from './render/renderer';
import { SwipeTracker, keyToDir } from './ui/input';
import { Screens } from './ui/screens';

type State = 'menu' | 'playing' | 'paused' | 'ending' | 'gameover';

const COUNTDOWN_MS = 1200;
const ENDING_MS = 1300;
const MAX_FRAME_MS = 100;

const renderer = new Renderer(document.getElementById('board') as HTMLCanvasElement);
let state: State = 'menu';
let game = demoGame();
let countdown = 0;
let ending = 0;

/** Di belakang menu, seekor ular bermain sendiri. */
function demoGame(): Game {
  const demo = new Game(getDifficulty('mudah'));
  demo.onBeforeStep = () => autopilot(demo);
  return demo;
}

const screens = new Screens({ start, pause, resume, restart: () => start(game.difficulty.id), menu: openMenu });

function start(id: DifficultyId): void {
  game = new Game(getDifficulty(id));
  renderer.reset();
  screens.begin(game);
  play();
}

function play(): void {
  state = 'playing';
  countdown = COUNTDOWN_MS;
  screens.show(null);
}

function pause(): void {
  if (state !== 'playing') return;
  state = 'paused';
  screens.show('pause');
}

function resume(): void {
  if (state === 'paused') play();
}

function openMenu(): void {
  state = 'menu';
  game = demoGame();
  countdown = 0;
  renderer.reset();
  screens.show('menu');
}

function update(ms: number): void {
  if (state === 'playing' && countdown > 0) {
    countdown -= ms;
    return;
  }
  if (state === 'playing' || state === 'menu') game.advance(ms);
  for (const event of game.drainEvents()) renderer.handle(event);

  if (state === 'playing') {
    screens.update(game);
    if (game.status !== 'playing') {
      state = 'ending';
      ending = ENDING_MS;
    }
  } else if (state === 'ending') {
    ending -= ms;
    if (ending <= 0) {
      state = 'gameover';
      screens.gameOver(game);
    }
  } else if (state === 'menu' && game.status !== 'playing') {
    ending += ms;
    if (ending > ENDING_MS) {
      ending = 0;
      game = demoGame();
      renderer.reset();
    }
  }
}

let last = performance.now();
let onFrame: ((frameMs: number, workMs: number) => void) | null = null;

function frame(now: number): void {
  const elapsed = Math.max(0, now - last);
  last = now;
  const begin = onFrame ? performance.now() : 0;
  renderer.measure(elapsed);
  const ms = Math.min(elapsed, MAX_FRAME_MS);
  update(ms);
  const moving = (state === 'playing' && countdown <= 0) || state === 'menu';
  renderer.render(game, ms, moving, state === 'playing' ? countdown : 0);
  onFrame?.(elapsed, performance.now() - begin);
  requestAnimationFrame(frame);
}

addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (state === 'menu') {
    const card = document.querySelectorAll<HTMLButtonElement>('[data-difficulty]')[Number(e.key) - 1];
    card?.click();
    return;
  }
  const isPauseKey = e.code === 'Space' || e.code === 'KeyP' || e.code === 'Escape';
  if (state === 'playing') {
    const dir = keyToDir(e.code);
    if (dir !== null) {
      e.preventDefault();
      if (!e.repeat) game.turn(dir);
    } else if (isPauseKey) {
      e.preventDefault();
      if (!e.repeat) pause();
    }
  } else if (state === 'paused' && isPauseKey) {
    // Spasi pada tombol "Menu" tetap menekan tombol itu.
    if (e.code === 'Space' && (e.target as HTMLElement).matches?.('[data-menu]')) return;
    e.preventDefault();
    if (!e.repeat) resume();
  }
});

const swipe = new SwipeTracker();
let pointer: number | null = null;
addEventListener('pointerdown', (e) => {
  if (!e.isPrimary) return;
  pointer = e.pointerId;
  swipe.start(e.clientX, e.clientY);
});
addEventListener('pointermove', (e) => {
  if (e.pointerId !== pointer || state !== 'playing') return;
  const dir = swipe.move(e.clientX, e.clientY);
  if (dir !== null) game.turn(dir);
});
const release = (e: PointerEvent) => {
  if (e.pointerId === pointer) pointer = null;
};
addEventListener('pointerup', release);
addEventListener('pointercancel', release);

document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause();
});
addEventListener('blur', pause);

// ?debug menampilkan FPS dan membuka state untuk pengujian.
if (new URLSearchParams(location.search).has('debug')) {
  const meter = document.createElement('output');
  meter.className = 'fps';
  document.body.append(meter);
  let frames = 0;
  let total = 0;
  let work = 0;
  onFrame = (frameMs, workMs) => {
    frames++;
    total += frameMs;
    work += workMs;
    if (total < 500) return;
    meter.textContent = `${Math.round((frames * 1000) / total)} FPS, ${(work / frames).toFixed(1)} ms, kualitas ${3 - renderer.quality.level}/3`;
    frames = total = work = 0;
  };
  Object.assign(window, {
    __ular: { get game() { return game; }, get state() { return state; }, renderer, autopilot },
  });
}

screens.show('menu');
requestAnimationFrame(frame);
