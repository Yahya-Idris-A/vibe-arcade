import test from 'node:test';
import assert from 'node:assert/strict';

import { CAPITALS_DATA } from '../topics/capitals/data.js';
import { capitalsTopic, codeToFlag } from '../topics/capitals/index.js';
import { flagsTopic } from '../topics/flags/index.js';
import { currenciesTopic, CURRENCIES_DATA } from '../topics/currencies/index.js';
import { scienceTopic, } from '../topics/science/index.js';
import { SCIENCE_DATA } from '../topics/science/data.js';
import { TOPICS, getTopicById } from '../topics/registry.js';
import {
  checkTextAnswer,
  createQuizSession,
  createRetrySession,
  generateChoices,
  normalizeAnswer,
} from '../js/engine.js';

const VALID_REGIONS = new Set([
  'asia',
  'europe',
  'africa',
  'north-america',
  'south-america',
  'oceania',
]);

const VALID_DIFFICULTIES = new Set(['easy', 'medium', 'hard']);

test('Dataset integrity: 194 countries with unique codes and valid fields', () => {
  assert.equal(CAPITALS_DATA.length, 194);
  assert.equal(CAPITALS_DATA.some((c) => c.code === 'IL'), false);

  const codes = new Set();
  const regionCounts = new Map();

  for (const entry of CAPITALS_DATA) {
    assert.match(entry.code, /^[A-Z]{2}$/, `Invalid ISO code: ${entry.code}`);
    assert.equal(codes.has(entry.code), false, `Duplicate ISO code: ${entry.code}`);
    codes.add(entry.code);

    assert.ok(entry.country?.id?.trim(), `Missing Indonesian country name for ${entry.code}`);
    assert.ok(entry.country?.en?.trim(), `Missing English country name for ${entry.code}`);
    assert.ok(entry.capital?.trim(), `Missing capital for ${entry.code}`);
    assert.ok(Array.isArray(entry.aliases), `Aliases must be an array for ${entry.code}`);
    assert.ok(VALID_REGIONS.has(entry.region), `Invalid region ${entry.region} for ${entry.code}`);
    assert.ok(
      VALID_DIFFICULTIES.has(entry.difficulty),
      `Invalid difficulty ${entry.difficulty} for ${entry.code}`
    );

    regionCounts.set(entry.region, (regionCounts.get(entry.region) ?? 0) + 1);
  }

  for (const region of VALID_REGIONS) {
    assert.ok((regionCounts.get(region) ?? 0) >= 4, `Region ${region} must have at least 4 entries`);
  }
});

test('Bilingual country names with English capital names', () => {
  const egypt = CAPITALS_DATA.find((c) => c.code === 'EG');
  assert.equal(egypt.country.id, 'Mesir');
  assert.equal(egypt.country.en, 'Egypt');
  assert.equal(egypt.capital, 'Cairo');

  const japan = CAPITALS_DATA.find((c) => c.code === 'JP');
  assert.equal(japan.country.id, 'Jepang');
  assert.equal(japan.country.en, 'Japan');
  assert.equal(japan.capital, 'Tokyo');

  assert.equal(capitalsTopic.getQuestionPrompt(egypt, 'id'), 'Apa ibukota dari Mesir?');
  assert.equal(capitalsTopic.getQuestionPrompt(egypt, 'en'), 'What is the capital of Egypt?');
  assert.equal(codeToFlag('ID'), '🇮🇩');
});

test('normalizeAnswer and checkTextAnswer handle case, diacritics, punctuation, and aliases', () => {
  assert.equal(normalizeAnswer('  Tokyo  '), 'tokyo');
  assert.equal(normalizeAnswer('Bogotá'), 'bogota');
  assert.equal(normalizeAnswer('Washington, D.C.'), 'washington dc');
  assert.equal(normalizeAnswer("N'Djamena"), 'ndjamena');
  assert.equal(normalizeAnswer('Port-au-Prince'), 'port au prince');

  assert.deepEqual(checkTextAnswer('tokyo', 'Tokyo'), { isCorrect: true, matchedViaAlias: false });
  assert.deepEqual(checkTextAnswer('Bogota', 'Bogotá'), { isCorrect: true, matchedViaAlias: false });
  assert.deepEqual(checkTextAnswer('Washington DC', 'Washington, D.C.'), {
    isCorrect: true,
    matchedViaAlias: false,
  });
  assert.deepEqual(checkTextAnswer('Kiev', 'Kyiv', ['Kiev']), {
    isCorrect: true,
    matchedViaAlias: true,
  });
  assert.deepEqual(checkTextAnswer('Cape Town', 'Pretoria', ['Cape Town', 'Bloemfontein']), {
    isCorrect: true,
    matchedViaAlias: true,
  });
  assert.deepEqual(checkTextAnswer('', 'Tokyo'), { isCorrect: false, matchedViaAlias: false });
  assert.deepEqual(checkTextAnswer('Osaka', 'Tokyo'), { isCorrect: false, matchedViaAlias: false });
});

