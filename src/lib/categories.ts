export interface Category {
  id: string;
  emoji: string;
  label: string;
}

export const CATEGORIES: Category[] = [
  { id: 'food',          emoji: '🍔', label: 'Food' },
  { id: 'coffee',        emoji: '☕', label: 'Coffee' },
  { id: 'transport',     emoji: '🚗', label: 'Transport' },
  { id: 'shopping',      emoji: '🛍️', label: 'Shopping' },
  { id: 'entertainment', emoji: '🎬', label: 'Fun' },
  { id: 'bills',         emoji: '💡', label: 'Bills' },
  { id: 'health',        emoji: '💊', label: 'Health' },
  { id: 'travel',        emoji: '✈️', label: 'Travel' },
  { id: 'tech',          emoji: '💻', label: 'Tech' },
  { id: 'home',          emoji: '🏠', label: 'Home' },
  { id: 'education',     emoji: '📚', label: 'Study' },
  { id: 'drinks',        emoji: '🍺', label: 'Drinks' },
  { id: 'gaming',        emoji: '🎮', label: 'Gaming' },
  { id: 'emi',           emoji: '🏦', label: 'EMI' },
  { id: 'other',         emoji: '💸', label: 'Other' },
];

export function getCategoryEmoji(id: string): string {
  return CATEGORIES.find(c => c.id === id)?.emoji ?? '💸';
}

export function getCategoryLabel(id: string): string {
  return CATEGORIES.find(c => c.id === id)?.label ?? 'Other';
}
