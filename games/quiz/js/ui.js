import { t } from './i18n.js';
import { TOPICS } from '../topics/registry.js';

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === null || value === undefined) continue;
    if (key === 'className') {
      node.className = value;
    } else if (key === 'textContent') {
      node.textContent = value;
    } else if (key.startsWith('on') && typeof value === 'function') {
      node.addEventListener(key.slice(2).toLowerCase(), value);
    } else {
      node.setAttribute(key, String(value));
    }
  }
  for (const child of Array.isArray(children) ? children : [children]) {
    if (child === null || child === undefined) continue;
    node.append(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  return node;
}

export function renderHomeView(container, state, callbacks) {
  const { lang, stats } = state;

  const header = el('section', { className: 'page-header' }, [
    el('h1', { className: 'page-title', textContent: t('homeTitle', {}, lang) }),
    el('p', { className: 'page-desc', textContent: t('homeDesc', {}, lang) }),
  ]);

  const grid = el('section', { className: 'topic-grid' });

  for (const topic of TOPICS) {
    const isActive = topic.status === 'active';
    const best = stats?.[topic.id]?.bestAccuracy;

    const card = el(
      isActive ? 'button' : 'article',
      {
        className: `topic-card ${isActive ? 'is-active' : 'is-soon'}`,
        ...(isActive
          ? {
              type: 'button',
              onClick: () => callbacks.onSelectTopic(topic.id),
            }
          : { 'aria-disabled': 'true' }),
      },
      [
        el('div', { className: 'topic-card-top' }, [
          el('span', { className: 'topic-icon', 'aria-hidden': 'true', textContent: topic.icon }),
          el('span', {
            className: `badge ${isActive ? 'badge-primary' : 'badge-soon'}`,
            textContent: t(isActive ? 'statusActive' : 'statusComingSoon', {}, lang),
          }),
        ]),
        el('h2', { className: 'topic-title', textContent: topic.title[lang] ?? topic.title.en }),
        el('p', { className: 'topic-desc', textContent: topic.description[lang] ?? topic.description.en }),
        el('div', { className: 'topic-meta' }, [
          el('span', {
            textContent: isActive ? t('topicCountLabel', { count: topic.items.length }, lang) : '—',
          }),
          el('span', {
            textContent:
              isActive && typeof best === 'number'
                ? t('bestScoreLabel', { score: best }, lang)
                : isActive
                  ? t('notPlayedYet', {}, lang)
                  : '',
          }),
        ]),
      ]
    );

    grid.append(card);
  }

  container.replaceChildren(header, grid);
}

function buildPillGroup({ labelText, options, currentValue, onSelect }) {
  const group = el('fieldset', { className: 'setup-group' }, [
    el('legend', { className: 'setup-label', textContent: labelText }),
  ]);

  const row = el('div', { className: 'pill-group' });
  for (const opt of options) {
    const btn = el('button', {
      type: 'button',
      className: 'pill-btn',
      'aria-pressed': String(currentValue === opt.value),
      textContent: opt.label,
      onClick: () => onSelect(opt.value),
    });
    row.append(btn);
  }
  group.append(row);
  return group;
}

export function renderSetupView(container, state, topic, callbacks) {
  const { lang, setupConfig } = state;
  const available = topic.filterItems(setupConfig).length;

  const backBtn = el('button', {
    type: 'button',
    className: 'back-link',
    textContent: `← ${t('backToTopics', {}, lang)}`,
    onClick: callbacks.onBackHome,
  });

  const header = el('section', { className: 'page-header' }, [
    el('h1', {
      className: 'page-title',
      textContent: `${topic.icon} ${topic.title[lang] ?? topic.title.en}`,
    }),
    el('p', { className: 'page-desc', textContent: t('setupTitle', {}, lang) }),
  ]);

  const modeGroup = buildPillGroup({
    labelText: t('modeLabel', {}, lang),
    currentValue: setupConfig.mode,
    options: [
      { value: 'multiple-choice', label: t('modeMultipleChoice', {}, lang) },
      { value: 'text-input', label: t('modeTextInput', {}, lang) },
    ],
    onSelect: (val) => callbacks.onUpdateConfig({ mode: val }),
  });

  const regionGroup = buildPillGroup({
    labelText: t(topic.categoryLabelKey ?? 'regionLabel', {}, lang),
    currentValue: setupConfig.region,
    options: topic.regions.map((r) => ({
      value: r,
      label: topic.getCategoryLabel ? topic.getCategoryLabel(r, lang) : t(`region_${r}`, {}, lang),
    })),
    onSelect: (val) => callbacks.onUpdateConfig({ region: val }),
  });

  const diffGroup = buildPillGroup({
    labelText: t('difficultyLabel', {}, lang),
    currentValue: setupConfig.difficulty,
    options: topic.difficulties.map((d) => ({ value: d, label: t(`diff_${d}`, {}, lang) })),
    onSelect: (val) => callbacks.onUpdateConfig({ difficulty: val }),
  });

  const countGroup = buildPillGroup({
    labelText: t('countLabel', {}, lang),
    currentValue: setupConfig.count,
    options: [
      { value: 10, label: '10' },
      { value: 20, label: '20' },
      { value: 30, label: '30' },
      { value: 'all', label: t('countAll', {}, lang) },
    ],
    onSelect: (val) => callbacks.onUpdateConfig({ count: val }),
  });

  const countText = topic.getAvailableCountLabel
    ? topic.getAvailableCountLabel(available, lang)
    : available > 0
      ? t('availableCountries', { count: available }, lang)
      : t('noCountriesMatch', {}, lang);

  const startBtn = el('button', {
    type: 'button',
    id: 'start-quiz-btn',
    className: 'btn btn-primary',
    textContent: t('startQuiz', {}, lang),
    ...(available === 0 ? { disabled: 'true' } : {}),
    onClick: callbacks.onStartQuiz,
  });

  const footer = el('div', { className: 'setup-footer' }, [
    el('span', { id: 'available-count', className: 'available-count', textContent: countText }),
    startBtn,
  ]);

  const card = el('section', { className: 'card setup-form' }, [
    modeGroup,
    regionGroup,
    diffGroup,
    countGroup,
    footer,
  ]);

  container.replaceChildren(backBtn, header, card);
}

function renderVisual(visual, isReview = false) {
  if (typeof visual === 'string') {
    return el('div', {
      className: isReview ? 'review-flag' : 'country-flag',
      'aria-hidden': 'true',
      textContent: visual,
    });
  }

  if (visual?.type === 'flag-image') {
    const img = el('img', {
      className: isReview ? 'review-flag-img' : 'flag-image',
      src: visual.src,
      alt: visual.alt ?? '',
      loading: 'eager',
    });

    img.addEventListener('error', () => {
      const fallback = el('span', {
        className: isReview ? 'review-flag' : 'country-flag-large',
        'aria-hidden': 'true',
        textContent: visual.fallbackEmoji ?? '🏳️',
      });
      img.replaceWith(fallback);
    });

    return isReview ? img : el('div', { className: 'flag-image-wrap' }, [img]);
  }

  return null;
}

export function renderQuizView(container, state, topic, callbacks) {
  const { lang, session, currentAnswerState } = state;
  const total = session.questions.length;
  const currentQ = session.questions[session.currentIndex];
  const { item, choiceItems, choices } = currentQ;
  const isAnswered = Boolean(currentAnswerState);
  const progressPercent = Math.round(((session.currentIndex + (isAnswered ? 1 : 0)) / total) * 100);

  const topRow = el('div', { className: 'quiz-header' }, [
    el('span', {
      textContent: t('questionCounter', { current: session.currentIndex + 1, total }, lang),
    }),
    el('span', {
      textContent: t('scoreLabel', { score: session.score }, lang),
    }),
  ]);

  const progress = el('div', { className: 'progress-track', role: 'progressbar', 'aria-valuenow': progressPercent, 'aria-valuemin': 0, 'aria-valuemax': 100 }, [
    el('div', { className: 'progress-fill', style: `width: ${progressPercent}%` }),
  ]);

  const categoryLabel = topic.getCategoryLabel
    ? topic.getCategoryLabel(item.region, lang)
    : t(`region_${item.region}`, {}, lang);

  const metaRow = el('div', { className: 'quiz-meta-row' }, [
    el('span', { className: 'badge badge-primary', textContent: categoryLabel }),
    el('span', { className: 'badge', textContent: t(`diff_${item.difficulty}`, {}, lang) }),
  ]);

  const subjectLabel = topic.getSubjectLabel(item, lang);
  const visual = topic.getVisual(item);
  const isPromptMain = !subjectLabel && typeof visual === 'string';
  const questionChildren = [
    renderVisual(visual, false),
    el('p', {
      className: isPromptMain ? 'question-prompt-main' : 'question-prompt',
      textContent: topic.getQuestionPrompt(item, lang),
    }),
  ];
  if (subjectLabel) {
    questionChildren.push(el('h1', { className: 'country-name', textContent: subjectLabel }));
  }
  const questionBox = el('div', { className: 'question-box' }, questionChildren);

  let answerSection;
  if (session.config.mode === 'multiple-choice') {
    const grid = el('div', { className: 'choices-grid' });
    const correctKey = topic.getAnswerKey ? topic.getAnswerKey(item) : topic.getCorrectAnswer(item, lang);
    const optionList = choiceItems?.length ? choiceItems : choices;

    optionList.forEach((choiceEntry, idx) => {
      const isObj = typeof choiceEntry === 'object' && choiceEntry !== null;
      const choiceKey = isObj && topic.getAnswerKey ? topic.getAnswerKey(choiceEntry) : choiceEntry;
      const choiceLabel = isObj && topic.getChoiceLabel ? topic.getChoiceLabel(choiceEntry, lang) : String(choiceEntry);

      let stateClass = '';
      if (isAnswered) {
        if (choiceKey === correctKey) {
          stateClass = 'is-correct';
        } else if (choiceKey === (currentAnswerState.selectedKey ?? currentAnswerState.userAnswer)) {
          stateClass = 'is-wrong';
        } else {
          stateClass = 'is-dimmed';
        }
      }

      const btn = el(
        'button',
        {
          type: 'button',
          className: `choice-btn ${stateClass}`.trim(),
          ...(isAnswered ? { disabled: 'true' } : {}),
          onClick: () => callbacks.onSubmitChoice(choiceEntry),
        },
        [
          el('span', { className: 'choice-key', textContent: String(idx + 1) }),
          el('span', { textContent: choiceLabel }),
        ]
      );
      grid.append(btn);
    });

    answerSection = grid;
  } else {
    const placeholder = topic.getTextPlaceholder ? topic.getTextPlaceholder(lang) : t('textPlaceholder', {}, lang);
    const hint = topic.getInputHint ? topic.getInputHint(lang) : t('capitalHint', {}, lang);

    const inputEl = el('input', {
      type: 'text',
      id: 'capital-text-input',
      className: 'answer-input',
      autocomplete: 'off',
      spellcheck: 'false',
      placeholder,
      value: currentAnswerState?.userAnswer ?? '',
      ...(isAnswered ? { disabled: 'true' } : {}),
    });

    const submitBtn = el('button', {
      type: 'submit',
      id: 'check-answer-btn',
      className: 'btn btn-primary',
      textContent: t('checkAnswer', {}, lang),
      ...(isAnswered ? { disabled: 'true' } : {}),
    });

    const form = el(
      'form',
      {
        className: 'text-answer-form',
        onSubmit: (event) => {
          event.preventDefault();
          if (!isAnswered) {
            callbacks.onSubmitText(inputEl.value);
          }
        },
      },
      [
        el('div', { className: 'text-input-row' }, [inputEl, submitBtn]),
        el('p', { className: 'input-hint', textContent: hint }),
      ]
    );

    answerSection = form;
  }

  const cardChildren = [metaRow, questionBox, answerSection];

  if (isAnswered) {
    const isLast = session.currentIndex >= total - 1;
    const correctAnswer = topic.getCorrectAnswer(item, lang);
    let feedbackMsg;
    if (currentAnswerState.isCorrect) {
      feedbackMsg = currentAnswerState.matchedViaAlias
        ? t('feedbackCorrectAlias', { answer: correctAnswer, capital: correctAnswer }, lang)
        : t('feedbackCorrect', {}, lang);
    } else {
      feedbackMsg = t('feedbackWrong', { answer: correctAnswer, capital: correctAnswer }, lang);
    }

    const nextBtn = el('button', {
      type: 'button',
      id: 'next-question-btn',
      className: 'btn btn-primary',
      textContent: t(isLast ? 'finishQuiz' : 'nextQuestion', {}, lang),
      onClick: callbacks.onNextQuestion,
    });

    const banner = el(
      'div',
      {
        className: `feedback-banner ${currentAnswerState.isCorrect ? 'is-correct' : 'is-wrong'}`,
        role: 'status',
        'aria-live': 'polite',
      },
      [
        el('div', { className: 'feedback-text', textContent: feedbackMsg }),
        nextBtn,
      ]
    );

    cardChildren.push(banner);
  }

  const card = el('section', { className: 'card' }, cardChildren);
  container.replaceChildren(topRow, progress, card);

  if (!isAnswered && session.config.mode === 'text-input') {
    const input = container.querySelector('#capital-text-input');
    input?.focus();
  } else if (isAnswered) {
    container.querySelector('#next-question-btn')?.focus();
  }
}

export function renderResultView(container, state, topic, callbacks) {
  const { lang, session } = state;
  const total = session.questions.length;
  const accuracy = total > 0 ? Math.round((session.score / total) * 100) : 0;
  const missedCount = session.answers.filter((a) => !a.isCorrect).length;

  let tierKey = 'tierKeepGoing';
  if (accuracy === 100) tierKey = 'tierPerfect';
  else if (accuracy >= 80) tierKey = 'tierGreat';
  else if (accuracy >= 50) tierKey = 'tierGood';

  const actions = [];
  if (missedCount > 0) {
    actions.push(
      el('button', {
        type: 'button',
        id: 'retry-mistakes-btn',
        className: 'btn btn-primary',
        textContent: t('retryMistakes', { count: missedCount }, lang),
        onClick: callbacks.onRetryMistakes,
      })
    );
  }

  actions.push(
    el('button', {
      type: 'button',
      className: missedCount > 0 ? 'btn btn-secondary' : 'btn btn-primary',
      textContent: t('playAgain', {}, lang),
      onClick: callbacks.onPlayAgain,
    }),
    el('button', {
      type: 'button',
      className: 'btn btn-secondary',
      textContent: t('changeSettings', {}, lang),
      onClick: callbacks.onChangeSettings,
    }),
    el('button', {
      type: 'button',
      className: 'btn btn-secondary',
      textContent: t('backToTopics', {}, lang),
      onClick: callbacks.onBackHome,
    })
  );

  const summary = el('div', { className: 'result-summary' }, [
    el('p', { className: 'question-prompt', textContent: t('resultTitle', {}, lang) }),
    el('h1', { className: 'result-score', textContent: `${session.score} / ${total}` }),
    el('p', { className: 'result-accuracy', textContent: t('resultAccuracy', { percent: accuracy }, lang) }),
    el('p', { className: 'result-message', textContent: t(tierKey, {}, lang) }),
    el('div', { className: 'result-actions' }, actions),
  ]);

  const reviewList = el('div', { className: 'review-list' });
  for (const entry of session.answers) {
    const userDisplay = entry.userAnswer?.trim()
      ? entry.userAnswer.trim()
      : t('noAnswerGiven', {}, lang);

    const reviewLabel = topic.getReviewLabel
      ? topic.getReviewLabel(entry.item, lang)
      : topic.getSubjectLabel(entry.item, lang);
    const officialAnswer = topic.getCorrectAnswer(entry.item, lang);
    const officialLabel = topic.getOfficialAnswerLabel
      ? topic.getOfficialAnswerLabel(officialAnswer, lang, entry.item)
      : t('officialCapital', { capital: officialAnswer }, lang);

    const row = el('div', { className: 'review-item' }, [
      renderVisual(topic.getVisual(entry.item), true),
      el('div', {}, [
        el('div', { className: 'review-country', textContent: reviewLabel }),
        el('div', {
          className: 'review-answers',
          textContent: `${officialLabel} • ${t('yourAnswer', { answer: userDisplay }, lang)}`,
        }),
      ]),
      el('span', {
        className: `badge ${entry.isCorrect ? 'badge-success' : 'badge-danger'}`,
        textContent: t(entry.isCorrect ? 'badgeCorrect' : 'badgeWrong', {}, lang),
      }),
    ]);
    reviewList.append(row);
  }

  const card = el('section', { className: 'card' }, [
    summary,
    el('h2', { className: 'review-heading', textContent: t('reviewTitle', {}, lang) }),
    reviewList,
  ]);

  container.replaceChildren(card);
}