test('generateChoices always returns 4 unique choices including the correct capital', () => {
  for (const item of CAPITALS_DATA) {
    const choices = generateChoices(item, CAPITALS_DATA, 4);
    assert.equal(choices.length, 4);
    assert.equal(new Set(choices).size, 4);
    assert.ok(choices.includes(item.capital));
  }
});

test('Topic registry and quiz session creation & retry mistakes', () => {
  assert.ok(TOPICS.length >= 2);
  assert.equal(getTopicById('capitals')?.status, 'active');

  const session = createQuizSession(capitalsTopic, {
    mode: 'multiple-choice',
    region: 'south-america',
    difficulty: 'easy',
    count: 10,
  });

  assert.ok(session.questions.length > 0 && session.questions.length <= 10);
  for (const q of session.questions) {
    assert.equal(q.item.region, 'south-america');
    assert.equal(q.item.difficulty, 'easy');
    assert.equal(q.choices.length, 4);
  }

  session.answers = session.questions.map((q, idx) => ({
    item: q.item,
    userAnswer: idx === 0 ? 'Wrong' : q.item.capital,
    isCorrect: idx !== 0,
    matchedViaAlias: false,
  }));

  const retry = createRetrySession(capitalsTopic, session);
  assert.equal(retry.questions.length, 1);
  assert.equal(retry.questions[0].item.code, session.questions[0].item.code);
});

test('World Flags topic: registration, visual, and non-spoilering prompt', () => {
  const topic = getTopicById('flags');
  assert.equal(topic?.status, 'active');
  assert.equal(topic.items.length, 194);

  const egypt = CAPITALS_DATA.find((c) => c.code === 'EG');
  assert.equal(flagsTopic.getSubjectLabel(egypt, 'id'), null);
  assert.equal(flagsTopic.getQuestionPrompt(egypt, 'id'), 'Bendera negara apakah ini?');
  assert.equal(flagsTopic.getQuestionPrompt(egypt, 'en'), "Which country's flag is this?");

  const visual = flagsTopic.getVisual(egypt);
  assert.equal(visual.type, 'flag-image');
  assert.equal(visual.src, 'https://flagcdn.com/w320/eg.png');
  assert.equal(visual.fallbackEmoji, '🇪🇬');
  assert.equal(visual.alt, '');
});

test('World Flags topic: bilingual text answer matching and aliases', () => {
  const egypt = CAPITALS_DATA.find((c) => c.code === 'EG');
  assert.deepEqual(
    checkTextAnswer('mesir', flagsTopic.getCorrectAnswer(egypt, 'id'), flagsTopic.getAnswerAliases(egypt, 'id')),
    { isCorrect: true, matchedViaAlias: false }
  );
  assert.deepEqual(
    checkTextAnswer('Egypt', flagsTopic.getCorrectAnswer(egypt, 'id'), flagsTopic.getAnswerAliases(egypt, 'id')),
    { isCorrect: true, matchedViaAlias: true }
  );

  const us = CAPITALS_DATA.find((c) => c.code === 'US');
  assert.deepEqual(
    checkTextAnswer('USA', flagsTopic.getCorrectAnswer(us, 'id'), flagsTopic.getAnswerAliases(us, 'id')),
    { isCorrect: true, matchedViaAlias: true }
  );

  const uk = CAPITALS_DATA.find((c) => c.code === 'GB');
  assert.deepEqual(
    checkTextAnswer('Inggris', flagsTopic.getCorrectAnswer(uk, 'en'), flagsTopic.getAnswerAliases(uk, 'en')),
    { isCorrect: true, matchedViaAlias: true }
  );

  const china = CAPITALS_DATA.find((c) => c.code === 'CN');
  assert.deepEqual(
    checkTextAnswer('Cina', flagsTopic.getCorrectAnswer(china, 'id'), flagsTopic.getAnswerAliases(china, 'id')),
    { isCorrect: true, matchedViaAlias: true }
  );
});

