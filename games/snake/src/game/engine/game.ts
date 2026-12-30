import type { Difficulty } from './difficulty';
import { placeObstacle } from './obstacles';
import {
  CELLS, DX, DY, SIZE, cellAt, cellX, cellY,
  type Bonus, type BonusKind, type Dir, type GameEvent, type PendingObstacle, type Rng, type Status,
} from './types';

export const SLOW_MS = 6000;
export const DOUBLE_MS = 8000;
export const OBSTACLE_WARNING_MS = 2000;
export const BONUS_LIFETIME: Record<BonusKind, number> = { gold: 6000, slow: 8000, double: 8000 };

const SLOW_FACTOR = 0.65;
const FOODS_TO_MAX_SPEED = 40;
const BONUS_CHANCE = 0.35;
const MAX_QUEUED_TURNS = 2;
const START_LENGTH = 4;

export class Game {
  readonly walls = new Uint8Array(CELLS);
  /** Bertambah tiap tembok berubah, supaya renderer tahu kapan menggambar ulang. */
  wallsVersion = 0;
  /** Sel-sel ular, kepala di indeks 0. */
  snake: number[] = [];
  /** Sel yang baru ditinggalkan ekor, dipakai untuk interpolasi. */
  prevTail = 0;
  dir: Dir = 1;
  /** Kemajuan 0..1 menuju sel berikutnya. */
  progress = 0;
  status: Status = 'playing';
  score = 0;
  foods = 0;
  food = -1;
  bonus: Bonus | null = null;
  pending: PendingObstacle | null = null;
  slowMs = 0;
  doubleMs = 0;
  /** Dipanggil tepat sebelum tiap langkah; dipakai pemain otomatis di menu. */
  onBeforeStep: (() => void) | null = null;

  private readonly occupied = new Uint8Array(CELLS);
  private turns: Dir[] = [];
  private events: GameEvent[] = [];
  private extraObstacles = 0;
  private obstaclesOwed = 0;

  constructor(readonly difficulty: Difficulty, private readonly rng: Rng = Math.random) {
    const y = SIZE / 2;
    this.setSnake(Array.from({ length: START_LENGTH }, (_, i) => cellAt(8 - i, y)), 1);
    for (let i = 0; i < difficulty.obstacles; i++) {
      // Jalur awal ular dibiarkan kosong.
      const cells = placeObstacle(this.walls, rng, (c) => Math.abs(cellY(c) - y) <= 1, 2);
      if (cells) for (const cell of cells) this.walls[cell] = 1;
    }
    this.spawnFood();
  }

  get speed(): number {
    const { baseSpeed, maxSpeed } = this.difficulty;
    const ramp = Math.min(1, this.foods / FOODS_TO_MAX_SPEED);
    return (baseSpeed + (maxSpeed - baseSpeed) * ramp) * (this.slowMs > 0 ? SLOW_FACTOR : 1);
  }

  isSnake(cell: number): boolean {
    return this.occupied[cell] === 1;
  }

  setSnake(cells: number[], dir: Dir): void {
    this.occupied.fill(0);
    for (const cell of cells) this.occupied[cell] = 1;
    this.snake = cells;
    this.prevTail = cells[cells.length - 1]!;
    this.dir = dir;
  }

  /** Antrekan belokan. Mengembalikan false jika ditolak. */
  turn(dir: Dir): boolean {
    if (this.status !== 'playing' || this.turns.length >= MAX_QUEUED_TURNS) return false;
    const last = this.turns[this.turns.length - 1] ?? this.dir;
    if (dir % 2 === last % 2) return false; // searah atau putar balik
    this.turns.push(dir);
    return true;
  }

  drainEvents(): GameEvent[] {
    if (this.events.length === 0) return this.events;
    const out = this.events;
    this.events = [];
    return out;
  }

