import { CAPITALS_DATA } from './data.js';

export function codeToFlag(isoCode) {
  if (!isoCode || isoCode.length !== 2) return '🏳️';
  const base = 0x1f1e6;
  return [...isoCode.toUpperCase()]
    .map((char) => String.fromCodePoint(base + char.charCodeAt(0) - 65))
    .join('');
}

export const capitalsTopic = {
  id: 'capitals',
  status: 'active',
  icon: '🌍',
  title: {
    id: 'Ibukota Negara',
    en: 'World Capitals',
  },
  description: {
    id: 'Uji pengetahuanmu tentang ibukota dari 194 negara di seluruh dunia.',
    en: 'Test your knowledge of capital cities across all 194 sovereign countries.',
  },
  items: CAPITALS_DATA,
  regions: ['all', 'asia', 'europe', 'africa', 'north-america', 'south-america', 'oceania'],
  difficulties: ['all', 'easy', 'medium', 'hard'],

  filterItems({ region = 'all', difficulty = 'all' } = {}) {
    return CAPITALS_DATA.filter((item) => {
      const regionMatch = region === 'all' || item.region === region;
      const diffMatch = difficulty === 'all' || item.difficulty === difficulty;
      return regionMatch && diffMatch;
    });
  },

  getQuestionPrompt(item, lang) {
    const countryName = item.country[lang] ?? item.country.en;
    return lang === 'en'
      ? `What is the capital of ${countryName}?`
      : `Apa ibukota dari ${countryName}?`;
  },

  getSubjectLabel(item, lang) {
    return item.country[lang] ?? item.country.en;
  },

  getCorrectAnswer(item) {
    return item.capital;
  },

  getAnswerKey(item) {
    return item.capital;
  },

  getChoiceLabel(item) {
    return item.capital;
  },

  getAnswerAliases(item) {
    return item.aliases ?? [];
  },

  getVisual(item) {
    return codeToFlag(item.code);
  },

  getReviewLabel(item, lang = 'id') {
    return item.country[lang] ?? item.country.en;
  },

  getTextPlaceholder(lang = 'id') {
    return lang === 'en'
      ? 'Type capital city (in English)...'
      : 'Ketik nama ibukota (Bahasa Inggris)...';
  },

  getInputHint(lang = 'id') {
    return lang === 'en'
      ? 'Capital city names are in English'
      : 'Nama ibukota menggunakan istilah Bahasa Inggris';
  },

  getOfficialAnswerLabel(answer, lang = 'id') {
    return lang === 'en' ? `Capital (EN): ${answer}` : `Ibukota (EN): ${answer}`;
  },
};