test('World Flags topic: multiple choice session, localized choice labels, and retry', () => {
  const session = createQuizSession(flagsTopic, {
    mode: 'multiple-choice',
    region: 'asia',
    difficulty: 'easy',
    count: 10,
  });

  assert.equal(session.questions.length, 10);
  for (const q of session.questions) {
    assert.equal(q.item.region, 'asia');
    assert.equal(q.item.difficulty, 'easy');
    assert.equal(q.choiceItems.length, 4);

    const keys = q.choiceItems.map((c) => flagsTopic.getAnswerKey(c));
    assert.equal(new Set(keys).size, 4);
    assert.ok(keys.includes(q.item.code));

    const idLabels = q.choiceItems.map((c) => flagsTopic.getChoiceLabel(c, 'id'));
    const enLabels = q.choiceItems.map((c) => flagsTopic.getChoiceLabel(c, 'en'));
    assert.equal(idLabels.length, 4);
    assert.equal(enLabels.length, 4);
  }

  session.answers = session.questions.map((q, idx) => ({
    item: q.item,
    selectedKey: idx < 2 ? 'XX' : q.item.code,
    userAnswer: idx < 2 ? 'Wrong' : flagsTopic.getChoiceLabel(q.item, 'id'),
    isCorrect: idx >= 2,
    matchedViaAlias: false,
  }));

  const retry = createRetrySession(flagsTopic, session);
  assert.equal(retry.questions.length, 2);
});

test('World Currencies topic: dataset completeness and validity for all 194 countries', () => {
  const topic = getTopicById('currencies');
  assert.equal(topic?.status, 'active');
  assert.equal(CURRENCIES_DATA.length, 194);

  for (const entry of CURRENCIES_DATA) {
    assert.ok(entry.currencyName?.trim(), `Missing currencyName for ${entry.code}`);
    assert.ok(entry.currencyUnit?.trim(), `Missing currencyUnit for ${entry.code}`);
    assert.match(entry.currencyCode, /^[A-Z]{3}$/, `Invalid currencyCode for ${entry.code}`);
    assert.ok(entry.currencySymbol?.trim(), `Missing currencySymbol for ${entry.code}`);
    assert.ok(Array.isArray(entry.currencyAliases), `Missing currencyAliases for ${entry.code}`);
  }

  const zwItem = CURRENCIES_DATA.find((c) => c.code === 'ZW');
  assert.equal(currenciesTopic.getChoiceLabel(zwItem), 'ZiG');
  assert.equal(currenciesTopic.getChoiceLabel(zwItem).includes('Zimbabwe'), false);
  assert.equal(currenciesTopic.getChoiceLabel(zwItem).includes('ZWG'), false);

  const jpItem = CURRENCIES_DATA.find((c) => c.code === 'JP');
  assert.equal(currenciesTopic.getChoiceLabel(jpItem), 'Yen');
  assert.equal(currenciesTopic.getChoiceLabel(jpItem).includes('Japan'), false);
  assert.equal(currenciesTopic.getChoiceLabel(jpItem).includes('JPY'), false);
});

test('World Currencies topic: text answer matching with unit, full name, and ISO code', () => {
  const idItem = CURRENCIES_DATA.find((c) => c.code === 'ID');
  assert.deepEqual(
    checkTextAnswer(
      'Rupiah',
      currenciesTopic.getCorrectAnswer(idItem),
      currenciesTopic.getAnswerAliases(idItem)
    ),
    { isCorrect: true, matchedViaAlias: false }
  );
  assert.deepEqual(
    checkTextAnswer(
      'Indonesian Rupiah',
      currenciesTopic.getCorrectAnswer(idItem),
      currenciesTopic.getAnswerAliases(idItem)
    ),
    { isCorrect: true, matchedViaAlias: true }
  );
  assert.deepEqual(
    checkTextAnswer(
      'idr',
      currenciesTopic.getCorrectAnswer(idItem),
      currenciesTopic.getAnswerAliases(idItem)
    ),
    { isCorrect: true, matchedViaAlias: true }
  );
  assert.deepEqual(
    checkTextAnswer(
      'Ringgit',
      currenciesTopic.getCorrectAnswer(idItem),
      currenciesTopic.getAnswerAliases(idItem)
    ),
    { isCorrect: false, matchedViaAlias: false }
  );
});

test('World Currencies topic: multiple choice avoids duplicate units (Euro/Franc/Dollar) and supports retry', () => {
  for (const region of ['europe', 'africa']) {
    const session = createQuizSession(currenciesTopic, {
      mode: 'multiple-choice',
      region,
      difficulty: 'all',
      count: 20,
    });

    assert.equal(session.questions.length, 20);
    for (const q of session.questions) {
      assert.equal(q.choiceItems.length, 4);
      const units = q.choiceItems.map((c) => currenciesTopic.getChoiceLabel(c));
      assert.equal(new Set(units).size, 4, `Duplicate currency unit in choices: ${units}`);
      assert.ok(units.includes(q.item.currencyUnit));
      for (const u of units) {
        assert.equal(/\([A-Z]{3}\)/.test(u), false, `Choice should not expose ISO code: ${u}`);
      }
    }
  }

  const session = createQuizSession(currenciesTopic, {
    mode: 'multiple-choice',
    region: 'europe',
    difficulty: 'all',
    count: 10,
  });
  session.answers = session.questions.map((q, idx) => ({
    item: q.item,
    selectedKey: idx < 3 ? 'XXX' : q.item.currencyUnit,
    userAnswer: idx < 3 ? 'Wrong' : currenciesTopic.getChoiceLabel(q.item),
    isCorrect: idx >= 3,
    matchedViaAlias: false,
  }));

  const retry = createRetrySession(currenciesTopic, session);
  assert.equal(retry.questions.length, 3);
});

