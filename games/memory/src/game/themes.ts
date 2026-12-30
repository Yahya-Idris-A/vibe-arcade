export type ThemeId = 'sulap' | 'laut' | 'buah' | 'angkasa';

export interface Picture {
  /** Nama ikon di Fluent Emoji Flat. */
  icon: string;
  name: string;
}
export interface Theme { name: string; pictures: readonly Picture[] }

const pictures = (list: Record<string, string>): Picture[] =>
  Object.entries(list).map(([icon, name]) => ({ icon, name }));

/**
 * Tiap tema butuh minimal 15 gambar, sebanyak pasangan di tingkat Sulit.
 * Hindari dua gambar yang warna dan bentuknya mirip dalam satu tema.
 * Permainan tersimpan mengacu pada urutannya, jadi tambahkan gambar baru di akhir.
 */
export const THEMES: Record<ThemeId, Theme> = {
  sulap: {
    name: 'Sulap',
    pictures: pictures({
      'rabbit-face': 'Kelinci', 'top-hat': 'Topi', 'crystal-ball': 'Bola kristal', 'magic-wand': 'Tongkat sulap',
      joker: 'Joker', dove: 'Merpati', key: 'Kunci', crown: 'Mahkota', 'gem-stone': 'Permata', candle: 'Lilin',
      'glowing-star': 'Bintang', balloon: 'Balon', ribbon: 'Pita', 'game-die': 'Dadu', 'crescent-moon': 'Bulan sabit',
      bouquet: 'Buket bunga',
    }),
  },
  laut: {
    name: 'Laut',
    pictures: pictures({
      octopus: 'Gurita', turtle: 'Penyu', 'tropical-fish': 'Ikan tropis', crab: 'Kepiting', dolphin: 'Lumba-lumba',
      shrimp: 'Udang', squid: 'Cumi-cumi', shark: 'Hiu', blowfish: 'Ikan buntal', 'spiral-shell': 'Kerang',
      coral: 'Karang', anchor: 'Jangkar', penguin: 'Penguin', sailboat: 'Perahu layar', 'diving-mask': 'Kacamata selam',
      jellyfish: 'Ubur-ubur',
    }),
  },
  buah: {
    name: 'Buah',
    pictures: pictures({
      strawberry: 'Stroberi', 'kiwi-fruit': 'Kiwi', watermelon: 'Semangka', pineapple: 'Nanas', 'red-apple': 'Apel',
      banana: 'Pisang', grapes: 'Anggur', cherries: 'Ceri', peach: 'Persik', pear: 'Pir', lemon: 'Lemon',
      coconut: 'Kelapa', blueberries: 'Bluberi', melon: 'Melon', avocado: 'Alpukat',
    }),
  },
  angkasa: {
    name: 'Luar angkasa',
    pictures: pictures({
      rocket: 'Roket', alien: 'Alien', 'ringed-planet': 'Planet bercincin', astronaut: 'Astronaut',
      'flying-saucer': 'Piring terbang', sun: 'Matahari', comet: 'Komet', satellite: 'Satelit', telescope: 'Teleskop',
      'milky-way': 'Bimasakti', 'alien-monster': 'Monster', robot: 'Robot', 'shooting-star': 'Bintang jatuh',
      'globe-showing-asia-australia': 'Bumi', 'high-voltage': 'Petir', 'crescent-moon': 'Bulan sabit',
    }),
  },
};

export const THEME_IDS = Object.keys(THEMES) as ThemeId[];

/** Lembar gambar tersusun 4 kolom dan 4 baris. */
export const SHEET_COLS = 4;
