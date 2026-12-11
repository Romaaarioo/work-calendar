import {
  todayKey, yearOf, monthOf, shortDateText, isSameMonth,
} from './utils.js';
import { subscribe, getState, setTheme, setPalette } from './store.js';
import { renderCalendar } from './calendar-view.js';
import { renderShifts } from './shifts-view.js';
import { renderVacations } from './vacation-view.js';
import {
  renderSettings, exportBackup, openImportSheet, openSyncSheet,
} from './settings-view.js';
import { uploadBackup, downloadBackup } from './github-sync.js';
import {
  openDaySheet, openShiftSheet, openVacationSheet, openMonthPicker, openThemeSheet,
} from './sheets.js';
import { isOverlayOpen, showToast } from './overlay.js';
import { INSTALL_KEY, PALETTE_IDS, PALETTES } from './data.js';

const app = document.getElementById('app');
const main = document.getElementById('main');
const appbarSub = document.getElementById('appbar-sub');
const themeBtn = document.getElementById('theme-btn');
const themeIconUse = document.querySelector('#theme-icon use');
const tabs = [...document.querySelectorAll('[data-tab]')];
const installBanner = document.getElementById('install-banner');
const installClose = document.getElementById('install-close');
const srLive = document.getElementById('sr-live');

const today = todayKey();
let activeTab = 'calendar';
let viewYear = yearOf(today);
let viewMonth = monthOf(today);
let vacationYear = yearOf(today);
let direction = '';
let suppressClickUntil = 0;
let lastToday = today;
let reloadingForUpdate = false;

/* ---------------- Тема ---------------- */
const THEME_LABELS = { system: 'как в системе', light: 'светлая', dark: 'тёмная' };
const THEME_ICONS = { system: 'auto', light: 'sun', dark: 'moon' };

function applyTheme(pref) {
  const darkMedia = window.matchMedia('(prefers-color-scheme: dark)');
  const resolved = pref === 'dark' || (pref === 'system' && darkMedia.matches) ? 'dark' : 'light';
  document.documentElement.dataset.theme = resolved;
  if (themeIconUse) themeIconUse.setAttribute('href', `#i-${THEME_ICONS[pref] || 'auto'}`);
  themeBtn?.setAttribute('aria-label', `Тема: ${THEME_LABELS[pref] || 'как в системе'}`);
}

function applyPalette(pref) {
  const palette = PALETTE_IDS.includes(pref) ? pref : 'violet';
  document.documentElement.dataset.palette = palette;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    const header = getComputedStyle(document.documentElement).getPropertyValue('--header-bg').trim();
    if (header) meta.setAttribute('content', header);
  }
}

function paletteTitle(id) {
  return PALETTES.find((palette) => palette.id === id)?.label || 'Фиолетовый';
}

window.matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => {
  if (getState().theme === 'system') applyTheme('system');
});

/* ---------------- Отрисовка ---------------- */
function updateAppbarDate() {
  const current = todayKey();
  appbarSub.textContent = `Сегодня, ${shortDateText(current)}`;
  lastToday = current;
}

function updateTabbar() {
  tabs.forEach((tab) => {
    if (tab.dataset.tab === activeTab) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  });
}

function renderActiveView({ scroll = false } = {}) {
  if (activeTab === 'calendar') {
    main.innerHTML = renderCalendar({ year: viewYear, month: viewMonth, direction });
  } else if (activeTab === 'shifts') {
    main.innerHTML = renderShifts();
  } else if (activeTab === 'settings') {
    main.innerHTML = renderSettings();
  } else {
    main.innerHTML = renderVacations(vacationYear);
  }
  direction = '';
  if (scroll) main.scrollTop = 0;
  updateTabbar();
  const names = {
    calendar: 'Календарь', shifts: 'Смены', vacation: 'Отпуск', settings: 'Настройки',
  };
  document.title = `${names[activeTab]} — Мой график`;
  if (srLive) srLive.textContent = names[activeTab];
}

function switchTab(tab) {
  if (!['calendar', 'shifts', 'vacation', 'settings'].includes(tab) || tab === activeTab) return;
  activeTab = tab;
  renderActiveView({ scroll: true });
}

function rerenderKeepingScroll() {
  const top = main.scrollTop;
  renderActiveView();
  main.scrollTop = top;
}

function shiftMonth(delta) {
  let month = viewMonth + delta;
  let year = viewYear;
  if (month < 1) { month = 12; year--; }
  if (month > 12) { month = 1; year++; }
  viewMonth = month;
  viewYear = year;
  direction = delta > 0 ? 'next' : 'prev';
  renderActiveView();
}

function setMonth(year, month) {
  if (year === viewYear && month === viewMonth) return;
  const oldValue = viewYear * 12 + viewMonth;
  const newValue = year * 12 + month;
  viewYear = year;
  viewMonth = month;
  direction = newValue > oldValue ? 'next' : 'prev';
  renderActiveView();
}