test('Science & Nature topic: 60 curated questions with valid categories, difficulties, and unique distractors', () => {
  const topic = getTopicById('science');
  assert.equal(topic?.status, 'active');
  assert.equal(SCIENCE_DATA.length, 60);

  const ids = new Set();
  const categoryCounts = new Map();
  const validCategories = new Set(['physics', 'chemistry', 'biology', 'astronomy', 'earth']);

  for (const q of SCIENCE_DATA) {
    assert.equal(ids.has(q.id), false, `Duplicate science ID: ${q.id}`);
    ids.add(q.id);
    assert.ok(validCategories.has(q.region), `Invalid category ${q.region} for ${q.id}`);
    assert.ok(['easy', 'medium', 'hard'].includes(q.difficulty), `Invalid difficulty for ${q.id}`);
    assert.ok(q.question.id?.trim() && q.question.en?.trim(), `Missing question for ${q.id}`);
    assert.ok(q.answer.id?.trim() && q.answer.en?.trim(), `Missing answer for ${q.id}`);
    assert.equal(q.distractors.id.length, 3, `Expected 3 ID distractors for ${q.id}`);
    assert.equal(q.distractors.en.length, 3, `Expected 3 EN distractors for ${q.id}`);

    const idSet = new Set([q.answer.id, ...q.distractors.id].map((s) => normalizeAnswer(s)));
    const enSet = new Set([q.answer.en, ...q.distractors.en].map((s) => normalizeAnswer(s)));
    assert.equal(idSet.size, 4, `Duplicate ID options in ${q.id}`);
    assert.equal(enSet.size, 4, `Duplicate EN options in ${q.id}`);

    categoryCounts.set(q.region, (categoryCounts.get(q.region) ?? 0) + 1);
  }

  for (const cat of validCategories) {
    assert.equal(categoryCounts.get(cat), 12, `Expected 12 questions in ${cat}`);
  }
});

test('Science & Nature topic: bilingual text answer matching and aliases', () => {
  const photo = SCIENCE_DATA.find((q) => q.id === 'sci-bio-01');
  assert.deepEqual(
    checkTextAnswer(
      'fotosintesis',
      scienceTopic.getCorrectAnswer(photo, 'id'),
      scienceTopic.getAnswerAliases(photo, 'id')
    ),
    { isCorrect: true, matchedViaAlias: false }
  );
  assert.deepEqual(
    checkTextAnswer(
      'Photosynthesis',
      scienceTopic.getCorrectAnswer(photo, 'id'),
      scienceTopic.getAnswerAliases(photo, 'id')
    ),
    { isCorrect: true, matchedViaAlias: true }
  );

  const water = SCIENCE_DATA.find((q) => q.id === 'sci-che-01');
  assert.deepEqual(
    checkTextAnswer(
      'H2O',
      scienceTopic.getCorrectAnswer(water, 'id'),
      scienceTopic.getAnswerAliases(water, 'id')
    ),
    { isCorrect: true, matchedViaAlias: true }
  );
});

test('Science & Nature topic: category filter, multiple choice session, and retry', () => {
  const session = createQuizSession(scienceTopic, {
    mode: 'multiple-choice',
    region: 'astronomy',
    difficulty: 'easy',
    count: 10,
  });

  assert.equal(session.questions.length, 4);
  for (const q of session.questions) {
    assert.equal(q.item.region, 'astronomy');
    assert.equal(q.item.difficulty, 'easy');
    assert.equal(q.choiceItems.length, 4);
    const keys = q.choiceItems.map((c) => scienceTopic.getAnswerKey(c));
    assert.ok(keys.includes('correct'));
    assert.equal(new Set(keys).size, 4);
  }

  session.answers = session.questions.map((q, idx) => ({
    item: q.item,
    selectedKey: idx === 0 ? 'd-0' : 'correct',
    userAnswer: idx === 0 ? 'Wrong' : scienceTopic.getCorrectAnswer(q.item, 'id'),
    isCorrect: idx !== 0,
    matchedViaAlias: false,
  }));

  const retry = createRetrySession(scienceTopic, session);
  assert.equal(retry.questions.length, 1);
  assert.equal(retry.questions[0].item.id, session.questions[0].item.id);
});