  /** Sel di depan `cell`, atau -1 jika menembus tembok tepi. */
  neighbor(cell: number, dir: Dir): number {
    let x = cellX(cell) + DX[dir];
    let y = cellY(cell) + DY[dir];
    if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) {
      if (this.difficulty.border) return -1;
      x = (x + SIZE) % SIZE;
      y = (y + SIZE) % SIZE;
    }
    return cellAt(x, y);
  }

  advance(ms: number): void {
    let left = ms;
    while (this.status === 'playing' && left > 0) {
      const stepMs = 1000 / this.speed;
      const untilStep = (1 - this.progress) * stepMs;
      if (left < untilStep) {
        this.progress += left / stepMs;
        this.updateTimers(left);
        return;
      }
      left -= untilStep;
      this.updateTimers(untilStep);
      this.progress = 0;
      this.step();
    }
  }

  private step(): void {
    this.onBeforeStep?.();
    this.dir = this.turns.shift() ?? this.dir;
    const next = this.neighbor(this.snake[0]!, this.dir);
    const tail = this.snake[this.snake.length - 1]!;
    const grows = next === this.food || (this.bonus?.kind === 'gold' && next === this.bonus.cell);
    const hitsBody = next >= 0 && this.isSnake(next) && (next !== tail || grows);
    if (next < 0 || this.walls[next] || hitsBody) {
      this.progress = 1; // kepala tetap tergambar di sel terakhirnya
      this.status = 'dead';
      this.events.push({ type: 'die', cell: this.snake[0]! });
      return;
    }
    this.prevTail = tail;
    if (!grows) {
      this.snake.pop();
      this.occupied[tail] = 0;
    }
    this.snake.unshift(next);
    this.occupied[next] = 1;

    if (next === this.food) this.eatFood(next);
    else if (this.bonus && next === this.bonus.cell) this.eatBonus(this.bonus);
  }

  private eatFood(cell: number): void {
    this.foods++;
    this.addScore('food', cell, 10);
    const { obstacleEvery, maxExtraObstacles } = this.difficulty;
    if (obstacleEvery > 0 && this.foods % obstacleEvery === 0 && this.extraObstacles < maxExtraObstacles) {
      this.extraObstacles++;
      this.obstaclesOwed++;
    }
    this.spawnFood();
    if (this.status !== 'playing') return;
    if (!this.bonus && this.rng() < BONUS_CHANCE) this.spawnBonus();
    this.warnObstacle();
  }

  private eatBonus(bonus: Bonus): void {
    this.bonus = null;
    if (bonus.kind === 'slow') this.slowMs = SLOW_MS;
    if (bonus.kind === 'double') this.doubleMs = DOUBLE_MS;
    this.addScore(bonus.kind, bonus.cell, bonus.kind === 'gold' ? 50 : 0);
  }

  private addScore(kind: 'food' | BonusKind, cell: number, base: number): void {
    const points = base * (this.doubleMs > 0 ? 2 : 1);
    this.score += points;
    this.events.push({ type: 'eat', kind, cell, points });
  }

  private updateTimers(ms: number): void {
    this.slowMs = Math.max(0, this.slowMs - ms);
    this.doubleMs = Math.max(0, this.doubleMs - ms);
    if (this.bonus) {
      this.bonus.remaining -= ms;
      if (this.bonus.remaining <= 0) {
        this.events.push({ type: 'bonus-expired', cell: this.bonus.cell });
        this.bonus = null;
      }
    }
    if (this.pending) {
      this.pending.remaining -= ms;
      if (this.pending.remaining <= 0) this.solidifyObstacle(this.pending);
    }
  }

  private freeCell(): number {
    const free: number[] = [];
    for (let c = 0; c < CELLS; c++) {
      if (this.walls[c] || this.occupied[c] || c === this.food) continue;
      if (c === this.bonus?.cell || this.pending?.cells.includes(c)) continue;
      free.push(c);
    }
    return free.length > 0 ? free[Math.floor(this.rng() * free.length)]! : -1;
  }

  private spawnFood(): void {
    this.food = -1;
    this.food = this.freeCell();
    if (this.food < 0 && (this.bonus || this.pending)) {
      // Papan nyaris penuh: makanan lebih penting daripada bonus dan rintangan.
      this.bonus = null;
      this.pending = null;
      this.food = this.freeCell();
    }
    if (this.food < 0) {
      this.progress = 1;
      this.status = 'won';
      this.events.push({ type: 'win' });
    }
  }

  private spawnBonus(): void {
    const cell = this.freeCell();
    if (cell < 0) return;
    const roll = this.rng();
    const kind: BonusKind = roll < 0.5 ? 'gold' : roll < 0.75 ? 'slow' : 'double';
    const duration = BONUS_LIFETIME[kind];
    this.bonus = { kind, cell, duration, remaining: duration };
  }

  private distanceToHead(cell: number): number {
    const head = this.snake[0]!;
    return Math.abs(cellX(cell) - cellX(head)) + Math.abs(cellY(cell) - cellY(head));
  }

  private warnObstacle(): void {
    if (this.obstaclesOwed === 0 || this.pending) return;
    const cells = placeObstacle(
      this.walls,
      this.rng,
      (c) => this.isSnake(c) || c === this.food || c === this.bonus?.cell || this.distanceToHead(c) < 6,
      1,
    );
    if (!cells) return; // coba lagi setelah makanan berikutnya
    this.obstaclesOwed--;
    this.pending = { cells, remaining: OBSTACLE_WARNING_MS };
  }

  private solidifyObstacle(pending: PendingObstacle): void {
    // Tetap berkedip selama ular ada di atasnya atau kepalanya terlalu dekat.
    if (pending.cells.some((c) => this.isSnake(c) || this.distanceToHead(c) < 4)) return;
    for (const cell of pending.cells) this.walls[cell] = 1;
    this.wallsVersion++;
    this.pending = null;
    this.events.push({ type: 'obstacle', cells: pending.cells });
  }
}
