import {
  MONTHS, MONTHS_GEN, WEEKDAYS, dayIndex, parseKey, timeText, daysWord,
  diffDays, rangeText, todayKey, yearOf, monthOf, escapeHtml, hoursLabel,
  countWeekdays, plural,
} from './utils.js';
import { CATEGORIES, COLORS, ICONS } from './data.js';
import {
  getState, getShift, getEffectiveEntry, setOverride, resetOverride, updateShift, addShift,
  deleteShift, addVacation, updateVacation, deleteVacation,
} from './store.js';
import { openSheet, closeSheet, showToast } from './overlay.js';
import { icon, colorClass, sourceLabel } from './ui.js';

const COLOR_NAMES = {
  amber: 'Янтарный', blue: 'Синий', violet: 'Фиолетовый', emerald: 'Зелёный',
  rose: 'Розовый', orange: 'Оранжевый', cyan: 'Голубой', slate: 'Серый',
};

function truncate(value, max) {
  const s = String(value || '');
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

function dayDetails(entry, dateKey) {
  const type = entry.type;
  if (!type) {
    return { title: 'Смена не назначена', sub: 'День свободен', icon: 'calendar', color: 'slate' };
  }
  if (entry.source === 'vacation') {
    const v = entry.vacation;
    const total = diffDays(v.start, v.end);
    return {
      title: 'Отпуск',
      sub: `${rangeText(v.start, v.end)} · ${total} ${daysWord(total)}`,
      icon: 'umbrella', color: 'violet',
    };
  }
  if (entry.source === 'holiday') {
    return { title: 'Праздничный день', sub: 'Выходной по календарю', icon: 'star', color: 'emerald' };
  }
  if (entry.source === 'weekend') {
    return { title: 'Выходной', sub: WEEKDAYS[dayIndex(dateKey)], icon: 'sofa', color: 'slate' };
  }
  if (entry.source === 'manual-empty') {
    return { title: 'Смена не назначена', sub: entry.note ? 'Есть заметка' : 'День свободен', icon: 'calendar', color: 'slate' };
  }
  const hours = hoursLabel(type.start, type.end);
  return {
    title: type.name,
    sub: hours || CATEGORIES[type.category]?.hint || 'Весь день',
    icon: type.icon || 'clock',
    color: type.color || 'blue',
  };
}

function optionTile(shift, selected) {
  const isSel = shift.id === selected;
  const time = timeText(shift.start, shift.end);
  const sub = time || CATEGORIES[shift.category]?.hint || 'Весь день';
  const title = shift.shortName || truncate(shift.name, 10);
  return `<button type="button" class="option ${colorClass(shift.color)} ${isSel ? 'is-selected' : ''}" data-shift-option="${escapeHtml(shift.id)}" aria-pressed="${isSel}" title="${escapeHtml(shift.name)}">
    <span class="option-icon">${icon(shift.icon || 'clock')}</span>
    <span class="option-text">
      <span class="option-name">${escapeHtml(title)}</span>
      <span class="option-sub">${escapeHtml(sub)}</span>
    </span>
    <span class="option-check">${icon('check')}</span>
  </button>`;
}

export function openDaySheet(dateKey) {
  const state = getState();
  const entry = getEffectiveEntry(dateKey);
  const details = dayDetails(entry, dateKey);
  const date = parseKey(dateKey);
  const eyebrow = WEEKDAYS[dayIndex(dateKey)];
  const title = `${date.getUTCDate()} ${MONTHS_GEN[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
  const selectedId = entry.type?.id || null;
  const hasOverride = Object.prototype.hasOwnProperty.call(state.overrides, dateKey);
  const canDelete = Boolean(entry.type || entry.note);
  const note = state.overrides[dateKey]?.note || '';

  const body = `<form id="day-form" novalidate>
    <div class="day-summary">
      <span class="day-summary-icon ${colorClass(details.color)}">${icon(details.icon)}</span>
      <span class="day-summary-main">
        <span class="day-summary-title">${escapeHtml(details.title)}</span>
        <span class="day-summary-sub">${escapeHtml(details.sub)}</span>
      </span>
      <span class="source-chip">${escapeHtml(sourceLabel(entry) || 'Смена')}</span>
    </div>

    <div class="field-label">Смена на этот день</div>
    <div class="option-grid">
      ${state.shifts.map((s) => optionTile(s, selectedId)).join('')}
    </div>

    <div class="field" style="margin-top:15px">
      <label class="field-label" for="day-note">Заметка</label>
      <textarea class="textarea" id="day-note" name="note" maxlength="500" placeholder="Например: подмена, отпросился, важное дело">${escapeHtml(note)}</textarea>
    </div>

    ${hasOverride ? `<div class="reset-row"><button type="button" class="text-link" data-day-reset>${icon('refresh')} Вернуть по графику</button></div>` : ''}
    <div class="form-error" id="day-error" hidden></div>
  </form>`;

  const footer = `${canDelete ? `<button type="button" class="btn btn-danger" data-day-delete>${icon('trash')} Удалить</button>` : ''}
    <button type="submit" form="day-form" class="btn btn-primary" data-day-save ${selectedId ? '' : 'disabled'}>${icon('check')} Сохранить</button>`;

  const sheet = openSheet({
    eyebrow: escapeHtml(eyebrow),
    title: escapeHtml(title),
    subtitle: 'Изменить смену или добавить заметку',
    body,
    footer,
  });

  const form = sheet.querySelector('#day-form');
  const saveBtn = sheet.querySelector('[data-day-save]');
  const errorEl = sheet.querySelector('#day-error');
  const options = [...sheet.querySelectorAll('[data-shift-option]')];
  let selected = selectedId;

  const selectOption = (id) => {
    selected = id;
    options.forEach((btn) => {
      const on = btn.dataset.shiftOption === id;
      btn.classList.toggle('is-selected', on);
      btn.setAttribute('aria-pressed', String(on));
    });
    if (saveBtn) saveBtn.disabled = !selected;
    if (errorEl) errorEl.hidden = true;
  };

  options.forEach((btn) => {
    btn.addEventListener('click', () => selectOption(btn.dataset.shiftOption));
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!selected) {
      if (errorEl) { errorEl.textContent = 'Выберите смену для этого дня.'; errorEl.hidden = false; }
      return;
    }
    const noteValue = form.querySelector('[name="note"]').value.trim();
    setOverride(dateKey, { shiftId: selected, note: noteValue });
    closeSheet();
    const shift = getShift(selected);
    showToast(`Сохранено: ${shift?.shortName || 'смена'}`);
  });

  const prevOverride = state.overrides[dateKey] ? { ...state.overrides[dateKey] } : null;

  sheet.querySelector('[data-day-delete]')?.addEventListener('click', () => {
    setOverride(dateKey, { shiftId: null, note: '' });
    closeSheet();
    showToast('Запись на день удалена', {
      actionLabel: 'Вернуть',
      duration: 4200,
      onAction: () => {
        if (prevOverride) setOverride(dateKey, prevOverride);
        else resetOverride(dateKey);
      },
    });
  });

  sheet.querySelector('[data-day-reset]')?.addEventListener('click', () => {
    resetOverride(dateKey);
    closeSheet();
    showToast('Возвращено по графику', {
      actionLabel: 'Отменить',
      duration: 4200,
      onAction: () => {
        if (prevOverride) setOverride(dateKey, prevOverride);
      },
    });
  });
}

export function openShiftSheet(id = null) {
  const existing = id ? getShift(id) : null;
  if (id && !existing) return;
  const isNew = !existing;
  const draft = existing
    ? { ...existing }
    : { name: '', shortName: '', start: '', end: '', category: 'other', color: 'cyan', icon: 'clock', builtin: false };
  const previewText = truncate(draft.shortName || draft.name || 'Смена', 9);

  const categoryOptions = Object.entries(CATEGORIES)
    .map(([key, cat]) => `<option value="${key}" ${draft.category === key ? 'selected' : ''}>${cat.label}</option>`)
    .join('');

  const colorsHtml = COLORS.map((c) => `<button type="button" class="swatch ${colorClass(c)} ${draft.color === c ? 'is-selected' : ''}" data-pick-color="${c}" aria-label="${COLOR_NAMES[c]}" aria-pressed="${draft.color === c}">${icon('check')}</button>`).join('');
  const iconsHtml = ICONS.map((name) => `<button type="button" class="icon-choice ${draft.icon === name ? 'is-selected' : ''}" data-pick-icon="${name}" aria-label="Иконка ${name}" aria-pressed="${draft.icon === name}">${icon(name)}</button>`).join('');

  const body = `<form id="shift-form" novalidate>
    <div class="day-preview-row">
      <span class="day-preview-cell ${colorClass(draft.color)}" id="shift-preview">
        <span class="num">15</span>
        <span class="badge" id="shift-preview-badge">${escapeHtml(previewText)}</span>
      </span>
      <span>Так смена будет выглядеть в ячейке календаря</span>
    </div>

    <div class="field">
      <label class="field-label" for="shift-name">Название</label>
      <input class="input" id="shift-name" name="name" value="${escapeHtml(draft.name)}" placeholder="Например, смена 13:00–22:00" maxlength="60" autocomplete="off">
    </div>

    <div class="field">
      <label class="field-label" for="shift-short">Короткая подпись</label>
      <input class="input" id="shift-short" name="shortName" value="${escapeHtml(draft.shortName)}" placeholder="13:00" maxlength="10" autocomplete="off">
      <p class="field-hint">Показывается в ячейке дня. Лучше не длиннее 7–8 символов.</p>
    </div>

    <div class="field-row">
      <div class="field">
        <label class="field-label" for="shift-start">Начало</label>
        <input class="input" type="time" id="shift-start" name="start" value="${escapeHtml(draft.start || '')}">
      </div>
      <div class="field">
        <label class="field-label" for="shift-end">Конец</label>
        <input class="input" type="time" id="shift-end" name="end" value="${escapeHtml(draft.end || '')}">
      </div>
    </div>

    <div class="field">
      <label class="field-label" for="shift-category">Категория</label>
      <select class="select" id="shift-category" name="category" ${draft.builtin ? 'disabled' : ''}>${categoryOptions}</select>
      ${draft.builtin ? '<p class="field-hint">Категория системной смены не меняется.</p>' : ''}
    </div>

    <div class="field">
      <div class="field-label">Цвет</div>
      <div class="swatch-grid">${colorsHtml}</div>
    </div>

    <div class="field">
      <div class="field-label">Иконка</div>
      <div class="icon-grid">${iconsHtml}</div>
    </div>

    <div class="form-error" id="shift-error" hidden></div>
  </form>`;

  const footer = `${!isNew && !draft.builtin ? `<button type="button" class="btn btn-danger" data-shift-delete>${icon('trash')} Удалить</button>` : ''}
    <button type="submit" form="shift-form" class="btn btn-primary">${icon('check')} ${isNew ? 'Создать' : 'Сохранить'}</button>`;

  const sheet = openSheet({
    eyebrow: isNew ? 'Смена' : (draft.builtin ? 'Системная смена' : 'Своя смена'),
    title: isNew ? 'Новая смена' : escapeHtml(draft.name),
    subtitle: isNew ? 'Настройте название, время и обозначение' : 'Измените название, время или оформление',
    body,
    footer,
  });

  const form = sheet.querySelector('#shift-form');
  const preview = sheet.querySelector('#shift-preview');
  const previewBadge = sheet.querySelector('#shift-preview-badge');
  const errorEl = sheet.querySelector('#shift-error');
  const colorButtons = [...sheet.querySelectorAll('[data-pick-color]')];
  const iconButtons = [...sheet.querySelectorAll('[data-pick-icon]')];

  const paintPreview = () => {
    preview.className = `day-preview-cell ${colorClass(draft.color)}`;
    previewBadge.textContent = truncate(draft.shortName || draft.name || 'Смена', 9);
  };

  form.querySelector('#shift-name').addEventListener('input', (event) => {
    draft.name = event.target.value;
    paintPreview();
  });
  form.querySelector('#shift-short').addEventListener('input', (event) => {
    draft.shortName = event.target.value;
    paintPreview();
  });
  form.querySelector('#shift-start').addEventListener('input', (event) => { draft.start = event.target.value; });
  form.querySelector('#shift-end').addEventListener('input', (event) => { draft.end = event.target.value; });
  form.querySelector('#shift-category').addEventListener('change', (event) => { draft.category = event.target.value; });

  colorButtons.forEach((btn) => btn.addEventListener('click', () => {
    draft.color = btn.dataset.pickColor;
    colorButtons.forEach((b) => {
      const on = b === btn;
      b.classList.toggle('is-selected', on);
      b.setAttribute('aria-pressed', String(on));
    });
    paintPreview();
  }));

  iconButtons.forEach((btn) => btn.addEventListener('click', () => {
    draft.icon = btn.dataset.pickIcon;
    iconButtons.forEach((b) => {
      const on = b === btn;
      b.classList.toggle('is-selected', on);
      b.setAttribute('aria-pressed', String(on));
    });
  }));

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const name = String(draft.name || '').trim();
    const shortName = String(draft.shortName || '').trim();
    if (!name) {
      errorEl.textContent = 'Укажите название смены.';
      errorEl.hidden = false;
      form.querySelector('#shift-name').focus();
      return;
    }
    if (shortName.length > 10) {
      errorEl.textContent = 'Короткая подпись должна быть не длиннее 10 символов.';
      errorEl.hidden = false;
      return;
    }
    if ((draft.start && !draft.end) || (!draft.start && draft.end)) {
      errorEl.textContent = 'Укажите время начала и конца или оставьте оба поля пустыми.';
      errorEl.hidden = false;
      return;
    }
    const payload = {
      name,
      shortName: shortName || truncate(name, 10),
      start: draft.start || '',
      end: draft.end || '',
      category: draft.category,
      color: draft.color,
      icon: draft.icon,
    };
    if (isNew) {
      addShift(payload);
      closeSheet();
      showToast('Смена создана');
    } else {
      updateShift(id, payload);
      closeSheet();
      showToast('Смена сохранена');
    }
  });

  const deleteBtn = sheet.querySelector('[data-shift-delete]');
  if (deleteBtn) {
    let armed = false;
    let armTimer = 0;
    const disarm = () => {
      armed = false;
      deleteBtn.innerHTML = `${icon('trash')} Удалить`;
      deleteBtn.style.background = '';
      deleteBtn.style.color = '';
    };
    deleteBtn.addEventListener('click', () => {
      if (!armed) {
        armed = true;
        deleteBtn.textContent = 'Нажмите ещё раз';
        deleteBtn.style.background = 'var(--danger)';
        deleteBtn.style.color = '#fff';
        armTimer = window.setTimeout(disarm, 3200);
        return;
      }
      window.clearTimeout(armTimer);
      const result = deleteShift(id);
      if (!result.ok) {
        disarm();
        if (result.reason === 'used') {
          showToast(`Смена используется в ${result.count} ${result.count === 1 ? 'дне' : 'днях'}. Сначала замените её в календаре.`, { error: true, duration: 4600 });
        } else {
          showToast('Эту смену нельзя удалить.', { error: true });
        }
        return;
      }
      closeSheet();
      showToast('Смена удалена');
    });
  }
}

export function openVacationSheet(id = null, year = yearOf(todayKey()), options = {}) {
  const state = getState();
  const existing = id ? state.vacations.find((v) => v.id === id) : null;
  if (id && !existing) return;
  const isNew = !existing;
  const startValue = existing?.start || (year === yearOf(todayKey()) ? todayKey() : '');
  const endValue = existing?.end || (year === yearOf(todayKey()) ? todayKey() : '');
  const draft = { start: startValue, end: endValue, title: existing?.title || '' };

  const body = `<form id="vacation-form" novalidate>
    <div class="day-summary">
      <span class="day-summary-icon color-violet">${icon('umbrella')}</span>
      <span class="day-summary-main">
        <span class="day-summary-title">Период отпуска</span>
        <span class="day-summary-sub" id="vacation-duration">Выберите даты</span>
      </span>
      <span class="source-chip">${isNew ? 'Новый' : 'Отпуск'}</span>
    </div>

    <div class="field-row">
      <div class="field">
        <label class="field-label" for="vacation-start">Начало</label>
        <input class="input" type="date" id="vacation-start" name="start" value="${escapeHtml(draft.start)}">
      </div>
      <div class="field">
        <label class="field-label" for="vacation-end">Конец</label>
        <input class="input" type="date" id="vacation-end" name="end" value="${escapeHtml(draft.end)}">
      </div>
    </div>

    <div class="field">
      <label class="field-label" for="vacation-title">Название <span style="text-transform:none;letter-spacing:0;font-weight:500">(необязательно)</span></label>
      <input class="input" id="vacation-title" name="title" value="${escapeHtml(draft.title)}" placeholder="Например, основной отпуск" maxlength="80" autocomplete="off">
    </div>

    <p class="field-hint">В эти дни рабочие смены будут скрыты, а в календаре появится пометка «Отпуск». Выходные внутри периода сохраняются.</p>
    <div class="form-error" id="vacation-error" hidden></div>
  </form>`;

  const footer = `${!isNew ? `<button type="button" class="btn btn-danger" data-vacation-delete>${icon('trash')} Удалить</button>` : ''}
    <button type="submit" form="vacation-form" class="btn btn-primary" data-vacation-save>${icon('check')} ${isNew ? 'Добавить' : 'Сохранить'}</button>`;

  const sheet = openSheet({
    eyebrow: 'Отпуск',
    title: isNew ? 'Добавить отпуск' : 'Изменить отпуск',
    subtitle: isNew ? 'Новый период сразу появится в календаре' : 'Измените даты или название периода',
    body,
    footer,
  });

  const form = sheet.querySelector('#vacation-form');
  const startInput = form.querySelector('#vacation-start');
  const endInput = form.querySelector('#vacation-end');
  const titleInput = form.querySelector('#vacation-title');
  const durationEl = sheet.querySelector('#vacation-duration');
  const errorEl = sheet.querySelector('#vacation-error');
  const saveBtn = sheet.querySelector('[data-vacation-save]');

  const refresh = () => {
    const start = startInput.value;
    const end = endInput.value;
    const valid = Boolean(start && end && start <= end);
    if (saveBtn) saveBtn.disabled = !start || !end;
    if (!start && !end) {
      durationEl.textContent = 'Выберите даты';
      return;
    }
    if (!valid) {
      durationEl.textContent = 'Проверьте даты';
      return;
    }
    const total = diffDays(start, end);
    const working = countWeekdays(start, end);
    durationEl.textContent = `${total} ${daysWord(total)} · ${working} раб. ${plural(working, ['день', 'дня', 'дней'])}`;
  };

  startInput.addEventListener('input', () => {
    draft.start = startInput.value;
    if (startInput.value && (!endInput.value || endInput.value < startInput.value)) {
      endInput.value = startInput.value;
      draft.end = startInput.value;
    }
    errorEl.hidden = true;
    refresh();
  });
  endInput.addEventListener('input', () => {
    draft.end = endInput.value;
    errorEl.hidden = true;
    refresh();
  });
  titleInput.addEventListener('input', () => { draft.title = titleInput.value; });
  refresh();

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const start = startInput.value;
    const end = endInput.value;
    if (!start || !end) {
      errorEl.textContent = 'Укажите дату начала и конца отпуска.';
      errorEl.hidden = false;
      return;
    }
    if (end < start) {
      errorEl.textContent = 'Дата конца не может быть раньше даты начала.';
      errorEl.hidden = false;
      return;
    }
    if (isNew) {
      const result = addVacation({ start, end, title: titleInput.value });
      if (!result.ok) {
        errorEl.textContent = 'Не удалось сохранить период.';
        errorEl.hidden = false;
        return;
      }
      closeSheet();
      showToast('Отпуск добавлен');
      options.onSaved?.(yearOf(start));
    } else {
      updateVacation(id, { start, end, title: titleInput.value });
      closeSheet();
      showToast('Отпуск сохранён');
      options.onSaved?.(yearOf(start));
    }
  });

  sheet.querySelector('[data-vacation-delete]')?.addEventListener('click', () => {
    if (!existing) return;
    const removed = { start: existing.start, end: existing.end, title: existing.title };
    deleteVacation(id);
    closeSheet();
    showToast('Отпуск удалён', {
      actionLabel: 'Вернуть',
      duration: 4500,
      onAction: () => {
        addVacation(removed);
        options.onSaved?.(yearOf(removed.start));
      },
    });
  });
}

export function openMonthPicker(currentYear, currentMonth, onSelect) {
  const today = todayKey();
  const todayYear = yearOf(today);
  const todayMonth = monthOf(today);
  let pickerYear = currentYear;

  const sheet = openSheet({
    eyebrow: 'Календарь',
    title: 'Выберите месяц',
    subtitle: 'Можно быстро перейти на нужный год',
    body: '<div id="month-picker-content"></div>',
    grab: true,
  });

  const content = sheet.querySelector('#month-picker-content');

  const paint = () => {
    const months = MONTHS.map((name, i) => {
      const m = i + 1;
      const selected = pickerYear === currentYear && m === currentMonth;
      const isToday = pickerYear === todayYear && m === todayMonth;
      return `<button type="button" class="month-option ${selected ? 'is-selected' : ''} ${isToday ? 'is-today' : ''}" data-picker-month="${m}" aria-pressed="${selected}" aria-label="${name} ${pickerYear}">${name}</button>`;
    }).join('');
    content.innerHTML = `<div class="month-picker-year">
      <button type="button" data-picker-year="-1" aria-label="Предыдущий год">${icon('chevron-left')}</button>
      <strong>${pickerYear}</strong>
      <button type="button" data-picker-year="1" aria-label="Следующий год">${icon('chevron-right')}</button>
    </div>
    <div class="month-grid">${months}</div>
    <div class="reset-row">
      <button type="button" class="text-link" data-picker-today>${icon('calendar')} К сегодняшнему дню</button>
    </div>`;
  };

  sheet.addEventListener('click', (event) => {
    const yearBtn = event.target.closest('[data-picker-year]');
    if (yearBtn) {
      pickerYear += Number(yearBtn.dataset.pickerYear);
      paint();
      return;
    }
    const monthBtn = event.target.closest('[data-picker-month]');
    if (monthBtn) {
      closeSheet();
      onSelect(pickerYear, Number(monthBtn.dataset.pickerMonth));
      return;
    }
    if (event.target.closest('[data-picker-today]')) {
      closeSheet();
      onSelect(todayYear, todayMonth);
    }
  });

  paint();
}

export function openThemeSheet(currentTheme, onSelect) {
  const themes = [
    { id: 'system', icon: 'auto', label: 'Как в системе', sub: 'Светлая или тёмная — по настройке iPhone' },
    { id: 'light', icon: 'sun', label: 'Светлая', sub: 'Всегда светлое оформление' },
    { id: 'dark', icon: 'moon', label: 'Тёмная', sub: 'Всегда тёмное оформление' },
  ];
  const body = `<div class="option-list">
    ${themes.map((t) => `<button type="button" class="row-option ${currentTheme === t.id ? 'is-selected' : ''}" data-pick-theme="${t.id}" aria-pressed="${currentTheme === t.id}">
      <span class="row-option-icon">${icon(t.icon)}</span>
      <span class="row-option-main">
        <span>${t.label}</span>
        <span class="row-option-sub">${t.sub}</span>
      </span>
      <span class="check">${icon('check')}</span>
    </button>`).join('')}
  </div>`;

  const sheet = openSheet({
    eyebrow: 'Оформление',
    title: 'Тема',
    subtitle: 'Выберите, как выглядит приложение',
    body,
    grab: true,
  });

  sheet.querySelectorAll('[data-pick-theme]').forEach((btn) => {
    btn.addEventListener('click', () => {
      closeSheet();
      onSelect(btn.dataset.pickTheme);
    });
  });
}
