import { Game, newGame } from './engine/game';
import type { Level } from './engine/mines';
import { FramePacer } from './render/quality';
import { Renderer } from './render/renderer';
import * as storage from './storage';
import { listen } from './ui/board';
import { canVibrate, vibrateFlag, vibrateLose, vibrateWin } from './ui/haptics';
import { Screens } from './ui/screens';
import { Sound } from './ui/sound';

const MAX_FRAME_MS = 50;
const RESULT_MS = { won: 3000, lost: 2300, still: 900 };
const CLOCK_MS = 200;
/** Petak yang lebih kecil dari ini terlalu kecil untuk jari: ketukan mendekat dulu. */
const TOUCH_MIN = 24;

const prefs = storage.loadPrefs();
const records = storage.loadRecords();
const hapticsAvailable = canVibrate();
const sound = new Sound();
sound.enabled = prefs.sound;

const saved = storage.loadGame();
let game = saved ? new Game(saved) : newGame(prefs.level);
let isRecord = false;
let cursor = -1;
let resultTimer = 0;

const stage = document.getElementById('board')!;
const renderer = new Renderer(document.getElementById('canvas') as HTMLCanvasElement);
const { camera } = renderer;
const screens = new Screens({ start, again: () => start(game.level), toggle, whole: () => renderer.toggleWhole() }, hapticsAvailable);
renderer.onView = () => screens.view(camera.scrolls, camera.whole);

function changed(): void {
  screens.update(game, records);
  storage.saveGame(game);
}

function start(level: Level): void {
  clearTimeout(resultTimer);
  game = newGame(level);
  isRecord = false;
  cursor = -1;
  prefs.level = level;
  storage.savePrefs(prefs);
  screens.resetMode();
  renderer.setCursor(-1);
  renderer.show(game, true);
  sound.unlock();
  changed();
  const { cols, rows, mines } = game.board;
  screens.announce(`Permainan baru, ${cols} kolom, ${rows} baris, ${mines} ranjau.`);
}

function open(index: number): void {
  if (index < 0) return;
  sound.unlock();
  if (game.finished) {
    // Setelah melihat papan, sentuhan memunculkan hasilnya lagi. Selama animasi akhir, sentuhan diabaikan.
    if (resultTimer === 0) screens.showResult(game, records, isRecord);
    return;
  }
  if (game.flag[index]) renderer.refuse(index);
  const opened = game.openCell(index);
  if (opened.length === 0) return;
  if (game.status === 'lost') {
    renderer.lose(game);
    sound.lose();
    if (hapticsAvailable && prefs.haptics) vibrateLose();
    screens.announce('Kena ranjau. Permainan selesai.');
    finish(RESULT_MS.lost);
  } else {
    renderer.open(opened);
    sound.open(opened.length);
    if (game.status === 'won') {
      isRecord = storage.saveRecord(records, game.level, game.ms);
      renderer.win(game, index);
      sound.win();
      if (hapticsAvailable && prefs.haptics) setTimeout(vibrateWin, 600);
      screens.announce('Menang. Semua petak aman terbuka.');
      finish(RESULT_MS.won);
    } else {
      screens.announce(opened.length > 1 ? `${opened.length} petak terbuka. ${describe(index)}` : describe(index));
    }
  }
  changed();
}

function finish(delay: number): void {
  const finished = game;
  resultTimer = window.setTimeout(() => {
    resultTimer = 0;
    if (game === finished) screens.showResult(game, records, isRecord);
  }, renderer.still ? RESULT_MS.still : delay);
}

function flag(index: number): void {
  if (index < 0 || !game.toggleFlag(index)) return;
  sound.unlock();
  const on = game.flag[index] === 1;
  renderer.flag(index, on);
  sound.flag(on);
  if (hapticsAvailable && prefs.haptics) vibrateFlag();
  screens.announce(`${describe(index)} Sisa ${game.flagsLeft} ranjau.`);
  changed();
}

/** Isi petak tanpa membocorkan letak ranjau. */
function describe(index: number): string {
  const { cols } = game.board;
  const place = `Baris ${Math.floor(index / cols) + 1}, kolom ${(index % cols) + 1}`;
  if (game.finished && game.mine[index]) return `${place}, ranjau.`;
  if (game.flag[index]) return `${place}, bendera.`;
  if (!game.open[index]) return `${place}, tertutup.`;
  return `${place}, ${game.count[index] ? `${game.count[index]} ranjau di sekitar` : 'kosong'}.`;
}

function toggle(pref: 'sound' | 'haptics'): void {
  prefs[pref] = !prefs[pref];
  sound.enabled = prefs.sound;
  sound.unlock();
  if (pref === 'sound') sound.flag(true);
  else if (prefs.haptics) vibrateFlag();
  screens.prefs(prefs);
  storage.savePrefs(prefs);
}

