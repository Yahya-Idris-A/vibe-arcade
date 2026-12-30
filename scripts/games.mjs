import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

export const root = join(import.meta.dirname, '..');

/**
 * Daftar game. `name` adalah nama folder di games/ sekaligus alamatnya (/<name>/).
 * - `build`: perintah build. Hasilnya harus masuk ke dist/ di folder game.
 * - `files`: untuk game tanpa build, daftar file dan folder yang disalin.
 * Alamat game dikirim ke perintah build sebagai argumen atau lewat BASE_PATH.
 */
export const games = [
  { name: 'snake', build: ['npm', 'run', 'build'], test: ['npm', 'test'] },
  { name: '2048', build: ['npm', 'run', 'build'], test: ['npm', 'test'] },
  { name: 'memory', build: ['npm', 'run', 'build'], test: ['npm', 'test'] },
  { name: 'minesweeper', build: ['npm', 'run', 'build'], test: ['npm', 'test'] },
  {
    name: 'solitaire',
    build: ['npm', 'run', 'build', '--', '--base=/solitaire/'],
    test: ['npm', 'test'],
  },
  {
    name: 'sudoku',
    build: ['npm', 'run', 'build', '--', '--base=/sudoku/'],
    test: ['npm', 'test'],
  },
  {
    name: 'quiz',
    files: ['index.html', 'css', 'js', 'topics'],
    test: ['node', '--test', 'tests/quiz.test.js'],
  },
];

export const gameDir = (game) => join(root, 'games', game.name);

/** Menjalankan perintah di folder game. Output dicetak sekaligus setelah selesai agar tidak tercampur. */
function run(game, [command, ...args]) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: gameDir(game),
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, BASE_PATH: `/${game.name}/` },
    });
    const output = [];
    child.stdout.on('data', (chunk) => output.push(chunk));
    child.stderr.on('data', (chunk) => output.push(chunk));
    child.on('error', reject);
    child.on('close', (code) => {
      console.log(`\n[${game.name}] ${command} ${args.join(' ')}\n${Buffer.concat(output)}`);
      if (code === 0) resolve();
      else reject(new Error(`"${command} ${args.join(' ')}" berhenti dengan kode ${code}`));
    });
  });
}

/** Memasang dependency jika belum ada, lalu menjalankan perintah. */
export async function installAndRun(game, command) {
  const dir = gameDir(game);
  if (existsSync(join(dir, 'package.json')) && !existsSync(join(dir, 'node_modules'))) {
    await run(game, ['npm', 'ci', '--include=dev']);
  }
  await run(game, command);
}

/** Menjalankan `task` untuk semua game secara paralel. Keluar dengan kode 1 jika ada yang gagal. */
export async function forEachGame(task) {
  const results = await Promise.allSettled(games.map(task));
  const failures = results.flatMap((result, i) =>
    result.status === 'rejected' ? [`[${games[i].name}] gagal: ${result.reason.message}`] : [],
  );
  if (failures.length > 0) {
    console.error(failures.join('\n'));
    process.exit(1);
  }
}
