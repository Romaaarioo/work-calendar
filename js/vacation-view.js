import {
  MONTHS, MONTHS_SHORT, todayKey, rangeText, diffDays, countWeekdays, daysWord,
  periodsWord, plural, daysInMonth, yearOf, monthOf, relativeDay, escapeHtml,
} from './utils.js';
import { getVacationStats } from './store.js';
import { icon } from './ui.js';

function statusFor(period, today) {
  const rel = relativeDay(period.start, period.end, today);
  if (rel.status === 'current') return { cls: 'is-current', label: 'сейчас', rel };
  if (rel.status === 'past') return { cls: '', label: 'прошёл', rel };
  return { cls: 'is-future', label: rel.days <= 30 ? 'скоро' : 'предстоит', rel };
}

function periodCard(p, today) {
  const total = diffDays(p.start, p.end);
  const working = countWeekdays(p.start, p.end);
  const status = statusFor(p, today);
  const title = rangeText(p.start, p.end);
  const sub = `${total} ${daysWord(total)} · ${working} раб. ${plural(working, ['день', 'дня', 'дней'])}`;
  const progress = status.rel.status === 'current'
    ? `<div class="vac-progress" role="progressbar" aria-valuemin="1" aria-valuemax="${status.rel.total}" aria-valuenow="${status.rel.day}"><span style="width:${Math.round((status.rel.day / status.rel.total) * 100)}%"></span></div>`
    : '';
  return `<button type="button" class="vac-card ${status.cls}" data-action="edit-vacation" data-id="${escapeHtml(p.id)}" aria-label="Изменить отпуск: ${escapeHtml(title)}, ${total} ${daysWord(total)}">
    <span class="vac-card-icon">${icon('umbrella')}</span>
    <span class="vac-card-main">
      <span class="vac-card-title">${escapeHtml(title)}</span>
      <span class="vac-card-sub">${escapeHtml(sub)}</span>
      ${p.title ? `<span class="vac-card-note">${escapeHtml(p.title)}</span>` : ''}
      ${progress}
    </span>
    <span class="vac-status ${status.cls}">${status.label}</span>
  </button>`;
}

export function renderVacations(year) {
  const today = todayKey();
  const todayYear = yearOf(today);
  const todayMonth = monthOf(today);
  const stats = getVacationStats(year);

  const bars = MONTHS_SHORT.map((label, i) => {
    const m = i + 1;
    const count = stats.monthCounts[i];
    const dim = daysInMonth(year, m);
    const pct = count > 0 ? Math.max(9, Math.round((count / dim) * 100)) : 0;
    const current = year === todayYear && m === todayMonth;
    return `<button type="button" class="year-bar ${count > 0 ? 'has-days' : ''} ${current ? 'is-current' : ''}" data-action="vac-jump-month" data-month="${m}" aria-label="${MONTHS[i]}: ${count ? `${count} ${daysWord(count)} отпуска` : 'нет отпуска'}">
      <span class="year-bar-track"><span class="year-bar-fill" style="height:${pct}%"></span></span>
      <span class="year-bar-label">${label}</span>
    </button>`;
  }).join('');

  const groups = new Map();
  for (const p of stats.periods) {
    const clampedStart = p.start < `${year}-01-01` ? `${year}-01-01` : p.start;
    const key = `${yearOf(clampedStart)}-${monthOf(clampedStart)}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(p);
  }
  const groupsHtml = [...groups.entries()].map(([key, periods]) => {
    const [gy, gm] = key.split('-').map(Number);
    return `<div class="vac-group" id="vac-group-${gm}" data-group-month="${gm}">
      <h3 class="vac-group-title">${MONTHS[gm - 1]} ${gy}</h3>
      ${periods.map((p) => periodCard(p, today)).join('')}
    </div>`;
  }).join('');

  return `<section class="view vacation-view">
    <div class="page-head vac-head">
      <div>
        <h1 class="page-title">Отпуск</h1>
        <p class="page-subtitle">Периоды отпуска на год</p>
      </div>
      <button type="button" class="add-btn" data-action="new-vacation" aria-label="Добавить отпуск">${icon('plus')}</button>
    </div>

    <div class="year-switch" aria-label="Год">
      <button type="button" data-action="vac-prev-year" aria-label="Предыдущий год">${icon('chevron-left')}</button>
      <span class="year-value">${year}</span>
      <button type="button" data-action="vac-next-year" aria-label="Следующий год">${icon('chevron-right')}</button>
    </div>

    <div class="vac-stats">
      <div class="vac-stat">
        <div class="vac-stat-value">${stats.totalDays}</div>
        <div class="vac-stat-label">дней отпуска</div>
      </div>
      <div class="vac-stat">
        <div class="vac-stat-value">${stats.periods.length}</div>
        <div class="vac-stat-label">${periodsWord(stats.periods.length)}</div>
      </div>
      <div class="vac-stat">
        <div class="vac-stat-value">${stats.workingDays}</div>
        <div class="vac-stat-label">рабочих дней</div>
      </div>
    </div>

    <div class="year-strip">
      <div class="year-bars">${bars}</div>
      <div class="year-strip-legend"><span class="legend-dot"></span> дни отпуска по месяцам</div>
    </div>

    ${stats.periods.length
      ? `<div class="vac-groups">${groupsHtml}</div>`
      : `<div class="vac-empty">
          <div class="vac-empty-icon">${icon('umbrella')}</div>
          <div class="vac-empty-title">На ${year} год отпусков нет</div>
          <div class="vac-empty-text">Добавьте периоды — они сразу появятся в календаре, а рабочие смены в эти дни будут скрыты.</div>
          <button type="button" class="btn-inline" data-action="new-vacation">${icon('plus')} Добавить отпуск</button>
        </div>`}
  </section>`;
}
