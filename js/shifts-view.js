import { CATEGORIES } from './data.js';
import { getState } from './store.js';
import { timeText, hoursLabel, escapeHtml } from './utils.js';
import { colorClass, icon } from './ui.js';

function shiftCard(shift) {
  const cat = CATEGORIES[shift.category] || CATEGORIES.other;
  const time = timeText(shift.start, shift.end);
  const hours = hoursLabel(shift.start, shift.end);
  const sub = time
    ? `${time}${hours ? ` · ${hours}` : ''}`
    : cat.hint;
  return `<button type="button" class="shift-card" data-action="edit-shift" data-id="${escapeHtml(shift.id)}" aria-label="Изменить смену ${escapeHtml(shift.name)}">
    <span class="shift-icon ${colorClass(shift.color)}">${icon(shift.icon || cat.icon)}</span>
    <span class="shift-main">
      <span class="shift-name">${escapeHtml(shift.name)}</span>
      <span class="shift-sub">${escapeHtml(sub)}</span>
    </span>
    <span class="shift-preview ${colorClass(shift.color)}">${escapeHtml(shift.shortName || shift.name)}</span>
    <span class="shift-chev">${icon('chevron-right')}</span>
  </button>`;
}

export function renderShifts() {
  const state = getState();
  const work = state.shifts.filter((s) => s.category === 'work' && s.builtin);
  const special = state.shifts.filter((s) => s.builtin && s.category !== 'work');
  const custom = state.shifts.filter((s) => !s.builtin);

  return `<section class="view shifts-view">
    <div class="page-head">
      <div>
        <h1 class="page-title">Смены</h1>
        <p class="page-subtitle">Типы смен и обозначения в календаре</p>
      </div>
      <button type="button" class="add-btn" data-action="new-shift" aria-label="Создать смену">${icon('plus')}</button>
    </div>

    <div class="info-card">
      ${icon('spark')}
      <span>График строится автоматически: одна неделя с 13:00, следующая с 16:00, только по будням. Отпуска и праздники уже учтены.</span>
    </div>

    <div class="section-label">Рабочие смены</div>
    <div class="shift-list">${work.map(shiftCard).join('')}</div>

    <div class="section-label">Отдых и отсутствие</div>
    <div class="shift-list">${special.map(shiftCard).join('')}</div>

    <div class="section-label">Свои смены</div>
    ${custom.length
      ? `<div class="shift-list">${custom.map(shiftCard).join('')}</div>`
      : `<button type="button" class="empty-mini" data-action="new-shift" style="width:100%">+ Создать свою смену</button>`}
  </section>`;
}
