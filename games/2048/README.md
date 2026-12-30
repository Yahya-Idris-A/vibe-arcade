# 2048

2048 klasik dengan ubin jelly yang memantul. Dibuat dengan Astro, TypeScript, dan Canvas 2D, tanpa library runtime.

## Menjalankan

```bash
npm install
npm run dev      # http://localhost:4321
npm run build    # typecheck lalu hasil statis di dist/
npm test
```

## Aturan

- Geser semua ubin ke satu arah. Dua ubin dengan angka sama bergabung, dan tiap ubin hanya bisa bergabung sekali per langkah.
- Setelah tiap langkah muncul satu ubin: 2 (90%) atau 4 (10%).
- Kamu menang saat mencapai 2048 dan boleh lanjut sampai 131072. Permainan selesai jika tidak ada langkah tersisa.
- Undo bisa sampai 100 langkah terakhir.

## Kontrol

| Tombol | Aksi |
|---|---|
| Panah atau WASD | Geser |
| `U` atau `Ctrl+Z` | Undo |
| `N` | Game baru |
| `M` | Suara nyala atau mati |

Di HP, geser di mana saja di layar. Permainan tersimpan otomatis di browser.

## Struktur

- `src/game/engine/`: aturan permainan, tanpa DOM. Tiap ubin punya id tetap, dan engine melaporkan ubin mana yang bergabung.
- `src/game/render/`: animasi. `sprites.ts` menggambar semua ubin sekali di awal, lalu `renderer.ts` hanya menyalinnya tiap frame.
- `src/game/ui/`: input, dialog, suara, dan getar.

Warna tiap ubin ada di `src/game/render/palette.ts`.

## Mengukur performa

Buka dengan `?debug` di akhir alamat untuk melihat FPS, frame terlama, waktu kerja per frame, dan tingkat kualitas. Jika FPS turun di bawah sekitar 57, game otomatis mengurangi resolusi dan jumlah partikel.
