import { CATEGORIES } from './data.js';
import { timeText, escapeHtml } from './utils.js';

export function icon(name, className = '') {
  return `<svg class="icon ${className}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
}

export function colorClass(color) {
  return `color-${color || 'slate'}`;
}

export function categoryLabel(category) {
  return CATEGORIES[category]?.label || 'Другое';
}

export function entryTitle(entry) {
  if (!entry) return 'Нет смены';
  if (entry.source === 'holiday') return 'Праздничный день';
  if (entry.source === 'weekend') return 'Выходной';
  if (entry.source === 'manual-empty') return 'Смена не назначена';
  return entry.type?.name || 'Нет смены';
}

export function entryShort(entry) {
  if (entry?.source === 'holiday') return 'Празд.';
  if (entry?.source === 'weekend') return '';
  return entry?.type?.shortName || entry?.type?.name || '';
}

export function sourceLabel(entry) {
  switch (entry?.source) {
    case 'schedule': return 'По графику';
    case 'manual': return 'Вручную';
    case 'manual-empty': return 'Без смены';
    case 'vacation': return 'Период отпуска';
    case 'holiday': return 'Праздник';
    case 'weekend': return 'Выходной';
    default: return '';
  }
}

export function entryTimeText(entry) {
  if (!entry?.type) return '';
  return timeText(entry.type.start, entry.type.end);
}

export function entryIconName(entry) {
  if (entry?.source === 'holiday') return 'star';
  if (entry?.source === 'weekend') return 'sofa';
  if (!entry?.type) return 'calendar';
  return entry.type.icon || 'clock';
}

export function entryIconMarkup(entry) {
  const cls = entry?.source === 'holiday' ? 'color-emerald' : colorClass(entry?.type?.color);
  return `<span class="day-summary-icon ${cls}">${icon(entryIconName(entry))}</span>`;
}

export function badgeFor(entry) {
  if (!entry?.type) return null;
  if (entry.source === 'weekend') return { label: 'Выходной', cls: 'is-weekend', color: 'slate', type: entry.type };
  if (entry.source === 'holiday') return { label: 'Празд.', cls: 'is-holiday', color: '', type: null };
  return { label: entry.type.shortName || entry.type.name, cls: colorClass(entry.type.color), color: entry.type.color, type: entry.type };
}

export function shiftIcon(shift) {
  return icon(shift?.icon || 'clock');
}

export function esc(value) { return escapeHtml(value); }
