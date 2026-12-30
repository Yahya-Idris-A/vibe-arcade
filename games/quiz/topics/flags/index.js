import { CAPITALS_DATA } from '../capitals/data.js';
import { codeToFlag } from '../capitals/index.js';

const COUNTRY_ALIASES = {
  AE: ['UAE', 'UEA'],
  BN: ['Brunei'],
  CD: ['Democratic Republic of the Congo', 'DRC', 'Kongo'],
  CG: ['Congo', 'Kongo'],
  CI: ['Ivory Coast'],
  CN: ['Cina', 'PRC'],
  CV: ['Cape Verde'],
  CZ: ['Czech Republic', 'Republik Ceko'],
  DE: ['Deutschland'],
  GB: ['UK', 'Great Britain', 'Britain', 'Inggris'],
  IR: ['Persia'],
  KP: ['Korut'],
  KR: ['Korsel'],
  LA: ['Lao'],
  MK: ['Macedonia'],
  MM: ['Burma'],
  NL: ['Holland'],
  PS: ['State of Palestine'],
  RU: ['Russian Federation'],
  SY: ['Syrian Arab Republic'],
  SZ: ['Swaziland'],
  TL: ['East Timor', 'Timor Timur'],
  TR: ['Turkiye', 'Türkiye'],
  US: ['USA', 'US', 'United States of America', 'AS'],
  VA: ['Vatican', 'Kota Vatikan'],
  VN: ['Viet Nam'],
};

export const flagsTopic = {
  id: 'flags',
  status: 'active',
  icon: '🚩',
  title: {
    id: 'Bendera Negara',
    en: 'World Flags',
  },
  description: {
    id: 'Kenali bendera dari 194 negara di seluruh dunia berdasarkan warna dan simbolnya.',
    en: 'Identify national flags from all 194 sovereign countries around the world.',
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
    return lang === 'en' ? "Which country's flag is this?" : 'Bendera negara apakah ini?';
  },

  getSubjectLabel() {
    return null;
  },

  getCorrectAnswer(item, lang = 'en') {
    return item.country[lang] ?? item.country.en;
  },

  getAnswerKey(item) {
    return item.code;
  },

  getChoiceLabel(item, lang = 'en') {
    return item.country[lang] ?? item.country.en;
  },

  getAnswerAliases(item, lang = 'id') {
    const otherLang = lang === 'id' ? 'en' : 'id';
    const otherName = item.country[otherLang];
    const extras = COUNTRY_ALIASES[item.code] ?? [];
    return [otherName, ...extras].filter(Boolean);
  },

  getVisual(item) {
    return {
      type: 'flag-image',
      src: `https://flagcdn.com/w320/${item.code.toLowerCase()}.png`,
      fallbackEmoji: codeToFlag(item.code),
      alt: '',
    };
  },

  getReviewLabel(item, lang = 'en') {
    return item.country[lang] ?? item.country.en;
  },

  getTextPlaceholder(lang = 'id') {
    return lang === 'en'
      ? 'Type country name (EN / ID)...'
      : 'Ketik nama negara (ID / EN)...';
  },

  getInputHint(lang = 'id') {
    return lang === 'en'
      ? 'You can type the country name in English or Indonesian'
      : 'Kamu bisa mengetik nama negara dalam Bahasa Indonesia atau Inggris';
  },

  getOfficialAnswerLabel(answer, lang = 'id') {
    return lang === 'en' ? `Country: ${answer}` : `Negara: ${answer}`;
  },
};
