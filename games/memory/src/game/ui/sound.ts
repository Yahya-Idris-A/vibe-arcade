/** Nada pentatonik: bunyi apa pun yang tumpang tindih tetap selaras. */
const SCALE = [0, 2, 4, 7, 9];
const noteFor = (step: number): number => 330 * 2 ** ((SCALE[step % 5]! + 12 * Math.floor(step / 5)) / 12);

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

  deal(count: number): void {
    for (let i = 0; i < count; i += 2) this.tone('triangle', 520 + i * 9, 380 + i * 9, 0.05, 0.04, 0.35 + i * 0.034);
  }

  flip(): void {
    this.tone('triangle', 260, 560, 0.09, 0.09);
  }

  /** Makin panjang combo, makin tinggi nadanya. */
  match(combo: number): void {
    const step = Math.min(combo - 1, 8);
    [0, 2, 4].forEach((add, i) => this.tone('sine', noteFor(step + add), noteFor(step + add), 0.45, 0.13, i * 0.07));
    if (combo >= 3) this.tone('triangle', noteFor(step + 7), noteFor(step + 7), 0.5, 0.05, 0.21);
  }

  miss(): void {
    this.tone('sine', 220, 196, 0.14, 0.11);
    this.tone('sine', 185, 155, 0.2, 0.11, 0.12);
  }

  win(): void {
    [0, 2, 3, 5, 7, 8, 10].forEach((step, i) => this.tone('triangle', noteFor(step), noteFor(step), 0.55, 0.12, 0.6 + i * 0.09));
  }

  private tone(type: OscillatorType, from: number, to: number, seconds: number, volume: number, delay = 0): void {
    if (!this.enabled || !this.ctx || !this.out) return;
    const start = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, start);
    osc.frequency.exponentialRampToValueAtTime(to, start + seconds);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    osc.connect(gain).connect(this.out);
    osc.start(start);
    osc.stop(start + seconds + 0.02);
  }
}
