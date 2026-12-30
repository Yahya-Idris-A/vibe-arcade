export interface QualityLevel {
  dpr: number;
  particles: number;
  bubbles: number;
}

export const QUALITY_LEVELS: readonly QualityLevel[] = [
  { dpr: 2, particles: 600, bubbles: 16 },
  { dpr: 1.5, particles: 320, bubbles: 10 },
  { dpr: 1, particles: 160, bubbles: 6 },
];

/** Browser masih sibuk memuat di awal; frame lambat saat itu tidak mencerminkan kemampuan perangkat. */
const WARMUP_MS = 3000;
const WINDOW = 60;
/** Sedikit di atas 16,7 ms: di bawah ~57 FPS, ketajaman dikorbankan demi kelancaran. */
const SLOW_FRAME_MS = 17.5;

/** Menurunkan kualitas jika frame lambat dua jendela berturut-turut. Tidak pernah naik lagi, supaya tidak bolak-balik. */
export class QualityMonitor {
  level = 0;
  private warmup = WARMUP_MS;
  private total = 0;
  private count = 0;
  private slowWindows = 0;

  /** Mengembalikan true jika tingkat kualitas baru saja turun. */
  sample(frameMs: number): boolean {
    if (frameMs > 250) return false; // tab baru kembali aktif, bukan frame lambat
    if (this.warmup > 0) {
      this.warmup -= frameMs;
      return false;
    }
    this.total += frameMs;
    if (++this.count < WINDOW) return false;
    const average = this.total / this.count;
    this.total = 0;
    this.count = 0;
    this.slowWindows = average > SLOW_FRAME_MS ? this.slowWindows + 1 : 0;
    if (this.slowWindows < 2 || this.level >= QUALITY_LEVELS.length - 1) return false;
    this.slowWindows = 0;
    this.level++;
    return true;
  }
}
