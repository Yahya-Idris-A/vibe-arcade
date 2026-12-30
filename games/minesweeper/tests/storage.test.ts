import { expect, it } from 'vitest';
import { newGame } from '../src/game/engine/game';
import { parseGame, parsePrefs, parseRecords } from '../src/game/storage';

const mines = [63, 72, 73, 74, 75, 76, 77, 78, 79, 80];
const good = { level: 'mudah', mines, opened: [64], flags: [72], ms: 1200 };
const parse = (change: object) => parseGame(JSON.stringify({ ...good, ...change }));

it('menerima permainan yang sah, termasuk yang belum dimulai', () => {
  expect(parse({})).toEqual(good);
  expect(parse({ mines: [], opened: [] })).not.toBeNull();
  const game = newGame('sulit');
  game.openCell(200);
  expect(parseGame(JSON.stringify(game.toData()))).toEqual(game.toData());
});

it('menolak data rusak', () => {
  for (const text of [null, '', '{', '[]', 'null', '5']) expect(parseGame(text)).toBeNull();
  const broken = [
    { level: 'gila' }, { level: 'toString' }, { ms: -1 }, { ms: null }, { mines: mines.slice(1) }, { mines: [...mines.slice(1), 81] },
    { mines: [...mines.slice(1), 72] }, { mines: 'x' }, { opened: [80] }, { opened: [-1] }, { opened: [1.5] }, { opened: [] },
    { flags: [64] }, { flags: [1, 1] }, { flags: null },
  ];
  for (const change of broken) expect(parse(change), JSON.stringify(change)).toBeNull();
});

it('menolak permainan yang sudah selesai', () => {
  const opened = Array.from({ length: 81 }, (_, i) => i).filter((i) => !mines.includes(i));
  expect(parse({ opened, flags: [] })).toBeNull();
});

it('memakai nilai awal untuk rekor dan pilihan yang rusak', () => {
  expect(parseRecords('{"mudah":900,"sedang":"x","sulit":-4}')).toEqual({ mudah: 900, sedang: null, sulit: null });
  expect(parsePrefs('rusak')).toEqual({ level: 'mudah', sound: true, haptics: true });
  expect(parsePrefs('{"level":"sulit","sound":false}')).toEqual({ level: 'sulit', sound: false, haptics: true });
});
