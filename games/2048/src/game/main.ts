import { maxValue, type Dir } from './engine/board';
import { Game } from './engine/game';
import { levelOf } from './render/palette';
import { Renderer } from './render/renderer';
import { FONT } from './render/sprites';
import * as storage from './storage';
import { canVibrate, vibrateMerge, vibrateWin } from './ui/haptics';
import { SwipeTracker, keyToDir } from './ui/input';
import { Screens, type Action, type DialogName } from './ui/screens';
import { Sound } from './ui/sound';

const MAX_FRAME_MS = 50;
const SAVE_DELAY_MS = 250;
const WIN_DIALOG_MS = 1500;
const LOSE_DIALOG_MS = 2100;
/** Ubin rekor di bawah ini terlalu sering tercapai untuk dirayakan. */
const RECORD_FROM = 128;
const IDLE_MS = 10_000;
const IDLE_FRAME_MS = 30;

const hapticsAvailable = canVibrate();
const prefs = storage.loadPrefs();
const best = storage.loadBest();
const sound = new Sound();
sound.enabled = prefs.sound;

let game = new Game(storage.loadGame());
let dialogTimer = 0;
let saveTimer = 0;
let lastInput = performance.now();

const renderer = new Renderer(
  document.getElementById('canvas') as HTMLCanvasElement,
  document.getElementById('stage')!,
);
renderer.onMerge = (value, order) => {
  sound.merge(levelOf(value), order);
  if (hapticsAvailable && prefs.haptics) vibrateMerge(value);
};

const screens = new Screens({ dialog: onDialog, undo, newGame, toggle }, hapticsAvailable);

function save(): void {
  clearTimeout(saveTimer);
  saveTimer = 0;
  storage.saveGame(game);
  storage.saveBest(best);
}

function changed(dir: Dir | null): void {
  if (game.score > best.score) best.score = game.score;
  screens.update(game, best.score);
  screens.announce(game, dir);
  // Penyimpanan dikerjakan di luar animasi langkah.
  if (!saveTimer) saveTimer = window.setTimeout(save, SAVE_DELAY_MS);
}

function openLater(name: DialogName, ms: number): void {
  clearTimeout(dialogTimer);
  dialogTimer = window.setTimeout(() => screens.open(name, game), ms);
}

function play(dir: Dir): void {
  if (game.status !== 'playing') return;
  const step = game.play(dir);
  if (!step) {
    renderer.blocked(dir);
    sound.blocked();
    return;
  }
  renderer.step(game.grid, dir, step);
  sound.slide();

  const top = maxValue(game.grid);
  const record = top > best.tile;
  if (record) best.tile = top;
  // Diperluas karena play() bisa mengubah status.
  const status = game.status as Game['status'];
  if (status === 'won') {
    renderer.celebrate(true);
    sound.win();
    if (hapticsAvailable && prefs.haptics) vibrateWin();
    openLater('win', WIN_DIALOG_MS);
  } else if (record && top >= RECORD_FROM) {
    renderer.celebrate(false);
  }
  if (status === 'lost') {
    renderer.lose();
    sound.lose();
    openLater('lose', LOSE_DIALOG_MS);
  }
  changed(dir);
}

function undo(): void {
  const before = game.undo();
  if (!before) return;
  clearTimeout(dialogTimer);
  renderer.undo(before);
  sound.undo();
  changed(null);
}

function restart(): void {
  clearTimeout(dialogTimer);
  game = new Game();
  renderer.reset(game.grid);
  changed(null);
}

function newGame(): void {
  if (game.status !== 'lost' && game.history.length > 0) screens.open('confirm', game);
  else restart();
}

function onDialog(action: Action): void {
  if (action === 'restart') restart();
  else if (action === 'undo') undo();
  else if (action === 'continue') {
    game.keepGoing();
    if (game.status === 'lost') {
      renderer.lose();
      openLater('lose', LOSE_DIALOG_MS);
    }
    changed(null);
  } else if (game.status === 'won') openLater('win', 0); // Batal dari konfirmasi saat layar menang tertunda.
}

function toggle(pref: keyof storage.Prefs): void {
  prefs[pref] = !prefs[pref];
  sound.enabled = prefs.sound;
  sound.unlock();
  if (pref === 'sound') sound.merge(3, 0);
  else if (prefs.haptics) vibrateMerge(512);
  screens.prefs(prefs);
  storage.savePrefs(prefs);
}

