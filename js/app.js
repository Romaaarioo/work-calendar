import {
  todayKey, yearOf, monthOf, shortDateText, isSameMonth,
} from './utils.js';
import { subscribe, getState, setTheme } from './store.js';
import { renderCalendar } from './calendar-view.js';
import { renderShifts } from './shifts-view.js';
import { renderVacations } from './vacation-view.js';
import {
  openDaySheet, openShiftSheet, openVacationSheet, openMonthPicker, openThemeSheet,
} from './sheets.js';
import { isOverlayOpen, showToast } from './overlay.js';
import { INSTALL_KEY } from './data.js';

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
  } else {
    main.innerHTML = renderVacations(vacationYear);
  }
  direction = '';
  if (scroll) main.scrollTop = 0;
  updateTabbar();
  const names = { calendar: 'Календарь', shifts: 'Смены', vacation: 'Отпуск' };
  document.title = `${names[activeTab]} — Мой график`;
  if (srLive) srLive.textContent = names[activeTab];
}

function switchTab(tab) {
  if (!['calendar', 'shifts', 'vacation'].includes(tab) || tab === activeTab) return;
  activeTab = tab;
  renderActiveView({ scroll: true });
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
subscribe((_state, meta) => {
  if (meta?.type === 'theme') {
    applyTheme(_state.theme);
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
applyTheme(getState().theme);
updateTabbar();
renderActiveView();
maybeShowInstallBanner();
registerSW();
