import { expect, it } from 'vitest';
import { QUALITY_LEVELS, QualityMonitor } from '../src/game/render/quality';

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
