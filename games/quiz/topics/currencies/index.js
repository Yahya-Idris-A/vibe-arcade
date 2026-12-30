import { CAPITALS_DATA } from '../capitals/data.js';
import { codeToFlag } from '../capitals/index.js';
import { CURRENCY_BY_CODE } from './data.js';

export const CURRENCIES_DATA = CAPITALS_DATA.map((entry) => {
  const currency = CURRENCY_BY_CODE[entry.code];
  return {
    ...entry,
    currencyName: currency.name,
    currencyUnit: currency.unit,
    currencyCode: currency.code,
    currencySymbol: currency.symbol,
    currencyAliases: currency.aliases ?? [],
  };
});

export const currenciesTopic = {
  id: 'currencies',
  status: 'active',
  icon: '💱',
  title: {
    id: 'Mata Uang Dunia',
    en: 'World Currencies',
  },
  description: {
    id: 'Tebak mata uang resmi dari 194 negara di seluruh dunia.',
    en: 'Guess the official currencies of all 194 countries around the world.',
  },
  items: CURRENCIES_DATA,
  regions: ['all', 'asia', 'europe', 'africa', 'north-america', 'south-america', 'oceania'],
  difficulties: ['all', 'easy', 'medium', 'hard'],

  filterItems({ region = 'all', difficulty = 'all' } = {}) {
    return CURRENCIES_DATA.filter((item) => {
      const regionMatch = region === 'all' || item.region === region;
      const diffMatch = difficulty === 'all' || item.difficulty === difficulty;
      return regionMatch && diffMatch;
    });
  },

  getQuestionPrompt(item, lang) {
    const countryName = item.country[lang] ?? item.country.en;
    return lang === 'en'
      ? `What is the official currency of ${countryName}?`
      : `Apa mata uang resmi dari ${countryName}?`;
  },

  getSubjectLabel(item, lang) {
    return item.country[lang] ?? item.country.en;
  },

  getCorrectAnswer(item) {
    return item.currencyUnit;
  },

  getAnswerKey(item) {
    return item.currencyUnit;
  },

  getChoiceLabel(item) {
    return item.currencyUnit;
  },

  getAnswerAliases(item) {
    return [item.currencyName, item.currencyCode, ...item.currencyAliases];
  },

  getVisual(item) {
    return codeToFlag(item.code);
  },

  getReviewLabel(item, lang) {
    return item.country[lang] ?? item.country.en;
  },

  getTextPlaceholder(lang = 'id') {
    return lang === 'en'
      ? 'Type currency name or code (e.g. Yen / JPY)...'
      : 'Ketik nama atau kode mata uang (mis. Yen / JPY)...';
  },

  getInputHint(lang = 'id') {
    return lang === 'en'
      ? 'Use the currency name (in English) or 3-letter ISO code (e.g. IDR, USD, EUR)'
      : 'Gunakan nama mata uang (Bahasa Inggris) atau kode 3 huruf (mis. IDR, USD, EUR)';
  },

  getOfficialAnswerLabel(answer, lang = 'id', item = null) {
    const detail = item ? `${item.currencyUnit} — ${item.currencyName} (${item.currencyCode})` : answer;
    return lang === 'en' ? `Currency: ${detail}` : `Mata uang: ${detail}`;
  },
};
