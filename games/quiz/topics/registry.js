import { capitalsTopic } from './capitals/index.js';
import { flagsTopic } from './flags/index.js';
import { currenciesTopic } from './currencies/index.js';
import { scienceTopic } from './science/index.js';

export const TOPICS = [
  capitalsTopic,
  flagsTopic,
  currenciesTopic,
  scienceTopic,
];

export function getTopicById(id) {
  return TOPICS.find((topic) => topic.id === id) ?? null;
}
