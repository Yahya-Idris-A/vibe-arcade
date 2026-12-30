import type { DifficultyId } from './types';

export interface Difficulty {
  id: DifficultyId;
  name: string;
  description: string;
  /** Tepi papan mematikan. Jika false, ular tembus ke sisi seberang. */
  border: boolean;
  /** Jumlah rintangan sejak awal permainan. */
  obstacles: number;
  /** Rintangan baru tiap sekian makanan; 0 berarti tidak pernah. */
  obstacleEvery: number;
  maxExtraObstacles: number;
  /** Kecepatan dalam sel per detik. */
  baseSpeed: number;
  maxSpeed: number;
}

export const DIFFICULTIES: readonly Difficulty[] = [
  {
    id: 'mudah',
    name: 'Mudah',
    description: 'Tanpa tembok. Lewati tepi, muncul di seberang.',
    border: false,
    obstacles: 0,
    obstacleEvery: 0,
    maxExtraObstacles: 0,
    baseSpeed: 7,
    maxSpeed: 10,
  },
  {
    id: 'sedang',
    name: 'Sedang',
    description: 'Tembok mengelilingi papan.',
    border: true,
    obstacles: 0,
    obstacleEvery: 0,
    maxExtraObstacles: 0,
    baseSpeed: 9,
    maxSpeed: 13,
  },
  {
    id: 'sulit',
    name: 'Sulit',
    description: 'Tembok tepi dan rintangan di dalam.',
    border: true,
    obstacles: 7,
    obstacleEvery: 0,
    maxExtraObstacles: 0,
    baseSpeed: 10,
    maxSpeed: 15,
  },
  {
    id: 'ekstrem',
    name: 'Ekstrem',
    description: 'Rintangan terus bertambah selagi kamu makan.',
    border: true,
    obstacles: 6,
    obstacleEvery: 5,
    maxExtraObstacles: 8,
    baseSpeed: 12,
    maxSpeed: 18,
  },
];

export function getDifficulty(id: DifficultyId): Difficulty {
  return DIFFICULTIES.find((d) => d.id === id)!;
}