function changeVacationYear(delta) {
  vacationYear += delta;
  renderActiveView({ scroll: true });
}

/* ---------------- Синхронизация ---------------- */
async function syncUploadFromSettings(button) {
  if (button.disabled) return;
  const label = button.innerHTML;
  button.disabled = true;
  button.textContent = 'Сохраняю…';
  try {
    await uploadBackup();
    rerenderKeepingScroll();
    showToast('Резервная копия сохранена в GitHub');
  } catch (error) {
    button.disabled = false;
    button.innerHTML = label;
    if (error?.code === 'no-token') {
      openSyncSheet(() => rerenderKeepingScroll());
      return;
    }
    showToast(error?.message || 'Не удалось сохранить резервную копию', { error: true, duration: 5000 });
  }
}

async function syncDownloadFromSettings(button) {
  if (button.disabled) return;
  const label = button.innerHTML;
  button.disabled = true;
  button.textContent = 'Загружаю…';
  try {
    await downloadBackup();
    rerenderKeepingScroll();
    showToast('Данные загружены с GitHub');
  } catch (error) {
    button.disabled = false;
    button.innerHTML = label;
    if (error?.code === 'no-token') {
      openSyncSheet(() => rerenderKeepingScroll());
      return;
    }
    showToast(error?.message || 'Не удалось загрузить данные', { error: true, duration: 5000 });
  }
}

/* ---------------- Действия ---------------- */
app.addEventListener('click', (event) => {
  if (Date.now() < suppressClickUntil) return;
  const tab = event.target.closest('[data-tab]');
  if (tab) { switchTab(tab.dataset.tab); return; }

  if (event.target.closest('#theme-btn')) {
    openThemeSheet(getState().theme, (theme) => {
      setTheme(theme);
      applyTheme(theme);
      showToast(`Тема: ${THEME_LABELS[theme]}`);
    });
    return;
  }

  const actionEl = event.target.closest('[data-action]');
  if (!actionEl) return;
  const action = actionEl.dataset.action;

  if (action === 'prev-month') shiftMonth(-1);
  else if (action === 'next-month') shiftMonth(1);
  else if (action === 'open-month-picker') {
    openMonthPicker(viewYear, viewMonth, (year, month) => setMonth(year, month));
  } else if (action === 'open-day') {
    const dateKey = actionEl.dataset.date;
    if (!isSameMonth(dateKey, `${viewYear}-${String(viewMonth).padStart(2, '0')}-01`)) {
      viewYear = yearOf(dateKey);
      viewMonth = monthOf(dateKey);
      direction = '';
      renderActiveView();
    }
    openDaySheet(dateKey);
  } else if (action === 'new-shift') {
    openShiftSheet(null);
  } else if (action === 'edit-shift') {
    openShiftSheet(actionEl.dataset.id);
  } else if (action === 'new-vacation') {
    openVacationSheet(null, vacationYear, {
      onSaved: (year) => { vacationYear = year; renderActiveView({ scroll: true }); },
    });
  } else if (action === 'edit-vacation') {
    openVacationSheet(actionEl.dataset.id, vacationYear, {
      onSaved: (year) => { vacationYear = year; renderActiveView({ scroll: true }); },
    });
  } else if (action === 'vac-prev-year') {
    changeVacationYear(-1);
  } else if (action === 'vac-next-year') {
    changeVacationYear(1);
  } else if (action === 'vac-jump-month') {
    const group = main.querySelector(`[data-group-month="${Number(actionEl.dataset.month)}"]`);
    group?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } else if (action === 'set-theme') {
    const theme = actionEl.dataset.theme;
    if (!['system', 'light', 'dark'].includes(theme)) return;
    setTheme(theme);
    applyTheme(theme);
    showToast(`Тема: ${THEME_LABELS[theme]}`);
  } else if (action === 'set-palette') {
    const palette = actionEl.dataset.palette;
    if (!PALETTE_IDS.includes(palette)) return;
    setPalette(palette);
    applyPalette(palette);
    showToast(`Цвет: ${paletteTitle(palette)}`);
  } else if (action === 'export-data') {
    exportBackup().catch(() => showToast('Не удалось сохранить файл', { error: true }));
  } else if (action === 'import-data') {
    main.querySelector('#import-file')?.click();
  } else if (action === 'sync-open') {
    openSyncSheet(() => rerenderKeepingScroll());
  } else if (action === 'sync-upload') {
    syncUploadFromSettings(actionEl);
  } else if (action === 'sync-download') {
    syncDownloadFromSettings(actionEl);
  }
});

