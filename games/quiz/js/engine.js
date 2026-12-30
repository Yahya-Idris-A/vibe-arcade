export function shuffle(items, rng = Math.random) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function normalizeAnswer(input) {
  return String(input ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’`.]/g, '')
    .replace(/[,/–—-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function checkTextAnswer(userInput, correctAnswer, aliases = []) {
  const normalizedInput = normalizeAnswer(userInput);
  if (!normalizedInput) {
    return { isCorrect: false, matchedViaAlias: false };
  }

  if (normalizedInput === normalizeAnswer(correctAnswer)) {
    return { isCorrect: true, matchedViaAlias: false };
  }

  for (const alias of aliases) {
    if (normalizedInput === normalizeAnswer(alias)) {
      return { isCorrect: true, matchedViaAlias: true };
    }
  }

  return { isCorrect: false, matchedViaAlias: false };
}

export function generateChoices(correctItem, allItems, countOrOptions = 4, rngArg = Math.random) {
  const options =
    typeof countOrOptions === 'object' && countOrOptions !== null
      ? countOrOptions
      : { count: countOrOptions, rng: rngArg };

  const {
    count = 4,
    rng = Math.random,
    getKey = (item) => item.capital,
    returnItems = false,
  } = options;

  const correctKey = normalizeAnswer(getKey(correctItem));
  const seen = new Set([correctKey]);

  const sameRegion = shuffle(
    allItems.filter(
      (item) => item.region === correctItem.region && normalizeAnswer(getKey(item)) !== correctKey
    ),
    rng
  );

  const otherRegions = shuffle(
    allItems.filter(
      (item) => item.region !== correctItem.region && normalizeAnswer(getKey(item)) !== correctKey
    ),
    rng
  );

  const distractors = [];
  for (const candidate of [...sameRegion, ...otherRegions]) {
    const norm = normalizeAnswer(getKey(candidate));
    if (!seen.has(norm)) {
      seen.add(norm);
      distractors.push(returnItems ? candidate : getKey(candidate));
      if (distractors.length >= count - 1) {
        break;
      }
    }
  }

  return shuffle([returnItems ? correctItem : getKey(correctItem), ...distractors], rng);
}

function buildQuestions(items, topic, mode, rng = Math.random) {
  return items.map((item) => {
    if (mode !== 'multiple-choice') {
      return { item, choiceItems: [], choices: [] };
    }

    if (typeof topic.generateChoices === 'function') {
      const choiceItems = topic.generateChoices(item, rng);
      return {
        item,
        choiceItems,
        choices: choiceItems.map((candidate) =>
          topic.getChoiceLabel ? topic.getChoiceLabel(candidate, 'en') : String(candidate)
        ),
      };
    }

    const choiceItems = generateChoices(item, topic.items, {
      count: 4,
      rng,
      getKey: (candidate) => (topic.getAnswerKey ? topic.getAnswerKey(candidate) : candidate.code),
      returnItems: true,
    });

    return {
      item,
      choiceItems,
      choices: choiceItems.map((candidate) =>
        topic.getCorrectAnswer ? topic.getCorrectAnswer(candidate, 'en') : candidate.capital
      ),
    };
  });
}

export function createQuizSession(topic, config, rng = Math.random) {
  const filtered = topic.filterItems(config);
  const shuffled = shuffle(filtered, rng);
  const limit = config.count === 'all' ? shuffled.length : Math.min(Number(config.count), shuffled.length);
  const selected = shuffled.slice(0, limit);

  return {
    topicId: topic.id,
    config: { ...config },
    questions: buildQuestions(selected, topic, config.mode, rng),
    currentIndex: 0,
    score: 0,
    answers: [],
  };
}

export function createRetrySession(topic, previousSession, rng = Math.random) {
  const missedItems = previousSession.answers
    .filter((entry) => !entry.isCorrect)
    .map((entry) => entry.item);

  const shuffled = shuffle(missedItems, rng);
  return {
    topicId: topic.id,
    config: { ...previousSession.config },
    questions: buildQuestions(shuffled, topic, previousSession.config.mode, rng),
    currentIndex: 0,
    score: 0,
    answers: [],
  };
}