listen(stage, {
  press: (x, y) => {
    renderer.setCursor(-1);
    const index = camera.cellAt(x, y);
    renderer.setHeld(index >= 0 && !game.finished && !game.open[index] ? index : -1);
  },
  release: () => renderer.setHeld(-1),
  tap: (x, y, touch) => {
    const index = camera.cellAt(x, y);
    if (touch && camera.size < TOUCH_MIN && !game.finished) renderer.approach(x, y);
    else if (screens.flagging && !game.finished) flag(index);
    else open(index);
  },
  hold: (x, y) => {
    const index = camera.cellAt(x, y);
    if (camera.size < TOUCH_MIN && !game.finished) renderer.approach(x, y);
    else if (screens.flagging) open(index);
    else flag(index);
  },
  flag: (x, y) => flag(camera.cellAt(x, y)),
  hover: (x, y) => {
    const index = camera.cellAt(x, y);
    const active = index >= 0 && !game.finished && !game.open[index];
    renderer.setHover(active ? index : -1);
    stage.style.cursor = active ? 'pointer' : '';
  },
  leave: () => renderer.setHover(-1),
  pan: (dx, dy) => renderer.pan(dx, dy),
  zoom: (x, y, factor) => renderer.zoom(x, y, factor),
  fling: (vx, vy) => renderer.fling(vx, vy),
  step: (dx, dy) => {
    const { cols, rows } = game.board;
    if (cursor < 0) cursor = Math.floor(rows / 2) * cols + Math.floor(cols / 2);
    else {
      const col = Math.max(0, Math.min(cols - 1, (cursor % cols) + dx));
      const row = Math.max(0, Math.min(rows - 1, Math.floor(cursor / cols) + dy));
      cursor = row * cols + col;
    }
    renderer.setCursor(cursor);
    screens.announce(describe(cursor));
  },
  openCursor: () => {
    renderer.setCursor(cursor);
    open(cursor);
  },
  flagCursor: () => flag(cursor),
  blur: () => renderer.setCursor(-1),
});

addEventListener('keydown', (e) => {
  if (screens.dialogOpen || e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.code === 'KeyN') {
    e.preventDefault();
    screens.openSetup();
  } else if (e.code === 'KeyM') toggle('sound');
});

// Waktu hanya berjalan saat papan terlihat dan permainan sedang berlangsung.
let clock = performance.now();
setInterval(() => {
  const now = performance.now();
  const elapsed = now - clock;
  clock = now;
  if (document.hidden || screens.dialogOpen || game.status !== 'playing') return;
  game.ms += Math.min(elapsed, CLOCK_MS * 5);
  screens.tick(game);
}, CLOCK_MS);

document.addEventListener('visibilitychange', () => {
  clock = performance.now();
  if (document.hidden) storage.saveGame(game);
});
addEventListener('pagehide', () => storage.saveGame(game));

// Loop hanya hidup selama ada yang bergerak.
let running = false;
let last = 0;
let skipped = true;
const pacer = new FramePacer();
let onFrame: ((frameMs: number, workMs: number) => void) | null = null;

renderer.onWake = () => {
  if (running) return;
  running = true;
  last = 0;
  skipped = true;
  requestAnimationFrame(frame);
};

function frame(now: number): void {
  if (pacer.half) {
    skipped = !skipped;
    if (skipped) {
      requestAnimationFrame(frame);
      return;
    }
  }
  // Frame pertama setelah diam tidak punya jarak waktu yang berarti.
  const elapsed = last ? Math.max(0, now - last) : 0;
  last = now;
  const begin = onFrame ? performance.now() : 0;
  if (elapsed) {
    renderer.measure(elapsed);
    pacer.sample(elapsed);
  }
  renderer.render(Math.min(elapsed || 8, MAX_FRAME_MS));
  if (elapsed) onFrame?.(elapsed, performance.now() - begin);
  running = renderer.busy;
  if (running) requestAnimationFrame(frame);
}

// ?debug menampilkan FPS dan membuka state untuk pengujian.
if (new URLSearchParams(location.search).has('debug')) {
  const meter = document.createElement('output');
  meter.className = 'fps';
  meter.textContent = 'Diam';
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
    meter.textContent = `${Math.round((frames * 1000) / total)} FPS, terlama ${worst.toFixed(0)} ms, kerja ${(work / frames).toFixed(1)} ms, kualitas ${3 - renderer.quality.level}/3${pacer.half ? ', tiap 2 refresh' : ''}`;
    frames = total = work = worst = 0;
  };
  Object.assign(window, {
    __mines: {
      get game() { return game; },
      get running() { return running; },
      renderer, pacer, start, open, flag,
      watch(callback: typeof onFrame) { onFrame = callback; },
    },
  });
}

screens.prefs(prefs);
changed();
renderer.show(game, false);
// Angka digambar sekali di awal, jadi perlu digambar ulang jika fontnya baru selesai dimuat.
void document.fonts.load('800 70px Grandstander', '123').then(() => {
  renderer.build();
  renderer.onWake?.();
});
