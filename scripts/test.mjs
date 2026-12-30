import { forEachGame, installAndRun } from './games.mjs';

await forEachGame((game) => installAndRun(game, game.test));
