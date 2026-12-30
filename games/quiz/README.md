# AtlasQuiz — Aplikasi Quiz Pengetahuan Umum

**AtlasQuiz** adalah aplikasi web quiz pengetahuan umum yang ringan, responsif, dan dibangun menggunakan **HTML, CSS, dan Vanilla JavaScript (Native ES Modules)** tanpa *build step* atau ketergantungan framework eksternal.

---

## Topik yang Tersedia

1. 🌍 **Ibukota Negara (*World Capitals*)** — 194 negara di seluruh dunia, dibagi ke dalam 6 benua dan 3 tingkat kesulitan (*Mudah*, *Sedang*, *Sulit*). Nama negara mengikuti bahasa tampilan (`ID`/`EN`), sedangkan nama ibukota selalu menggunakan istilah Bahasa Inggris.
2. 🚩 **Bendera Negara (*World Flags*)** — 194 bendera negara dengan gambar tajam dari FlagCDN serta *fallback* otomatis ke emoji bendera saat offline.
3. 💱 **Mata Uang Dunia (*World Currencies*)** — 194 negara dengan pilihan ganda berbasis satuan mata uang (tanpa bocoran nama negara atau kode ISO), serta ketik jawaban yang menerima nama satuan, nama resmi lengkap, maupun kode ISO 3 huruf (mis. `IDR`, `JPY`, `EUR`).
4. 🔬 **Sains & Alam (*Science & Nature*)** — 60 soal terkurasi dalam 5 bidang (*Fisika*, *Kimia*, *Biologi*, *Astronomi*, dan *Bumi & Alam*) lengkap dengan pengecoh relevan per soal.

---

## Fitur Utama

- **Dua Mode Jawaban**:
  - **Pilihan Ganda (4 Opsi)** — mendukung klik maupun shortcut keyboard angka `1`–`4`.
  - **Ketik Jawaban** — pencocokan toleran (tidak peka huruf besar/kecil, mengabaikan tanda baca/diakritik seperti `Bogota` = `Bogotá`, serta mendukung alias dan jawaban dwibahasa pada topik tertentu).
- **Filter Fleksibel**: Filter berdasarkan wilayah/benua atau bidang ilmu, tingkat kesulitan (*Mudah*, *Sedang*, *Sulit*, *Semua*), dan jumlah soal (`10`, `20`, `30`, atau `Semua`).
- **Dwibahasa (`ID` / `EN`)**: Tombol ganti bahasa di header yang langsung memperbarui seluruh antarmuka (bahkan di tengah sesi quiz tanpa mereset progres).
- **Tema Terang & Gelap**: Mengikuti preferensi sistem secara otomatis dan dapat diubah manual lewat tombol tema di pojok kanan atas.
- **Review & Ulangi yang Salah**: Ringkasan skor, akurasi, daftar seluruh jawaban, serta tombol **Ulangi yang Salah** untuk melatih soal yang belum tepat.
- **Skor Terbaik Lokal**: Menyimpan persentase skor terbaik per topik secara lokal di `localStorage` browser.

---

## Cara Menjalankan Aplikasi

Karena aplikasi menggunakan **Native ES Modules** (`<script type="module">`), browser mewajibkan file dibuka melalui server HTTP lokal (bukan `file://` langsung).

### Menggunakan Python (Direkomendasikan)

```bash
cd games/quiz
python3 -m http.server 8000
```

Kemudian buka browser dan kunjungi:

```text
http://localhost:8000
```

*(Alternatif lain: gunakan ekstensi **Live Server** di VS Code atau jalankan `npx serve .`.)*

---

## Cara Menggunakan

1. **Pilih Topik**: Di halaman beranda, klik salah satu kartu topik (*Ibukota Negara*, *Bendera Negara*, *Mata Uang Dunia*, atau *Sains & Alam*).
2. **Atur Quiz**:
   - Pilih **Mode Jawaban** (*Pilihan Ganda* atau *Ketik Jawaban*).
   - Pilih **Wilayah / Benua** atau **Bidang / Kategori**.
   - Pilih **Tingkat Kesulitan** dan **Jumlah Soal**. Jumlah soal yang tersedia akan tampil secara otomatis.
   - Klik **Mulai Quiz**.
3. **Jawab Soal**:
   - Pada **Pilihan Ganda**, klik salah satu opsi atau tekan tombol angka `1`–`4` di keyboard, lalu tekan `Enter` (atau klik tombol lanjut) untuk ke soal berikutnya.
   - Pada **Ketik Jawaban**, ketik jawaban lalu tekan `Enter` atau klik **Periksa**, lalu tekan `Enter` lagi untuk lanjut.
4. **Lihat Hasil**: Setelah selesai, tinjau ringkasan jawabanmu. Jika ada kesalahan, klik **Ulangi yang Salah** untuk langsung berlatih ulang pada soal tersebut.

---

## Menjalankan Unit Test

Aplikasi dilengkapi unit test berbasis built-in test runner Node.js (tanpa perlu `npm install`):

```bash
node --test tests/quiz.test.js
```

---

## Struktur Proyek

```text
quiz/
├── index.html                  # Kerangka HTML5 & header kontrol (bahasa & tema)
├── README.md                   # Dokumentasi aplikasi & panduan penggunaan
├── css/
│   └── styles.css              # Styling responsif dengan dukungan light/dark mode
├── js/
│   ├── app.js                  # State management, event listener, & shortcut keyboard
│   ├── engine.js               # Mesin quiz generik (acak, pilihan ganda, normalisasi teks)
│   ├── i18n.js                 # Kamus terjemahan UI (ID & EN)
│   └── ui.js                   # Renderer DOM untuk Home, Setup, Quiz, dan Result
├── topics/
│   ├── registry.js             # Pendaftaran semua topik aktif
│   ├── capitals/               # Topik Ibukota Negara (194 negara)
│   ├── flags/                  # Topik Bendera Negara (194 negara)
│   ├── currencies/             # Topik Mata Uang Dunia (194 negara)
│   └── science/                # Topik Sains & Alam (60 soal)
└── tests/
    └── quiz.test.js            # Unit test integritas dataset & logika quiz
```