addEventListener('keydown', (e) => {
  lastInput = performance.now();
  sound.unlock();
  if (screens.dialogOpen || e.altKey) return;
  if (e.ctrlKey || e.metaKey) {
    if (e.code === 'KeyZ' && !e.shiftKey) {
      e.preventDefault();
      undo();
    }
    return;
  }
  const dir = keyToDir(e.code);
  if (dir !== null) {
    e.preventDefault();
    if (!e.repeat) play(dir);
  } else if (e.code === 'KeyU') undo();
  else if (e.repeat) return;
  else if (e.code === 'KeyN') newGame();
  else if (e.code === 'KeyM') toggle('sound');
});

const swipe = new SwipeTracker();
let pointer: number | null = null;
addEventListener('pointerdown', (e) => {
  lastInput = performance.now();
  sound.unlock();
  if (!e.isPrimary || screens.dialogOpen || (e.target as Element).closest('button, a')) return;
  pointer = e.pointerId;
  swipe.start(e.clientX, e.clientY);
});
addEventListener('pointermove', (e) => {
  if (e.pointerId !== pointer) return;
  const dir = swipe.move(e.clientX, e.clientY);
  if (dir !== null) play(dir);
});
const release = (e: PointerEvent) => {
  if (e.pointerId === pointer) pointer = null;
  // iOS baru mengizinkan suara saat jari diangkat.
  sound.unlock();
};
addEventListener('pointerup', release);
addEventListener('pointercancel', release);

const saveNow = () => {
  if (saveTimer) save();
};
document.addEventListener('visibilitychange', () => {
  if (document.hidden) saveNow();
});
addEventListener('pagehide', saveNow);

let last = performance.now();
let onFrame: ((frameMs: number, workMs: number) => void) | null = null;

function frame(now: number): void {
  requestAnimationFrame(frame);
  const elapsed = Math.max(0, now - last);
  const idle = now - lastInput > IDLE_MS && !renderer.busy;
  // Tanpa input, hanya latar yang bergerak: 30 FPS cukup dan lebih hemat baterai.
  if (idle && elapsed < IDLE_FRAME_MS) return;
  last = now;
  const begin = onFrame ? performance.now() : 0;
  if (!idle) renderer.measure(elapsed);
  renderer.render(Math.min(elapsed, MAX_FRAME_MS));
  onFrame?.(elapsed, performance.now() - begin);
}

// ?debug menampilkan FPS dan membuka state untuk pengujian.
if (new URLSearchParams(location.search).has('debug')) {
  const meter = document.createElement('output');
  meter.className = 'fps';
  document.body.append(meter);
  let frames = 0;
  let total = 0;
  let work = 0;
  let worst = 0;
  onFrame = (frameMs, workMs) => {
    frames++;
    total += frameMs;
    work += workMs;
    worst = Math.max(worst, frameMs);
    if (total < 500) return;
    meter.textContent = `${Math.round((frames * 1000) / total)} FPS, terlama ${worst.toFixed(0)} ms, kerja ${(work / frames).toFixed(1)} ms, kualitas ${3 - renderer.quality.level}/3`;
    frames = total = work = worst = 0;
  };
  Object.assign(window, {
    __2048: {
      get game() { return game; },
      renderer,
      play,
      /** Memasang papan dari 16 angka. */
      load(cells: number[], score = 0) {
        clearTimeout(dialogTimer);
        game = new Game({
          grid: cells.map((value, i) => (value ? { id: i + 1, value } : null)), score, continued: false, history: [],
        });
        renderer.reset(game.grid);
        changed(null);
      },
      watch(callback: typeof onFrame) { onFrame = callback; },
    },
  });
}

best.score = Math.max(best.score, game.score);
screens.prefs(prefs);
screens.update(game, best.score);
renderer.reset(game.grid);
if (game.status === 'lost') renderer.lose();
if (game.status !== 'playing') openLater(game.status === 'won' ? 'win' : 'lose', 900);
void document.fonts.load(`800 40px ${FONT}`).then(() => renderer.rebuild());
requestAnimationFrame(frame);
