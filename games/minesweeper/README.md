# Kebun Ranjau

Minesweeper di kebun bunga. Dibuat dengan Astro, TypeScript, dan Canvas 2D, tanpa library runtime.

## Menjalankan

```bash
npm install
npm run dev      # http://localhost:4321
npm run build    # typecheck lalu hasil statis di dist/
npm test
```

## Aturan

| Tingkat | Papan | Ranjau |
|---|---|---|
| Mudah | 9×9 | 10 |
| Sedang | 16×16 | 40 |
| Sulit | 30×16 | 99 |

- Ranjau diacak saat petak pertama dibuka, jadi petak itu dan tetangganya selalu aman. Setelahnya, kadang pemain memang harus menebak.
- Petak berbendera tidak bisa dibuka sebelum benderanya dicabut.
- Rekor adalah waktu tercepat per tingkat.

## Kontrol

| Aksi | Mouse | Sentuhan | Keyboard |
|---|---|---|---|
| Buka petak | Klik kiri | Ketuk | Enter atau spasi |
| Bendera | Klik kanan | Tahan | `F` |
| Geser papan | Seret | Geser satu jari | Panah |
| Zoom | Roda | Cubit | |

Tombol "Bendera" di bawah papan menukar fungsi ketuk dan tahan. `N` membuka dialog game baru dan `M` mematikan suara. Jika petaknya terlalu kecil untuk jari, ketukan memperbesar papan dulu.

Permainan tersimpan otomatis di browser.

## Struktur

- `src/game/engine/`: aturan permainan, tanpa DOM.
- `src/game/render/`: animasi. `board-layer.ts` menyimpan gambar seluruh papan dan hanya menggambar ulang petak yang berubah. `renderer.ts` menyalinnya ke layar lalu menambahkan petak dan partikel yang bergerak. `camera.ts` mengatur geser dan zoom.
- `src/game/ui/`: sentuhan, dialog, suara, dan getar.

Saat tidak ada yang bergerak, tidak ada frame yang digambar.

## Mengukur performa

Buka dengan `?debug` di akhir alamat untuk melihat FPS, frame terlama, waktu kerja per frame, dan tingkat kualitas. Angkanya hanya berubah saat ada animasi.

Game menyesuaikan diri dengan dua cara: mengurangi resolusi dan partikel jika FPS turun di bawah sekitar 57, dan menggambar tiap dua refresh di layar di atas 100 Hz yang tidak terkejar, supaya jarak antar frame rata.
