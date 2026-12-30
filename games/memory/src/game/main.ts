import { createDeck } from './engine/deck';
import { Game, PAIRS, newGame, type Flip, type Settings } from './engine/game';
import { FramePacer } from './render/quality';
import { Renderer } from './render/renderer';
import * as storage from './storage';
import { THEMES } from './themes';
import { Board } from './ui/board';
import { canVibrate, vibrateMatch, vibrateWin } from './ui/haptics';
import { Screens } from './ui/screens';
import { Sound } from './ui/sound';

const MAX_FRAME_MS = 50;
const MISS_MS = 950;
const RESULT_MS = 2300;
const CLOCK_MS = 200;

const prefs = storage.loadPrefs();
const records = storage.loadRecords();
const hapticsAvailable = canVibrate();
const sound = new Sound();
sound.enabled = prefs.sound;

let missTimer = 0;
let resultTimer = 0;

const renderer = new Renderer(
  document.getElementById('canvas') as HTMLCanvasElement,
  document.getElementById('stage')!,
);
const board = new Board(document.getElementById('cards')!, { flip, hover: (index) => renderer.hover(index) });
const screens = new Screens({ start, again: () => start(game.data), toggle }, hapticsAvailable);
renderer.onLayout = (layout) => board.layout(layout);

const deal = ({ level, mode, theme }: Settings): Game =>
  new Game(newGame({ level, mode, theme }, createDeck(PAIRS[level], THEMES[theme].pictures.length)));

const saved = storage.loadGame();
let game = saved ? new Game(saved) : deal(prefs);

function changed(): void {
  board.update(game);
  screens.update(game, records);
  storage.saveGame(game.data);
}

function start(settings: Settings): void {
  clearTimeout(missTimer);
  clearTimeout(resultTimer);
  game = deal(settings);
  const { level, mode, theme } = settings;
  Object.assign(prefs, { level, mode, theme });
  storage.savePrefs(prefs);
  void renderer.show(game.data, true);
  sound.unlock();
  if (!renderer.still) sound.deal(game.data.cards.length);
  changed();
  screens.announce(`Permainan baru, ${game.data.cards.length} kartu.`);
}

function flip(index: number): void {
  sound.unlock();
  const flipped = game.flip(index);
  if (!flipped) return;
  clearTimeout(missTimer);
  renderer.close(flipped.closed);
  if (flipped.opened !== null) renderer.open(flipped.opened);
  sound.flip();
  if (flipped.result === 'match') matched(flipped);
  else if (flipped.result === 'miss') missed(flipped);
  announce(flipped);
  changed();
}

function matched({ pair }: Flip): void {
  const { combo } = game.data;
  renderer.match(pair, combo, () => {
    sound.match(combo);
    if (hapticsAvailable && prefs.haptics) vibrateMatch(combo);
  });
  if (!game.won) return;
  const { mode, level, moves, ms } = game.data;
  const isRecord = mode === 'solo' && storage.saveRecord(records, level, { moves, ms });
  renderer.win();
  sound.win();
  if (hapticsAvailable && prefs.haptics) setTimeout(vibrateWin, 700);
  resultTimer = window.setTimeout(() => screens.showResult(game, records, isRecord), renderer.still ? 700 : RESULT_MS);
}

function missed({ pair }: Flip): void {
  renderer.miss(pair, () => sound.miss());
  missTimer = window.setTimeout(closeMiss, MISS_MS);
}

function closeMiss(): void {
  renderer.close(game.closeMiss());
  changed();
}

function announce({ opened, result }: Flip): void {
  if (opened === null) return;
  const { theme, cards, combo, mode, turn } = game.data;
  const name = THEMES[theme].pictures[cards[opened]!]!.name;
  let text = name;
  if (result === 'match') text += combo > 1 ? `. Cocok, combo ${combo}.` : '. Cocok.';
  if (result === 'miss') text += mode === 'duo' ? `. Tidak cocok. Giliran pemain ${turn === 0 ? 2 : 1}.` : '. Tidak cocok.';
  screens.announce(text);
}

function toggle(pref: 'sound' | 'haptics'): void {
  prefs[pref] = !prefs[pref];
  sound.enabled = prefs.sound;
  sound.unlock();
  if (pref === 'sound') sound.match(1);
  else if (prefs.haptics) vibrateMatch(3);
  screens.prefs(prefs);
  storage.savePrefs(prefs);
}

addEventListener('keydown', (e) => {
  if (screens.dialogOpen || e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.code === 'KeyN') {
    e.preventDefault();
    screens.openSetup();
  } else if (e.code === 'KeyM') toggle('sound');
});

// Waktu hanya berjalan saat papan terlihat dan permainan belum selesai.
let clock = performance.now();
setInterval(() => {
  const now = performance.now();
  const elapsed = now - clock;
  clock = now;
  if (document.hidden || screens.dialogOpen || !game.started || game.won) return;
  game.data.ms += Math.min(elapsed, CLOCK_MS * 5);
  screens.tick(game);
}, CLOCK_MS);

document.addEventListener('visibilitychange', () => {
  clock = performance.now();
  if (document.hidden) storage.saveGame(game.data);
});
addEventListener('pagehide', () => storage.saveGame(game.data));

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
    __memory: {
      get game() { return game; },
      get running() { return running; },
      renderer, pacer, flip, start,
      watch(callback: typeof onFrame) { onFrame = callback; },
    },
  });
}

screens.prefs(prefs);
changed();
if (game.hasMiss) missTimer = window.setTimeout(closeMiss, MISS_MS);
void document.fonts.load('40px Limelight');
void renderer.show(game.data, !saved);
