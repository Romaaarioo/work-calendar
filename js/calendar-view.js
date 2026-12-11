import {
  MONTHS, WEEKDAYS_SHORT, monthMatrix, todayKey, fullDateText, shiftsWord, daysWord,
  plural, escapeHtml,
} from './utils.js';
import { getEffectiveEntry, getMonthSummary } from './store.js';
import { badgeFor, entryTitle, icon } from './ui.js';

export function renderCalendar({ year, month, direction = '' }) {
  const today = todayKey();
  const cells = monthMatrix(year, month);
  const summary = getMonthSummary(year, month);
  const metaParts = [`${summary.work} ${shiftsWord(summary.work)}`];
  if (summary.vacation > 0) metaParts.push(`отпуск ${summary.vacation} ${daysWord(summary.vacation)}`);
  if (summary.holidays > 0) metaParts.push(`${summary.holidays} ${plural(summary.holidays, ['праздник', 'праздника', 'праздников'])}`);

  const weekdayHtml = WEEKDAYS_SHORT
    .map((name, i) => `<span class="${i >= 5 ? 'is-weekend' : ''}">${name}</span>`)
    .join('');

  const daysHtml = cells.map((cell) => {
    // Дни соседних месяцев не показываем: оставляем только пустые места,
    // чтобы неделя оставалась ровной.
    if (!cell.inMonth) return '<span class="day is-placeholder" aria-hidden="true"></span>';

    const entry = getEffectiveEntry(cell.key);
    const badge = badgeFor(entry);
    const classes = ['day'];
    if (cell.weekend) classes.push('is-weekend');
    if (cell.key === today) classes.push('is-today');
    if (badge) classes.push(badge.color ? `has-${badge.color}` : '');

    const label = `${fullDateText(cell.key)}: ${entryTitle(entry)}${entry.note ? `. Заметка: ${entry.note}` : ''}`;
    const badgeHtml = badge
      ? `<span class="day-badge ${badge.cls}">${escapeHtml(badge.label)}</span>`
      : '<span class="day-badge is-empty" aria-hidden="true"></span>';
    const noteHtml = entry.note ? '<span class="day-note-dot" aria-hidden="true"></span>' : '';
    return `<button type="button" class="${classes.filter(Boolean).join(' ')}" data-action="open-day" data-date="${cell.key}" aria-label="${escapeHtml(label)}">
      <span class="day-num">${cell.day}</span>${badgeHtml}${noteHtml}
    </button>`;
  }).join('');

  const anim = direction === 'next' ? 'slide-left' : direction === 'prev' ? 'slide-right' : '';

  const monthShift = (delta) => {
    const index = year * 12 + (month - 1) + delta;
    return { year: Math.floor(index / 12), month: (index % 12) + 1 };
  };
  const prev = monthShift(-1);
  const next = monthShift(1);
  const footLabel = (target) => `${MONTHS[target.month - 1]}${target.year !== year ? ` ${target.year}` : ''}`;

  return `<section class="view calendar-view ${anim}">
    <div class="month-head">
      <button type="button" class="month-nav-btn" data-action="prev-month" aria-label="Предыдущий месяц">${icon('chevron-left')}</button>
      <button type="button" class="month-title-btn" data-action="open-month-picker" aria-label="Выбрать месяц и год">
        <span class="month-name">${MONTHS[month - 1]}</span>
        <span class="month-year">${year}</span>
        <span class="chev">${icon('chevron-down')}</span>
      </button>
      <button type="button" class="month-nav-btn" data-action="next-month" aria-label="Следующий месяц">${icon('chevron-right')}</button>
    </div>
    <div class="month-meta">${metaParts.map((p) => escapeHtml(p)).join('<span class="dot">·</span>')}</div>
    <div class="weekdays">${weekdayHtml}</div>
    <div class="calendar-grid" id="calendar-grid" style="--weeks:${cells.length / 7}">${daysHtml}</div>
    <div class="month-foot">
      <button type="button" class="month-foot-btn" data-action="prev-month" aria-label="Предыдущий месяц: ${MONTHS[prev.month - 1]} ${prev.year}">
        ${icon('chevron-left')}<span>${escapeHtml(footLabel(prev))}</span>
      </button>
      <button type="button" class="month-foot-btn" data-action="next-month" aria-label="Следующий месяц: ${MONTHS[next.month - 1]} ${next.year}">
        <span>${escapeHtml(footLabel(next))}</span>${icon('chevron-right')}
      </button>
    </div>
  </section>`;
}
