// Дата хранится строкой YYYY-MM-DD, все вычисления — в UTC,
// чтобы не зависеть от часового пояса и перехода на летнее время.
export const MONTHS = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
export const MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
export const MONTHS_SHORT = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
export const WEEKDAYS = ['понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота', 'воскресенье'];
export const WEEKDAYS_SHORT = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'];
const DAY_MS = 86400000;

export const pad2 = (n) => String(n).padStart(2, '0');

export function parseKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12));
}
export function keyFromUTC(date) {
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
}
export function todayKey(now = new Date()) {
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}
export function addDays(key, n) {
  return keyFromUTC(new Date(parseKey(key).getTime() + n * DAY_MS));
}
export function dayIndex(key) {
  return (parseKey(key).getUTCDay() + 6) % 7; // 0 — понедельник
}
export function isWeekend(key) {
  return dayIndex(key) >= 5;
}
export function monthStart(key) {
  return key.slice(0, 8) + '01';
}
export function daysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0, 12)).getUTCDate();
}
export function monthKey(year, month) {
  return `${year}-${pad2(month)}-01`;
}
export function isSameMonth(a, b) {
  return a.slice(0, 7) === b.slice(0, 7);
}
export function diffDays(a, b) {
  return Math.round((parseKey(b) - parseKey(a)) / DAY_MS) + 1;
}
export function eachDay(start, end) {
  const out = [];
  for (let k = start; k <= end; k = addDays(k, 1)) {
    out.push(k);
    if (out.length > 800) break;
  }
  return out;
}
export function rangeText(start, end, opts = {}) {
  const a = parseKey(start), b = parseKey(end);
  const d1 = a.getUTCDate(), d2 = b.getUTCDate();
  const m1 = a.getUTCMonth(), m2 = b.getUTCMonth();
  const y1 = a.getUTCFullYear(), y2 = b.getUTCFullYear();
  const withYear = opts.year ?? (y1 !== y2);
  if (start === end) {
    return `${d1} ${MONTHS_GEN[m1]}${withYear ? ' ' + y1 : ''}`;
  }
  if (m1 === m2 && y1 === y2) {
    return `${d1}–${d2} ${MONTHS_GEN[m1]}${withYear ? ' ' + y1 : ''}`;
  }
  return `${d1} ${MONTHS_GEN[m1]}${y1 !== y2 ? ' ' + y1 : ''} – ${d2} ${MONTHS_GEN[m2]} ${y2}`;
}
export function fullDateText(key) {
  const d = parseKey(key);
  return `${WEEKDAYS[dayIndex(key)]}, ${d.getUTCDate()} ${MONTHS_GEN[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
export function shortDateText(key) {
  const d = parseKey(key);
  return `${d.getUTCDate()} ${MONTHS_GEN[d.getUTCMonth()]}`;
}
export function monthTitle(year, month) {
  return `${MONTHS[month - 1]} ${year}`;
}
export function plural(n, forms) {
  const abs = Math.abs(n) % 100;
  const last = abs % 10;
  if (abs > 10 && abs < 20) return forms[2];
  if (last > 1 && last < 5) return forms[1];
  if (last === 1) return forms[0];
  return forms[2];
}
export function daysWord(n) { return plural(n, ['день', 'дня', 'дней']); }
export function shiftsWord(n) { return plural(n, ['смена', 'смены', 'смен']); }
export function periodsWord(n) { return plural(n, ['период', 'периода', 'периодов']); }
export function countWeekdays(start, end) {
  let n = 0;
  for (const k of eachDay(start, end)) if (!isWeekend(k)) n++;
  return n;
}
export function isWeekdayVisible(key) {
  return dayIndex(key) < 5;
}
export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[ch]));
}
export function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n));
}
export function weekdayName(key, short = false) {
  return (short ? WEEKDAYS_SHORT : WEEKDAYS)[dayIndex(key)];
}
export function timeText(start, end) {
  if (!start && !end) return '';
  if (start && end) return `${start}–${end}`;
  return start || end;
}
export function hoursLabel(start, end) {
  if (!start || !end) return '';
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  let mins = eh * 60 + em - (sh * 60 + sm);
  if (mins <= 0) mins += 1440;
  const h = Math.round((mins / 60) * 10) / 10;
  return `${h} ч`;
}
export function monthMatrix(year, month) {
  const first = monthKey(year, month);
  const offset = dayIndex(first);
  // Показываем только недели, в которых есть дни выбранного месяца:
  // полностью «чужая» последняя строка (например, 4–10 января в декабре) не нужна.
  const weeks = Math.ceil((offset + daysInMonth(year, month)) / 7);
  const start = addDays(first, -offset);
  const cells = [];
  for (let i = 0; i < weeks * 7; i++) {
    const key = addDays(start, i);
    const d = parseKey(key);
    cells.push({ key, day: d.getUTCDate(), inMonth: d.getUTCMonth() + 1 === month, weekend: isWeekend(key) });
  }
  return cells;
}
export function yearOf(key) { return parseKey(key).getUTCFullYear(); }
export function monthOf(key) { return parseKey(key).getUTCMonth() + 1; }
export function shiftForDate(key) {
  // Неделя 14–18 декабря 2026 — с 16:00. Чередование считается от неё,
  // поэтому переходы через год не ломаются.
  const ref = '2026-12-14';
  const monday = addDays(key, -dayIndex(key));
  const weeks = Math.round((parseKey(monday) - parseKey(ref)) / (7 * DAY_MS));
  return ((weeks % 2) + 2) % 2 === 0 ? 'shift16' : 'shift13';
}
export function relativeDay(start, end, today) {
  if (today < start) {
    const n = Math.round((parseKey(start) - parseKey(today)) / DAY_MS);
    return { status: 'future', days: n };
  }
  if (today > end) return { status: 'past', days: 0 };
  return { status: 'current', day: diffDays(start, today), total: diffDays(start, end) };
}
export function uid(prefix = 'id') {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}
