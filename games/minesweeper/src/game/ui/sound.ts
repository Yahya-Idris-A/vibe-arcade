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

  /** Makin luas yang terbuka, makin panjang rentetan nadanya. */
  open(count: number): void {
    this.tone('triangle', 190, 90, 0.08, 0.16);
    const notes = Math.min(9, Math.floor(Math.sqrt(count)));
    for (let i = 1; i < notes; i++) this.tone('sine', noteFor(i), noteFor(i), 0.16, 0.06, i * 0.055);
  }

  flag(on: boolean): void {
    if (on) {
      this.tone('triangle', 420, 170, 0.09, 0.16, 0.05);
      this.tone('sine', 660, 640, 0.12, 0.06, 0.09);
    } else this.tone('triangle', 260, 520, 0.12, 0.1);
  }

  lose(): void {
    this.tone('triangle', 150, 38, 0.5, 0.35);
    // Dengung lebah: dua nada berdekatan yang saling beradu.
    this.tone('sawtooth', 205, 250, 1.5, 0.035, 0.12);
    this.tone('sawtooth', 213, 235, 1.5, 0.035, 0.12);
    this.tone('sine', 294, 262, 0.3, 0.1, 0.7);
    this.tone('sine', 220, 175, 0.55, 0.1, 1);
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
