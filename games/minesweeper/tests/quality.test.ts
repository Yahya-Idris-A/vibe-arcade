import { expect, it } from 'vitest';
import { FramePacer, QUALITY_LEVELS, QualityMonitor } from '../src/game/render/quality';

const feed = (q: QualityMonitor, ms: number, frames: number) => {
  let drops = 0;
  for (let i = 0; i < frames; i++) if (q.sample(ms)) drops++;
  return drops;
};

it('mengabaikan frame lambat saat halaman baru dibuka', () => {
  const q = new QualityMonitor();
  expect(feed(q, 30, 100)).toBe(0);
  expect(feed(q, 16.7, 600)).toBe(0);
});

it('turun bertahap jika terus lambat, dan berhenti di tingkat terendah', () => {
  const q = new QualityMonitor();
  feed(q, 25, 120);
  expect(feed(q, 25, 120)).toBe(1);
  expect(feed(q, 25, 2000)).toBe(QUALITY_LEVELS.length - 2);
});

const pace = (frames: number[]) => {
  const p = new FramePacer();
  for (let i = 0; i < 1200; i++) p.sample(frames[i % frames.length]!);
  return p.half;
};

it('menggambar tiap dua refresh hanya di layar cepat yang tidak terkejar', () => {
  expect(pace([7, 14, 21])).toBe(true);
  expect(pace([8.3, 16.7, 16.7])).toBe(true);
  expect(pace([7, 7, 7, 14])).toBe(false);
  expect(pace([16.7, 33.3, 33.3])).toBe(false);
  expect(pace([11.1, 22.2])).toBe(false);
});
