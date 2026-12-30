import { getLanguage, setLanguage, t } from './i18n.js';
import { checkTextAnswer, createQuizSession, createRetrySession } from './engine.js';
import { getTopicById } from '../topics/registry.js';
import {
  renderHomeView,
  renderQuizView,
  renderResultView,
  renderSetupView,
} from './ui.js';

const STATS_STORAGE_KEY = 'gk_quiz_stats';

function loadStats() {
  try {
    const raw = localStorage.getItem(STATS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveBestScore(topicId, score, total) {
  if (!total) return loadStats();
  const accuracy = Math.round((score / total) * 100);
  const stats = loadStats();
  const prev = stats[topicId]?.bestAccuracy ?? 0;
  stats[topicId] = {
    bestAccuracy: Math.max(prev, accuracy),
    lastPlayedAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(stats));
  } catch {}
  return stats;
}

const state = {
  view: 'home',
  lang: getLanguage(),
  selectedTopicId: 'capitals',
  setupConfig: {
    mode: 'multiple-choice',
    region: 'all',
    difficulty: 'all',
    count: 10,
  },
  session: null,
  currentAnswerState: null,
  stats: loadStats(),
};

const appEl = document.getElementById('app');
const brandBtn = document.getElementById('brand-btn');
const brandSubtitle = document.getElementById('brand-subtitle');
const langIdBtn = document.getElementById('lang-id-btn');
const langEnBtn = document.getElementById('lang-en-btn');
const themeToggleBtn = document.getElementById('theme-toggle-btn');
const allGamesLink = document.getElementById('all-games-link');

function getSystemScheme() {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function getEffectiveScheme() {
  const meta = document.querySelector('meta[name="color-scheme"]');
  const content = meta?.content;
  if (content === 'light' || content === 'dark') return content;
  return getSystemScheme();
}

function applyThemeOverride(scheme) {
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.content = scheme ?? 'light dark';
  }
}

function toggleTheme() {
  const current = getEffectiveScheme();
  const target = current === 'dark' ? 'light' : 'dark';
  const system = getSystemScheme();

  try {
    if (target === system) {
      localStorage.removeItem('color-scheme');
      applyThemeOverride(null);
    } else {
      localStorage.setItem('color-scheme', target);
      applyThemeOverride(target);
    }
  } catch {
    applyThemeOverride(target);
  }
}

function syncHeader() {
  document.documentElement.lang = state.lang;
  brandBtn.setAttribute('aria-label', t('homeAriaLabel', {}, state.lang));
  brandSubtitle.textContent = t('brandSubtitle', {}, state.lang);
  themeToggleBtn.setAttribute('aria-label', t('themeToggleAria', {}, state.lang));
  allGamesLink.setAttribute('aria-label', t('allGames', {}, state.lang));
  allGamesLink.title = t('allGames', {}, state.lang);
  langIdBtn.setAttribute('aria-pressed', String(state.lang === 'id'));
  langEnBtn.setAttribute('aria-pressed', String(state.lang === 'en'));
}

function render() {
  syncHeader();
  const topic = getTopicById(state.selectedTopicId);

  const callbacks = {
    onSelectTopic(topicId) {
      state.selectedTopicId = topicId;
      state.setupConfig = {
        ...state.setupConfig,
        region: 'all',
        difficulty: 'all',
      };
      state.view = 'setup';
      render();
    },
    onBackHome() {
      state.view = 'home';
      state.session = null;
      state.currentAnswerState = null;
      render();
    },
    onUpdateConfig(partial) {
      state.setupConfig = { ...state.setupConfig, ...partial };
      render();
    },
    onStartQuiz() {
      const currentTopic = getTopicById(state.selectedTopicId);
      state.session = createQuizSession(currentTopic, state.setupConfig);
      state.currentAnswerState = null;
      state.view = 'quiz';
      render();
    },
    onSubmitChoice(choiceEntry) {
      if (state.currentAnswerState) return;
      const question = state.session.questions[state.session.currentIndex];
      const isObj = typeof choiceEntry === 'object' && choiceEntry !== null;
      const selectedKey =
        isObj && topic.getAnswerKey ? topic.getAnswerKey(choiceEntry) : choiceEntry;
      const correctKey = topic.getAnswerKey
        ? topic.getAnswerKey(question.item)
        : topic.getCorrectAnswer(question.item, state.lang);
      const isCorrect = selectedKey === correctKey;
      if (isCorrect) state.session.score += 1;

      const userAnswer =
        isObj && topic.getChoiceLabel
          ? topic.getChoiceLabel(choiceEntry, state.lang)
          : String(choiceEntry);

      const record = {
        item: question.item,
        selectedKey,
        userAnswer,
        isCorrect,
        matchedViaAlias: false,
      };
      state.currentAnswerState = record;
      state.session.answers.push(record);
      render();
    },
    onSubmitText(userInput) {
      if (state.currentAnswerState) return;
      const question = state.session.questions[state.session.currentIndex];
      const aliases = topic.getAnswerAliases
        ? topic.getAnswerAliases(question.item, state.lang)
        : question.item.aliases;
      const result = checkTextAnswer(
        userInput,
        topic.getCorrectAnswer(question.item, state.lang),
        aliases
      );
      if (result.isCorrect) state.session.score += 1;

      const record = {
        item: question.item,
        userAnswer: userInput,
        isCorrect: result.isCorrect,
        matchedViaAlias: result.matchedViaAlias,
      };
      state.currentAnswerState = record;
      state.session.answers.push(record);
      render();
    },
    onNextQuestion() {
      const total = state.session.questions.length;
      if (state.session.currentIndex < total - 1) {
        state.session.currentIndex += 1;
        state.currentAnswerState = null;
        render();
      } else {
        state.stats = saveBestScore(topic.id, state.session.score, total);
        state.view = 'result';
        render();
      }
    },
    onRetryMistakes() {
      state.session = createRetrySession(topic, state.session);
      state.currentAnswerState = null;
      state.view = 'quiz';
      render();
    },
    onPlayAgain() {
      state.session = createQuizSession(topic, state.setupConfig);
      state.currentAnswerState = null;
      state.view = 'quiz';
      render();
    },
    onChangeSettings() {
      state.view = 'setup';
      state.session = null;
      state.currentAnswerState = null;
      render();
    },
  };

  if (state.view === 'home') {
    renderHomeView(appEl, state, callbacks);
  } else if (state.view === 'setup' && topic) {
    renderSetupView(appEl, state, topic, callbacks);
  } else if (state.view === 'quiz' && topic && state.session) {
    renderQuizView(appEl, state, topic, callbacks);
  } else if (state.view === 'result' && topic && state.session) {
    renderResultView(appEl, state, topic, callbacks);
  } else {
    state.view = 'home';
    renderHomeView(appEl, state, callbacks);
  }
}

brandBtn.addEventListener('click', () => {
  state.view = 'home';
  state.session = null;
  state.currentAnswerState = null;
  render();
});

langIdBtn.addEventListener('click', () => {
  state.lang = setLanguage('id');
  render();
});

langEnBtn.addEventListener('click', () => {
  state.lang = setLanguage('en');
  render();
});

themeToggleBtn.addEventListener('click', toggleTheme);

window.addEventListener('storage', (event) => {
  if (event.key === 'color-scheme') {
    applyThemeOverride(event.newValue === 'light' || event.newValue === 'dark' ? event.newValue : null);
  }
});

document.addEventListener('keydown', (event) => {
  if (state.view !== 'quiz' || !state.session) return;

  if (!state.currentAnswerState && state.session.config.mode === 'multiple-choice') {
    const idx = Number(event.key) - 1;
    const question = state.session.questions[state.session.currentIndex];
    if (idx >= 0 && idx < question.choices.length) {
      const buttons = appEl.querySelectorAll('.choice-btn');
      buttons[idx]?.click();
    }
  } else if (state.currentAnswerState && event.key === 'Enter') {
    const activeTag = document.activeElement?.tagName;
    if (activeTag !== 'BUTTON') {
      event.preventDefault();
      appEl.querySelector('#next-question-btn')?.click();
    }
  }
});

render();
