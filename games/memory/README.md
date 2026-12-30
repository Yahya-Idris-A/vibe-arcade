# Memori Sulap

Permainan mencari pasangan kartu di panggung sulap, untuk satu atau dua pemain. Dibuat dengan Astro, TypeScript, dan Canvas 2D, tanpa library runtime.

## Menjalankan

```bash
npm install
npm run dev      # http://localhost:4321
npm run build    # typecheck lalu hasil statis di dist/
npm test
```

## Aturan

- Buka dua kartu per giliran. Jika gambarnya sama, keduanya tetap terbuka. Jika beda, keduanya menutup sendiri.
- Tingkat Mudah berisi 12 kartu, Sedang 20, dan Sulit 30.
- **Sendiri:** rekor per tingkat adalah langkah paling sedikit. Jika langkahnya sama, waktu tercepat yang menang.
- **2 pemain:** pasangan cocok memberi satu poin dan giliran tambahan. Jika salah, giliran berpindah.

## Kontrol

| Tombol | Aksi |
|---|---|
| Panah | Pindah kartu |
| Enter atau spasi | Buka kartu |
| `N` | Game baru |
| `M` | Suara nyala atau mati |

Permainan tersimpan otomatis di browser.

## Struktur

- `src/game/engine/`: aturan permainan, tanpa DOM.
- `src/game/render/`: animasi. `sprites.ts` menggambar semua kartu sekali di awal, lalu `renderer.ts` hanya menyalin bagian layar yang berubah. Saat tidak ada yang bergerak, tidak ada frame yang digambar.
- `src/game/ui/`: tombol kartu, dialog, suara, dan getar.

## Menambah tema

Tambahkan entri di `src/game/themes.ts` dengan 15 atau 16 nama ikon dari [Fluent Emoji Flat](https://icon-sets.iconify.design/fluent-emoji-flat/), dan tambahkan id-nya ke tipe `ThemeId`. Gambarnya otomatis masuk ke hasil build, dan `npm test` memeriksa nama ikon yang salah.

## Mengukur performa

Buka dengan `?debug` di akhir alamat untuk melihat FPS, frame terlama, waktu kerja per frame, dan tingkat kualitas. Angkanya hanya berubah saat ada animasi.

Game menyesuaikan diri dengan dua cara: mengurangi resolusi dan partikel jika FPS turun di bawah sekitar 57, dan menggambar tiap dua refresh di layar di atas 100 Hz yang tidak terkejar, supaya jarak antar frame rata.

## Lisensi gambar

Gambar kartu berasal dari Fluent Emoji oleh Microsoft, berlisensi MIT. Teksnya ada di `public/icons/LICENSE.txt`.
