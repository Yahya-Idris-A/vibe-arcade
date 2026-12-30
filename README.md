# Games

Satu website berisi beberapa game browser. Halaman depannya untuk memilih game, dan tiap game punya alamat sendiri.

| Game | Alamat | Folder | Dibuat dengan |
|---|---|---|---|
| Ular Neon | `/snake/` | `games/snake` | Astro, TypeScript |
| 2048 | `/2048/` | `games/2048` | Astro, TypeScript |
| Memori Sulap | `/memory/` | `games/memory` | Astro, TypeScript |
| Kebun Ranjau (Minesweeper) | `/minesweeper/` | `games/minesweeper` | Astro, TypeScript |
| Spider Solitaire | `/solitaire/` | `games/solitaire` | Vite, TypeScript |
| Sudoku | `/sudoku/` | `games/sudoku` | Vite, TypeScript |
| AtlasQuiz | `/quiz/` | `games/quiz` | HTML, CSS, JavaScript |

Stack-nya boleh berbeda karena semua game dibangun menjadi file statis, lalu dikumpulkan ke satu folder `dist/`.

## Menjalankan

Butuh Node.js 24. Perintah `preview` juga memakai Python 3.

```bash
npm run build     # membangun semua game ke dist/
npm run preview   # http://localhost:8000
npm test          # tes semua game
```

Dependency tiap game dipasang otomatis jika folder `node_modules`-nya belum ada. Setelah mengubah `package.json` sebuah game, jalankan `npm install` di folder game itu.

Untuk mengembangkan satu game, masuk ke foldernya dan ikuti README di sana, misalnya:

```bash
cd games/sudoku
npm install
npm run dev
```

Tautan "Semua game" baru berfungsi di hasil gabungan (`npm run preview`), bukan di server pengembangan satu game.

## Menambah game

1. Taruh game di `games/<nama>/`. Hasil build-nya harus berupa file statis.
2. Tambahkan satu entri di `scripts/games.mjs`. Pastikan alamat asetnya diawali `/<nama>/` (opsi `base` di Vite dan Astro) atau relatif.
3. Tambahkan kartu di `portal/index.html` dan gambar 960×600 di `portal/images/`.
4. Pasang tautan `<a href="/">` di dalam game.
5. Awali key `localStorage` dengan nama game, karena semua game berbagi penyimpanan yang sama.

## Deploy

Di Vercel, import repo ini lalu tekan Deploy. Pengaturannya sudah ada di `vercel.json`, dan setiap push ke `main` akan ter-deploy otomatis.
