# Spider Solitaire

Game Spider Solitaire untuk browser, ditulis dengan TypeScript tanpa framework maupun dependency runtime. Kartu digambar di canvas, sedangkan menu dan dialog memakai HTML biasa.

![Tampilan permainan](docs/screenshot.png)

## Fitur

- Mode 1, 2, atau 4 suit
- Dua cara mengocok: **Winnable Only** (pasti bisa dimenangkan, dengan tingkat Easy, Medium, atau Hard) dan **Random Shuffle**
- Seed opsional untuk memainkan susunan kartu yang sama lagi
- Undo tanpa batas, Restart, dan Hint
- Pindahkan kartu dengan drag atau klik, termasuk di layar sentuh
- Statistik per mode, tiga tema meja, dan efek suara
- Permainan tersimpan otomatis di browser dan berlanjut setelah halaman dimuat ulang

## Menjalankan

Butuh [Node.js](https://nodejs.org) versi 18, 20, atau 22 ke atas.

```bash
npm install
npm run dev
```

Buka alamat yang muncul di terminal, biasanya <http://localhost:5173>.

| Perintah | Kegunaan |
|---|---|
| `npm run dev` | Server pengembangan |
| `npm run build` | Build produksi ke `dist/` |
| `npm run preview` | Menjalankan hasil build secara lokal |
| `npm test` | Tes unit |
| `npm run typecheck` | Pemeriksaan tipe TypeScript |

## Cara bermain

Susun delapan urutan lengkap dari King sampai Ace dengan suit yang sama. Urutan yang selesai otomatis pindah ke foundation.

- Kartu boleh diletakkan di atas kartu yang nilainya satu lebih tinggi, apa pun suit-nya.
- Beberapa kartu hanya bisa dipindahkan bersama jika berurutan dan suit-nya sama.
- Kolom kosong boleh diisi kartu apa saja.
- Stock membagikan satu kartu ke setiap kolom, dan hanya bisa dipakai jika tidak ada kolom kosong.
- Skor dimulai dari 500, berkurang 1 tiap langkah atau undo, dan bertambah 100 tiap urutan selesai.

| Tombol | Aksi |
|---|---|
| `N` | New Game |
| `U` atau `Ctrl+Z` | Undo |
| `H` | Hint |
| `D` atau `Space` | Bagikan kartu dari stock |

## Struktur kode

```
src/
  main.ts          Titik masuk dan shortcut keyboard
  storage.ts       Sesi, statistik, dan preferensi di localStorage
  engine/          Logika permainan, tidak bergantung pada tampilan
    rules.ts               Aturan, skor, dan undo
    gameController.ts      State permainan, riwayat undo, dan timer
    hintEngine.ts          Pencarian hint
    winnableGenerator.ts   Pembuat susunan kartu, acak maupun pasti menang
  ui/
    boardView.ts           Menghubungkan engine dengan tampilan
    animator.ts            Gerakan dan penggambaran kartu di canvas
    spring.ts              Rumus gerak pegas
    cardSprites.ts         Gambar kartu yang dirender sekali lalu dipakai ulang
    layout.ts              Posisi kartu berdasarkan ukuran layar
    dragController.ts      Drag dan klik kartu
  styles/          CSS dan warna tema
tests/             Tes unit (Vitest)
```

Hal yang perlu diketahui sebelum mengubah kode:

- **State bersifat immutable.** `rules.ts` membuat state baru untuk setiap langkah dan berbagi bagian yang tidak berubah. Jangan mengubah kartu atau kolom secara langsung, karena undo bergantung pada state lama.
- **Animasi hanya mengubah tujuan kartu.** Kartu yang sedang bergerak selalu melanjutkan dari posisinya di layar, sehingga aman diganggu di tengah jalan.
- **Hint tidak membaca kartu tertutup.** Tes di `hintEngine.test.ts` menjaga aturan ini dan memastikan hint tidak berputar-putar.
- **Perubahan pada `winnableGenerator.ts` atau `prng.ts` mengubah hasil seed.** Seed lama akan menghasilkan susunan kartu yang berbeda.

## Jika animasi terasa patah-patah

Pastikan akselerasi hardware aktif di pengaturan browser. Tanpa GPU, penggambaran canvas jauh lebih berat.