/* ---------------- Импорт из файла ---------------- */
main.addEventListener('change', async (event) => {
  const input = event.target.closest('#import-file');
  if (!input || !input.files || !input.files.length) return;
  const file = input.files[0];
  input.value = '';
  try {
    const text = await file.text();
    const data = JSON.parse(text);
    const source = data && typeof data === 'object' && data.state && typeof data.state === 'object'
      ? data.state
      : data;
    if (!source || typeof source !== 'object'
      || (!Array.isArray(source.shifts) && !Array.isArray(source.vacations) && !source.overrides)) {
      throw new Error('В файле нет данных календаря.');
    }
    openImportSheet(data, file.name);
  } catch (error) {
    showToast(error?.message || 'Не удалось прочитать файл', { error: true, duration: 4500 });
  }
});

/* ---------------- Свайпы по календарю ---------------- */
let touchStart = null;
main.addEventListener('touchstart', (event) => {
  if (activeTab !== 'calendar' || event.touches.length !== 1) { touchStart = null; return; }
  const t = event.touches[0];
  touchStart = { x: t.clientX, y: t.clientY, time: Date.now() };
}, { passive: true });

main.addEventListener('touchend', (event) => {
  if (!touchStart || activeTab !== 'calendar') { touchStart = null; return; }
  const t = event.changedTouches[0];
  if (!t) { touchStart = null; return; }
  const dx = t.clientX - touchStart.x;
  const dy = t.clientY - touchStart.y;
  const elapsed = Date.now() - touchStart.time;
  touchStart = null;
  if (elapsed < 650 && Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.45) {
    suppressClickUntil = Date.now() + 350;
    shiftMonth(dx < 0 ? 1 : -1);
  }
}, { passive: true });

/* ---------------- Клавиатура ---------------- */
document.addEventListener('keydown', (event) => {
  if (isOverlayOpen()) return;
  if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLSelectElement) return;
  if (activeTab !== 'calendar') return;
  if (event.key === 'ArrowLeft') { event.preventDefault(); shiftMonth(-1); }
  if (event.key === 'ArrowRight') { event.preventDefault(); shiftMonth(1); }
});

/* ---------------- Обновление даты ---------------- */
updateAppbarDate();
setInterval(() => {
  const now = todayKey();
  if (now !== lastToday) {
    updateAppbarDate();
    if (activeTab === 'calendar' && isSameMonth(now, `${viewYear}-${String(viewMonth).padStart(2, '0')}-01`)) {
      renderActiveView();
    }
    if (activeTab === 'vacation' && vacationYear === yearOf(now)) renderActiveView();
  }
}, 60_000);

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    const now = todayKey();
    if (now !== lastToday) {
      updateAppbarDate();
      renderActiveView();
    }
  }
});

/* ---------------- Подписка на данные ---------------- */
subscribe((state, meta) => {
  if (meta?.type === 'theme') {
    applyTheme(state.theme);
    if (activeTab === 'settings') rerenderKeepingScroll();
    return;
  }
  if (meta?.type === 'palette') {
    applyPalette(state.palette);
    if (activeTab === 'settings') rerenderKeepingScroll();
    return;
  }
  if (meta?.type === 'import') {
    applyTheme(state.theme);
    applyPalette(state.palette);
    if (activeTab === 'settings') rerenderKeepingScroll();
    else renderActiveView();
    return;
  }
  renderActiveView();
});

/* ---------------- Установка на iPhone ---------------- */
function isStandalone() {
  return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
}
function maybeShowInstallBanner() {
  if (!installBanner) return;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const webkit = /safari/i.test(navigator.userAgent) && !/crios|fxios|edgios|chrome/i.test(navigator.userAgent);
  let dismissed = false;
  try { dismissed = localStorage.getItem(INSTALL_KEY) === '1'; } catch { dismissed = false; }
  if (ios && webkit && !isStandalone() && !dismissed) {
    setTimeout(() => { installBanner.hidden = false; }, 900);
  }
}
installClose?.addEventListener('click', () => {
  installBanner.hidden = true;
  try { localStorage.setItem(INSTALL_KEY, '1'); } catch { /* noop */ }
});

/* ---------------- Service worker ---------------- */
function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  const hadController = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((reg) => {
    reg.addEventListener('updatefound', () => {
      const worker = reg.installing;
      if (!worker) return;
      worker.addEventListener('statechange', () => {
        if (worker.state === 'installed' && hadController) {
          showToast('Доступно обновление', {
            actionLabel: 'Обновить',
            duration: 10_000,
            onAction: () => {
              reloadingForUpdate = true;
              worker.postMessage({ type: 'SKIP_WAITING' });
            },
          });
        }
      });
    });
    setInterval(() => reg.update().catch(() => {}), 30 * 60 * 1000);
  }).catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloadingForUpdate) window.location.reload();
  });
}

/* ---------------- Запуск ---------------- */
if (isStandalone()) document.documentElement.classList.add('is-standalone');
applyTheme(getState().theme);
applyPalette(getState().palette);
updateTabbar();
renderActiveView();
maybeShowInstallBanner();
registerSW();
