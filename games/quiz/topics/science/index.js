import { SCIENCE_DATA } from './data.js';
import { shuffle } from '../../js/engine.js';

const CATEGORY_LABELS = {
  all: { id: 'Semua Bidang', en: 'All Categories' },
  physics: { id: 'Fisika', en: 'Physics' },
  chemistry: { id: 'Kimia', en: 'Chemistry' },
  biology: { id: 'Biologi', en: 'Biology' },
  astronomy: { id: 'Astronomi', en: 'Astronomy' },
  earth: { id: 'Bumi & Alam', en: 'Earth & Nature' },
};

export const scienceTopic = {
  id: 'science',
  status: 'active',
  icon: '🔬',
  title: {
    id: 'Sains & Alam',
    en: 'Science & Nature',
  },
  description: {
    id: 'Uji wawasanmu seputar fisika, kimia, biologi, astronomi, dan bumi dengan 60 soal pilihan.',
    en: 'Test your knowledge of physics, chemistry, biology, astronomy, and Earth with 60 curated questions.',
  },
  items: SCIENCE_DATA,
  regions: ['all', 'physics', 'chemistry', 'biology', 'astronomy', 'earth'],
  difficulties: ['all', 'easy', 'medium', 'hard'],
  categoryLabelKey: 'categoryLabel',

  getCategoryLabel(key, lang = 'id') {
    return CATEGORY_LABELS[key]?.[lang] ?? CATEGORY_LABELS[key]?.en ?? key;
  },

  getAvailableCountLabel(count, lang = 'id') {
    if (count === 0) {
      return lang === 'en'
        ? 'No questions match this filter'
        : 'Tidak ada soal yang cocok dengan filter ini';
    }
    return lang === 'en' ? `${count} questions available` : `Tersedia ${count} soal`;
  },

  filterItems({ region = 'all', difficulty = 'all' } = {}) {
    return SCIENCE_DATA.filter((item) => {
      const categoryMatch = region === 'all' || item.region === region;
      const diffMatch = difficulty === 'all' || item.difficulty === difficulty;
      return categoryMatch && diffMatch;
    });
  },

  generateChoices(item, rng = Math.random) {
    const choices = [
      { key: 'correct', label: { id: item.answer.id, en: item.answer.en } },
      ...item.distractors.id.map((_, idx) => ({
        key: `d-${idx}`,
        label: {
          id: item.distractors.id[idx],
          en: item.distractors.en[idx],
        },
      })),
    ];
    return shuffle(choices, rng);
  },

  getQuestionPrompt(item, lang = 'id') {
    return item.question[lang] ?? item.question.en;
  },

  getSubjectLabel() {
    return null;
  },

  getCorrectAnswer(item, lang = 'id') {
    return item.answer[lang] ?? item.answer.en;
  },

  getAnswerKey(choiceOrItem) {
    return choiceOrItem?.key ?? 'correct';
  },

  getChoiceLabel(choiceObj, lang = 'id') {
    return choiceObj.label[lang] ?? choiceObj.label.en;
  },

  getAnswerAliases(item, lang = 'id') {
    const otherLang = lang === 'id' ? 'en' : 'id';
    return [item.answer[otherLang], ...(item.aliases ?? [])].filter(Boolean);
  },

  getVisual(item) {
    return item.icon ?? '🔬';
  },

  getReviewLabel(item, lang = 'id') {
    return item.question[lang] ?? item.question.en;
  },

  getTextPlaceholder(lang = 'id') {
    return lang === 'en'
      ? 'Type your answer (EN / ID)...'
      : 'Ketik jawabanmu (ID / EN)...';
  },

  getInputHint(lang = 'id') {
    return lang === 'en'
      ? 'You can answer in English or Indonesian'
      : 'Kamu bisa menjawab dalam Bahasa Indonesia atau Bahasa Inggris';
  },

  getOfficialAnswerLabel(answer, lang = 'id') {
    return lang === 'en' ? `Answer: ${answer}` : `Jawaban: ${answer}`;
  },
};
