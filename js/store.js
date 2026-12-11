import {
  buildDefaultState, DEFAULT_SHIFTS, STORAGE_KEY, THEME_KEY, PALETTE_KEY, PALETTE_IDS,
} from './data.js';
import {
  eachDay, isWeekend, shiftForDate, todayKey, monthKey, daysInMonth, uid, parseKey, yearOf,
} from './utils.js';

const listeners = new Set();
let state = loadState();

function normalizeState(saved) {
  const base = buildDefaultState();
  if (!saved || typeof saved !== 'object') return base;

  const rawShifts = Array.isArray(saved.shifts) ? saved.shifts.filter(isValidShift) : [];
  const shifts = rawShifts.map((s) => ({ ...s, builtin: false }));
  for (const def of DEFAULT_SHIFTS) {
    const existing = shifts.find((s) => s.id === def.id);
    if (existing) {
      Object.assign(existing, { ...def, ...existing, id: def.id, builtin: true });
    } else {
      shifts.push({ ...def });
    }
  }
  const overrides = {};
  if (saved.overrides && typeof saved.overrides === 'object') {
    for (const [key, val] of Object.entries(saved.overrides)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || !val || typeof val !== 'object') continue;
      const shiftId = val.shiftId === null ? null : String(val.shiftId || '');
      overrides[key] = { shiftId: shiftId || null, note: String(val.note || '').slice(0, 500) };
    }
  }
  const vacations = Array.isArray(saved.vacations)
    ? saved.vacations
        .filter((v) => v && /^\d{4}-\d{2}-\d{2}$/.test(v.start) && /^\d{4}-\d{2}-\d{2}$/.test(v.end))
        .map((v) => ({
          id: String(v.id || uid('vac')),
          start: v.start <= v.end ? v.start : v.end,
          end: v.start <= v.end ? v.end : v.start,
          title: String(v.title || '').slice(0, 80),
        }))
    : base.vacations;

  let theme = saved.theme;
  let palette = saved.palette;
  try {
    if (!['system', 'light', 'dark'].includes(theme)) theme = localStorage.getItem(THEME_KEY);
    if (!PALETTE_IDS.includes(palette)) palette = localStorage.getItem(PALETTE_KEY);
  } catch {
    // localStorage может быть недоступен.
  }

  return {
    version: 2,
    theme: ['system', 'light', 'dark'].includes(theme) ? theme : 'system',
    palette: PALETTE_IDS.includes(palette) ? palette : 'violet',
    shifts,
    overrides,
    vacations: vacations.sort((a, b) => a.start.localeCompare(b.start)),
    holidays: Array.isArray(saved.holidays) ? saved.holidays.filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k)) : [...base.holidays],
  };
}

function loadState() {
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
  } catch {
    saved = null;
  }
  return normalizeState(saved);
}

function isValidShift(s) {
  return s && typeof s === 'object' && typeof s.id === 'string' && typeof s.name === 'string' && typeof s.category === 'string';
}

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    localStorage.setItem(THEME_KEY, state.theme);
    localStorage.setItem(PALETTE_KEY, state.palette);
  } catch {
    // Если хранилище недоступно, приложение продолжает работать в памяти.
  }
}

function emit(type = 'change', detail = null) {
  persist();
  for (const fn of listeners) fn(state, { type, detail });
}

export function getState() { return state; }

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getShift(id) {
  return state.shifts.find((s) => s.id === id) || null;
}

export function setTheme(theme) {
  if (!['system', 'light', 'dark'].includes(theme)) return;
  state = { ...state, theme };
  emit('theme', { theme });
}

export function setPalette(palette) {
  if (!PALETTE_IDS.includes(palette)) return;
  state = { ...state, palette };
  emit('palette', { palette });
}

export function exportState() {
  return JSON.parse(JSON.stringify(state));
}

export function importState(raw) {
  const source = raw && typeof raw.state === 'object' && raw.state !== null ? raw.state : raw;
  if (!source || typeof source !== 'object') throw new Error('Некорректный файл резервной копии.');
  if (!Array.isArray(source.shifts) && !source.overrides && !Array.isArray(source.vacations)) {
    throw new Error('В файле нет данных календаря.');
  }
  state = normalizeState(source);
  emit('import');
  return state;
}

export function updateShift(id, patch) {
  const shift = getShift(id);
  if (!shift) return { ok: false, reason: 'not-found' };
  const next = {
    ...shift,
    name: String(patch.name ?? shift.name).trim().slice(0, 60) || shift.name,
    shortName: String(patch.shortName ?? shift.shortName).trim().slice(0, 10) || shift.shortName,
    start: patch.start ?? shift.start,
    end: patch.end ?? shift.end,
    color: patch.color ?? shift.color,
    icon: patch.icon ?? shift.icon,
    category: shift.builtin ? shift.category : (patch.category ?? shift.category),
  };
  state = { ...state, shifts: state.shifts.map((s) => (s.id === id ? next : s)) };
  emit('shift-update', { id });
  return { ok: true, shift: next };
}

export function addShift(data) {
  const category = data.category || 'other';
  const shift = {
    id: uid('shift'),
    name: String(data.name || 'Новая смена').trim().slice(0, 60),
    shortName: String(data.shortName || data.name || 'Смена').trim().slice(0, 10),
    start: data.start || '',
    end: data.end || '',
    category,
    color: data.color || 'cyan',
    icon: data.icon || 'clock',
    builtin: false,
  };
  state = { ...state, shifts: [...state.shifts, shift] };
  emit('shift-add', { id: shift.id });
  return { ok: true, shift };
}

export function shiftUsage(id) {
  return Object.values(state.overrides).filter((o) => o.shiftId === id).length;
}

