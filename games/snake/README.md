# Ular Neon

Game ular klasik bergaya neon untuk browser. Dibuat dengan Astro, TypeScript, dan Canvas 2D, tanpa library runtime.

## Menjalankan

```bash
npm install
npm run dev      # http://localhost:4321
npm run build    # typecheck lalu hasil statis di dist/
npm run preview  # menjalankan hasil build
npm test
```

## Tingkat kesulitan

| Tingkat | Tembok | Kecepatan (sel/detik) |
|---|---|---|
| Mudah | Tidak ada, ular tembus ke sisi seberang | 7 sampai 10 |
| Sedang | Tembok tepi | 9 sampai 13 |
| Sulit | Tembok tepi dan rintangan | 10 sampai 15 |
| Ekstrem | Seperti Sulit, rintangan bertambah tiap 5 makanan | 12 sampai 18 |

Semua angka ini ada di `src/game/engine/difficulty.ts`.

## Kontrol

- Keyboard: panah atau WASD, Spasi atau P untuk jeda, 1 sampai 4 untuk memilih tingkat di menu.
- HP: geser layar. Beberapa belokan bisa dibuat tanpa mengangkat jari.

## Item

- Apel: +10
- Bintang emas: +50, hilang setelah 6 detik
- Kepingan salju: ular melambat 6 detik
- ×2: skor ganda 8 detik

## Struktur

- `src/game/engine/`: aturan permainan, tanpa DOM, jadi mudah dites
- `src/game/render/`: gambar dan partikel. Hanya membaca state dari engine.
- `src/game/ui/`: input dan layar menu
- `src/components/`: HTML menu, HUD, dan overlay

## Mengukur performa

Buka dengan `?debug` di akhir alamat untuk melihat FPS, waktu kerja per frame, dan tingkat kualitas. Jika FPS turun di bawah sekitar 57, game otomatis mengurangi resolusi dan jumlah partikel.
