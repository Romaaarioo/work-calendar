export const CATEGORIES = {
  work: { label: 'Работа', hint: 'Рабочая смена', color: 'amber', icon: 'briefcase', section: 'work' },
  off: { label: 'Выходной', hint: 'День отдыха', color: 'slate', icon: 'sofa', section: 'special' },
  vacation: { label: 'Отпуск', hint: 'Период отпуска', color: 'violet', icon: 'umbrella', section: 'special' },
  donor: { label: 'Донор', hint: 'День сдачи крови', color: 'rose', icon: 'drop', section: 'special' },
  sick: { label: 'Больничный', hint: 'Больничный', color: 'orange', icon: 'thermometer', section: 'special' },
  other: { label: 'Другое', hint: 'Своя смена', color: 'cyan', icon: 'coffee', section: 'custom' },
};

export const COLORS = ['amber', 'blue', 'violet', 'emerald', 'rose', 'orange', 'cyan', 'slate'];

export const ICONS = ['sun', 'moon', 'briefcase', 'clock', 'coffee', 'sofa', 'umbrella', 'plane', 'drop', 'heart', 'thermometer', 'star', 'gift', 'spark'];

export const PALETTES = [
  { id: 'violet', label: 'Фиолетовый', from: '#7c83ff', to: '#4f46e5' },
  { id: 'blue', label: 'Синий', from: '#60a5fa', to: '#2563eb' },
  { id: 'emerald', label: 'Изумрудный', from: '#34d399', to: '#0f766e' },
  { id: 'rose', label: 'Красный', from: '#fb7185', to: '#be123c' },
  { id: 'orange', label: 'Оранжевый', from: '#fb923c', to: '#c2410c' },
  { id: 'graphite', label: 'Графит', from: '#a8b3c7', to: '#475569' },
];
export const PALETTE_IDS = PALETTES.map((p) => p.id);

export const DEFAULT_SHIFTS = [
  {
    id: 'shift13', name: 'Смена 13:00–22:00', shortName: '13:00',
    start: '13:00', end: '22:00', category: 'work', color: 'amber', icon: 'sun', builtin: true,
  },
  {
    id: 'shift16', name: 'Смена 16:00–01:00', shortName: '16:00',
    start: '16:00', end: '01:00', category: 'work', color: 'blue', icon: 'moon', builtin: true,
  },
  {
    id: 'off', name: 'Выходной', shortName: 'Вых.',
    start: '', end: '', category: 'off', color: 'slate', icon: 'sofa', builtin: true,
  },
  {
    id: 'vacation', name: 'Отпуск', shortName: 'Отпуск',
    start: '', end: '', category: 'vacation', color: 'violet', icon: 'umbrella', builtin: true,
  },
  {
    id: 'donor', name: 'Донор', shortName: 'Донор',
    start: '', end: '', category: 'donor', color: 'rose', icon: 'drop', builtin: true,
  },
  {
    id: 'sick', name: 'Больничный', shortName: 'Больн.',
    start: '', end: '', category: 'sick', color: 'orange', icon: 'thermometer', builtin: true,
  },
];

export const SEED_VACATIONS = [
  { id: 'vac-2026-12a', start: '2026-12-01', end: '2026-12-13', title: '' },
  { id: 'vac-2026-12b', start: '2026-12-25', end: '2026-12-25', title: '' },
  { id: 'vac-2026-12c', start: '2026-12-28', end: '2026-12-30', title: '' },
  { id: 'vac-2027-02', start: '2027-02-26', end: '2027-02-26', title: '' },
  { id: 'vac-2027-03', start: '2027-03-01', end: '2027-03-05', title: '' },
  { id: 'vac-2027-10', start: '2027-10-01', end: '2027-10-14', title: '' },
  { id: 'vac-2027-12a', start: '2027-12-06', end: '2027-12-10', title: '' },
  { id: 'vac-2027-12b', start: '2027-12-21', end: '2027-12-23', title: '' },
];

// Праздничные будни 2027 года, которые становятся выходными.
export const SEED_HOLIDAYS = [
  '2027-01-01',
  '2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08',
  '2027-02-22', '2027-02-23',
  '2027-03-08',
  '2027-05-03',
  '2027-05-10',
  '2027-06-14',
  '2027-11-04', '2027-11-05',
];

export const STORAGE_KEY = 'work-calendar:v1';
export const THEME_KEY = 'work-calendar:theme';
export const PALETTE_KEY = 'work-calendar:palette';
export const INSTALL_KEY = 'work-calendar:install-dismissed';

export function buildDefaultState() {
  return {
    version: 2,
    theme: 'system',
    palette: 'violet',
    shifts: DEFAULT_SHIFTS.map((s) => ({ ...s })),
    overrides: {},
    vacations: SEED_VACATIONS.map((v) => ({ ...v })),
    holidays: [...SEED_HOLIDAYS],
  };
}
