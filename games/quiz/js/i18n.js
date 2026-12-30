export const DEFAULT_LANG = 'id';
const LANG_STORAGE_KEY = 'gk_quiz_lang';

const TRANSLATIONS = {
  id: {
    brandSubtitle: 'Pengetahuan Umum',
    homeAriaLabel: 'Kembali ke Beranda',
    themeToggleAria: 'Ganti tema terang atau gelap',
    allGames: 'Semua game',
    homeTitle: 'Pilih Topik Quiz',
    homeDesc: 'Pilih topik untuk mulai bermain — tersedia Ibukota Negara, Bendera Negara, Mata Uang Dunia, dan Sains & Alam.',
    topicCountLabel: '{count} item',
    bestScoreLabel: 'Skor terbaik: {score}%',
    notPlayedYet: 'Belum dimainkan',
    statusActive: 'Siap Dimainkan',
    statusComingSoon: 'Segera Hadir',
    backToTopics: 'Kembali ke Daftar Topik',
    setupTitle: 'Pengaturan Quiz',
    modeLabel: 'Mode Jawaban',
    modeMultipleChoice: 'Pilihan Ganda (4 Opsi)',
    modeTextInput: 'Ketik Jawaban',
    regionLabel: 'Wilayah / Benua',
    categoryLabel: 'Bidang / Kategori',
    difficultyLabel: 'Tingkat Kesulitan',
    countLabel: 'Jumlah Soal',
    countAll: 'Semua',
    availableCountries: 'Tersedia {count} negara',
    noCountriesMatch: 'Tidak ada negara yang cocok dengan filter ini',
    startQuiz: 'Mulai Quiz',
    region_all: 'Semua Benua',
    region_asia: 'Asia',
    region_europe: 'Eropa',
    region_africa: 'Afrika',
    'region_north-america': 'Amerika Utara',
    'region_south-america': 'Amerika Selatan',
    region_oceania: 'Oseania',
    diff_all: 'Semua',
    diff_easy: 'Mudah',
    diff_medium: 'Sedang',
    diff_hard: 'Sulit',
    questionCounter: 'Soal {current} / {total}',
    scoreLabel: 'Skor: {score}',
    capitalHint: 'Nama ibukota menggunakan istilah Bahasa Inggris',
    textPlaceholder: 'Ketik nama ibukota (Bahasa Inggris)...',
    checkAnswer: 'Periksa',
    nextQuestion: 'Soal Berikutnya',
    finishQuiz: 'Lihat Hasil',
    feedbackCorrect: 'Benar!',
    feedbackCorrectAlias: 'Benar! Nama resmi: {answer}',
    feedbackWrong: 'Kurang tepat. Jawaban yang benar: {answer}',
    resultTitle: 'Hasil Quiz',
    resultAccuracy: 'Akurasi {percent}%',
    tierPerfect: 'Luar biasa! Kamu menguasai seluruh soal dengan sempurna.',
    tierGreat: 'Hebat! Pengetahuanmu tentang ibukota dunia sudah sangat kuat.',
    tierGood: 'Bagus! Terus berlatih untuk meningkatkan skormu.',
    tierKeepGoing: 'Jangan menyerah! Coba ulangi soal yang salah untuk menghafalnya.',
    reviewTitle: 'Ringkasan Jawaban',
    yourAnswer: 'Jawabanmu: {answer}',
    officialCapital: 'Ibukota (EN): {capital}',
    noAnswerGiven: '(kosong)',
    badgeCorrect: 'Benar',
    badgeWrong: 'Salah',
    retryMistakes: 'Ulangi yang Salah ({count})',
    playAgain: 'Main Lagi',
    changeSettings: 'Ubah Pengaturan',
  },
  en: {
    brandSubtitle: 'General Knowledge',
    homeAriaLabel: 'Back to Home',
    themeToggleAria: 'Toggle light or dark theme',
    allGames: 'All games',
    homeTitle: 'Choose a Quiz Topic',
    homeDesc: 'Choose a topic to start playing — World Capitals, World Flags, World Currencies, and Science & Nature are ready.',
    topicCountLabel: '{count} items',
    bestScoreLabel: 'Best score: {score}%',
    notPlayedYet: 'Not played yet',
    statusActive: 'Ready to Play',
    statusComingSoon: 'Coming Soon',
    backToTopics: 'Back to Topics',
    setupTitle: 'Quiz Setup',
    modeLabel: 'Answer Mode',
    modeMultipleChoice: 'Multiple Choice (4 Options)',
    modeTextInput: 'Text Input',
    regionLabel: 'Region / Continent',
    categoryLabel: 'Category',
    difficultyLabel: 'Difficulty',
    countLabel: 'Number of Questions',
    countAll: 'All',
    availableCountries: '{count} countries available',
    noCountriesMatch: 'No countries match this filter',
    startQuiz: 'Start Quiz',
    region_all: 'All Regions',
    region_asia: 'Asia',
    region_europe: 'Europe',
    region_africa: 'Africa',
    'region_north-america': 'North America',
    'region_south-america': 'South America',
    region_oceania: 'Oceania',
    diff_all: 'All',
    diff_easy: 'Easy',
    diff_medium: 'Medium',
    diff_hard: 'Hard',
    questionCounter: 'Question {current} / {total}',
    scoreLabel: 'Score: {score}',
    capitalHint: 'Capital city names are in English',
    textPlaceholder: 'Type capital city (in English)...',
    checkAnswer: 'Check',
    nextQuestion: 'Next Question',
    finishQuiz: 'See Results',
    feedbackCorrect: 'Correct!',
    feedbackCorrectAlias: 'Correct! Official name: {answer}',
    feedbackWrong: 'Not quite. The correct answer is: {answer}',
    resultTitle: 'Quiz Results',
    resultAccuracy: '{percent}% Accuracy',
    tierPerfect: 'Outstanding! You answered every single question correctly.',
    tierGreat: 'Great job! Your world capitals knowledge is very strong.',
    tierGood: 'Nice work! Keep practicing to boost your score.',
    tierKeepGoing: 'Keep going! Try retrying the missed questions to lock them in.',
    reviewTitle: 'Answer Review',
    yourAnswer: 'Your answer: {answer}',
    officialCapital: 'Capital (EN): {capital}',
    noAnswerGiven: '(empty)',
    badgeCorrect: 'Correct',
    badgeWrong: 'Wrong',
    retryMistakes: 'Retry Mistakes ({count})',
    playAgain: 'Play Again',
    changeSettings: 'Change Settings',
  },
};

export function getLanguage() {
  try {
    const saved = globalThis.localStorage?.getItem(LANG_STORAGE_KEY);
    if (saved === 'id' || saved === 'en') {
      return saved;
    }
  } catch {}
  return DEFAULT_LANG;
}

export function setLanguage(lang) {
  const normalized = lang === 'en' ? 'en' : 'id';
  try {
    globalThis.localStorage?.setItem(LANG_STORAGE_KEY, normalized);
  } catch {}
  if (typeof document !== 'undefined') {
    document.documentElement.lang = normalized;
  }
  return normalized;
}

export function t(key, params = {}, lang = getLanguage()) {
  const dict = TRANSLATIONS[lang] ?? TRANSLATIONS[DEFAULT_LANG];
  let template = dict[key] ?? TRANSLATIONS[DEFAULT_LANG][key] ?? key;
  for (const [k, v] of Object.entries(params)) {
    template = template.replaceAll(`{${k}}`, String(v));
  }
  return template;
}
