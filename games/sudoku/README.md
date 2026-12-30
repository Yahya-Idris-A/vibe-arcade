# Sudoku Web

Game Sudoku berbasis web yang dibuat dengan TypeScript dan Vite, tanpa framework UI. Setiap papan dibuat secara acak dan dijamin hanya memiliki satu solusi.

## Fitur

- **Empat tingkat kesulitan:** Mudah, Sedang, Sulit, dan Ahli.
- **Mode catatan** untuk menandai kandidat angka. Catatan di baris, kolom, dan kotak yang sama terhapus otomatis saat angkanya diisi.
- **Penanda visual** untuk sel terpilih, area terkait, angka yang sama, dan angka yang konflik.
- **Petunjuk, hapus, dan undo** (hingga 200 langkah).
- **Timer, jeda, dan penghitung kesalahan.**
- **Penyimpanan otomatis:** permainan dapat dilanjutkan setelah halaman ditutup.
- **Tema terang dan gelap** yang mengikuti pengaturan sistem dan dapat diganti manual.
- **Tampilan responsif** untuk desktop dan ponsel.

## Menjalankan

Membutuhkan Node.js 18, 20, atau 22 ke atas.

```bash
npm install
npm run dev
```

Buka alamat yang muncul di terminal (bawaannya `http://localhost:5173`).

| Perintah | Fungsi |
| --- | --- |
| `npm run dev` | Menjalankan server pengembangan |
| `npm run build` | Memeriksa tipe, lalu membuat versi produksi di `dist/` |
| `npm run preview` | Menjalankan hasil build secara lokal |
| `npm test` | Menjalankan pengujian dengan Vitest |

## Cara bermain

Isi semua sel kosong agar setiap baris, kolom, dan kotak 3×3 berisi angka 1 sampai 9 tanpa pengulangan. Pilih sebuah sel, lalu masukkan angka lewat tombol di layar atau keyboard.

| Tombol | Aksi |
| --- | --- |
| `1`–`9` | Mengisi angka atau catatan |
| Panah atau `W` `A` `S` `D` | Memindahkan sel terpilih |
| `N` atau `Spasi` | Mengaktifkan atau mematikan mode catatan |
| `Delete` atau `Backspace` | Menghapus isi sel |
| `Ctrl+Z` / `Cmd+Z` | Undo |

## Tingkat kesulitan

| Tingkat | Target angka awal |
| --- | --- |
| Mudah | 38 |
| Sedang | 32 |
| Sulit | 26 |
| Ahli | 22 |

Jumlah sebenarnya bisa sedikit lebih banyak, karena angka hanya dihapus jika solusi papan tetap tunggal.

## Struktur proyek

```text
src/
├── engine/   Pembuat papan dan solver
├── state/    State permainan, riwayat undo, dan penyimpanan
├── styles/   Gaya tampilan dan palet warna
├── types/    Tipe data bersama
├── ui/       Papan, kontrol, dialog, dan keyboard
└── main.ts   Titik masuk aplikasi
tests/        Pengujian engine dan state
```

## Mengubah warna

Palet didefinisikan sebagai variabel CSS di bagian atas `src/styles/main.css`. Setiap warna memakai `light-dark(terang, gelap)`, jadi kedua tema diatur di satu tempat:

```css
--accent: light-dark(#3f7373, #86b5aa);
```

`light-dark()` membutuhkan browser modern: Chrome 123, Firefox 120, Safari 17.5, atau yang lebih baru.