export function deleteShift(id) {
  const shift = getShift(id);
  if (!shift) return { ok: false, reason: 'not-found' };
  if (shift.builtin) return { ok: false, reason: 'builtin' };
  const used = shiftUsage(id);
  if (used > 0) return { ok: false, reason: 'used', count: used };
  state = { ...state, shifts: state.shifts.filter((s) => s.id !== id) };
  emit('shift-delete', { id });
  return { ok: true };
}

export function setOverride(dateKey, { shiftId, note = '' }) {
  const cleanId = shiftId || null;
  state = {
    ...state,
    overrides: {
      ...state.overrides,
      [dateKey]: { shiftId: cleanId, note: String(note || '').slice(0, 500) },
    },
  };
  emit('override-set', { dateKey });
}

export function resetOverride(dateKey) {
  if (!Object.prototype.hasOwnProperty.call(state.overrides, dateKey)) return;
  const overrides = { ...state.overrides };
  delete overrides[dateKey];
  state = { ...state, overrides };
  emit('override-reset', { dateKey });
}

export function addVacation({ start, end, title = '' }) {
  if (!start || !end) return { ok: false, reason: 'dates' };
  if (end < start) [start, end] = [end, start];
  const vacation = { id: uid('vac'), start, end, title: String(title || '').trim().slice(0, 80) };
  state = {
    ...state,
    vacations: [...state.vacations, vacation].sort((a, b) => a.start.localeCompare(b.start)),
  };
  emit('vacation-add', { id: vacation.id });
  return { ok: true, vacation };
}

export function updateVacation(id, { start, end, title = '' }) {
  const existing = state.vacations.find((v) => v.id === id);
  if (!existing) return { ok: false, reason: 'not-found' };
  if (!start || !end) return { ok: false, reason: 'dates' };
  if (end < start) [start, end] = [end, start];
  state = {
    ...state,
    vacations: state.vacations
      .map((v) => (v.id === id ? { ...v, start, end, title: String(title || '').trim().slice(0, 80) } : v))
      .sort((a, b) => a.start.localeCompare(b.start)),
  };
  emit('vacation-update', { id });
  return { ok: true };
}

export function deleteVacation(id) {
  state = { ...state, vacations: state.vacations.filter((v) => v.id !== id) };
  emit('vacation-delete', { id });
}

export function getVacationPeriod(dateKey) {
  return state.vacations.find((v) => v.start <= dateKey && v.end >= dateKey) || null;
}

export function getEffectiveEntry(dateKey) {
  const override = state.overrides[dateKey];
  if (override) {
    if (!override.shiftId) {
      return { type: null, source: 'manual-empty', override, note: override.note };
    }
    const type = getShift(override.shiftId);
    if (!type) return { type: null, source: 'manual-empty', override, note: override.note };
    return { type, source: 'manual', override, note: override.note };
  }
  const vacation = getVacationPeriod(dateKey);
  if (vacation) {
    return { type: getShift('vacation'), source: 'vacation', vacation, note: '' };
  }
  if (state.holidays.includes(dateKey)) {
    return { type: getShift('off'), source: 'holiday', note: '' };
  }
  if (isWeekend(dateKey)) {
    return { type: getShift('off'), source: 'weekend', note: '' };
  }
  return { type: getShift(shiftForDate(dateKey)), source: 'schedule', note: '' };
}

export function getDayNote(dateKey) {
  return state.overrides[dateKey]?.note || '';
}

export function getMonthDays(year, month) {
  const total = daysInMonth(year, month);
  const start = monthKey(year, month);
  const keys = [];
  for (let i = 0; i < total; i++) {
    const d = new Date(parseKey(start).getTime() + i * 86400000);
    keys.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`);
  }
  return keys.map((key) => ({ key, entry: getEffectiveEntry(key) }));
}

export function getMonthSummary(year, month) {
  const days = getMonthDays(year, month);
  let work = 0, vacation = 0, off = 0;
  for (const { entry } of days) {
    if (entry.type?.category === 'work') work++;
    else if (entry.type?.category === 'vacation') vacation++;
    else if (entry.type?.category === 'off' || !entry.type) off++;
  }
  const first = monthKey(year, month);
  const last = `${year}-${String(month).padStart(2, '0')}-${String(daysInMonth(year, month)).padStart(2, '0')}`;
  const holidays = eachDay(first, last)
    .filter((k) => state.holidays.includes(k) && !isWeekend(k) && !getVacationPeriod(k)).length;
  return { work, vacation, holidays, off, total: days.length };
}

export function getVacationPeriodsForYear(year) {
  const first = `${year}-01-01`;
  const last = `${year}-12-31`;
  return state.vacations
    .filter((v) => v.start <= last && v.end >= first)
    .map((v) => ({ ...v, inYearStart: v.start < first ? first : v.start, inYearEnd: v.end > last ? last : v.end }))
    .sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
}

export function getVacationStats(year) {
  const periods = getVacationPeriodsForYear(year);
  const days = new Set();
  for (const p of periods) {
    for (const key of eachDay(p.inYearStart, p.inYearEnd)) days.add(key);
  }
  let working = 0;
  const monthCounts = Array(12).fill(0);
  for (const key of days) {
    if (!isWeekend(key)) working++;
    if (yearOf(key) === year) monthCounts[Number(key.slice(5, 7)) - 1] += 1;
  }
  const today = todayKey();
  const current = periods.find((p) => p.start <= today && p.end >= today) || null;
  const future = periods.find((p) => p.start > today) || null;
  return {
    periods,
    totalDays: days.size,
    workingDays: working,
    monthCounts,
    current,
    future,
  };
}

export { listeners };
