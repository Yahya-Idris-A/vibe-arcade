/** Nada pentatonik: gabungan apa pun yang berbunyi bersamaan tetap selaras. */
const SCALE = [0, 2, 4, 7, 9];
const noteFor = (level: number): number => 262 * 2 ** ((SCALE[level % 5]! + 12 * Math.floor(level / 5)) / 12);

export class Sound {
  enabled = true;
  private ctx: AudioContext | null = null;
  private out: AudioNode | null = null;

  /** Panggil dari dalam aksi pengguna; browser melarang suara sebelum itu. */
  unlock(): void {
    if (!this.enabled) return;
    if (!this.ctx) {
      this.ctx = new AudioContext();
      const limiter = this.ctx.createDynamicsCompressor();
      limiter.connect(this.ctx.destination);
      this.out = limiter;
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  slide(): void {
    this.tone('sine', 190, 130, 0.06, 0.05);
  }

  blocked(): void {
    this.tone('sine', 110, 70, 0.1, 0.12);
  }

  /** Bunyi "blup" yang makin tinggi untuk ubin yang makin besar. */
  merge(level: number, order: number): void {
    const note = noteFor(level);
    this.tone('sine', note * 0.55, note, 0.2, 0.16, order * 0.035, 0.05);
    if (level >= 6) this.tone('triangle', note * 1.5, note * 1.5, 0.35, 0.06, order * 0.035 + 0.05);
  }

  undo(): void {
    this.tone('sine', 420, 230, 0.12, 0.09);
  }

  win(): void {
    [0, 2, 4, 5, 7, 9].forEach((level, i) => this.tone('triangle', noteFor(level), noteFor(level), 0.5, 0.13, i * 0.09));
  }

  lose(): void {
    [4, 3, 2, 0].forEach((level, i) => this.tone('sine', noteFor(level), noteFor(level) * 0.94, 0.4, 0.12, 0.3 + i * 0.16));
  }

  private tone(type: OscillatorType, from: number, to: number, seconds: number, volume: number, delay = 0, glide = seconds): void {
    if (!this.enabled || !this.ctx || !this.out) return;
    const start = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, start);
    osc.frequency.exponentialRampToValueAtTime(to, start + glide);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    osc.connect(gain).connect(this.out);
    osc.start(start);
    osc.stop(start + seconds + 0.02);
  }
}
