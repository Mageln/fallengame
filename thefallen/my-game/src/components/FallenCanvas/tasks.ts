import type { Task } from './types';

export const TASKS: Task[] = [
  { id: 1, name: "Развести терпилу", icon: "🔫", cost: 20, reward: 'authority', amount: 15 },
  { id: 2, name: "Набить татуху", icon: "💉", cost: 35, reward: 'authority', amount: 30 },
  { id: 3, name: "Сыграть в карты", icon: "🃏", cost: 15, reward: 'spicki', amount: 10 },
  { id: 4, name: "Покачать бицуху", icon: "💪", cost: 10, reward: 'bullets', amount: 5 },
];

export const labels = {
  authority: 'авторитет', spicki: 'спички', bullets: 'пули',
  energy: 'энергия', gold: 'золото', zhetons: 'жетоны',
};
