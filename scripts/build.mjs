import { cpSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { forEachGame, gameDir, installAndRun, root } from './games.mjs';

const dist = join(root, 'dist');

rmSync(dist, { recursive: true, force: true });
cpSync(join(root, 'portal'), dist, { recursive: true });

await forEachGame(async (game) => {
  const target = join(dist, game.name);
  if (game.build) {
    await installAndRun(game, game.build);
    cpSync(join(gameDir(game), 'dist'), target, { recursive: true });
  } else {
    for (const file of game.files) {
      cpSync(join(gameDir(game), file), join(target, file), { recursive: true });
    }
  }
});

console.log('Selesai. Hasil gabungan ada di dist/.');
