import { PALETTES } from './data.js';
import { getState, exportState, importState } from './store.js';
import { plural, pad2, escapeHtml } from './utils.js';
import { icon } from './ui.js';
import { openSheet, closeSheet, showToast } from './overlay.js';
import {
  getSyncInfo, saveSyncSettings, clearSyncSettings,
} from './github-sync.js';

const THEMES = [
  { id: 'system', icon: 'auto', label: 'Системная' },
  { id: 'light', icon: 'sun', label: 'Светлая' },
  { id: 'dark', icon: 'moon', label: 'Тёмная' },
];

const THEME_TITLES = { system: 'как в системе', light: 'светлая', dark: 'тёмная' };

function formatSyncTime(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('ru-RU', {
    day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit',
  });
}

function themeButton(theme, current) {
  const selected = theme.id === current;
  return `<button type="button" class="theme-seg ${selected ? 'is-selected' : ''}" data-action="set-theme" data-theme="${theme.id}" aria-pressed="${selected}">
    ${icon(theme.icon)}
    <span>${theme.label}</span>
  </button>`;
}

function paletteButton(palette, current) {
  const selected = palette.id === current;
  return `<button type="button" class="palette-option ${selected ? 'is-selected' : ''}" data-action="set-palette" data-palette="${palette.id}" aria-pressed="${selected}" aria-label="Палитра: ${escapeHtml(palette.label)}">
    <span class="palette-dot" style="background:linear-gradient(145deg, ${palette.from}, ${palette.to})">${icon('check')}</span>
    <span>${escapeHtml(palette.label)}</span>
  </button>`;
}

export function renderSettings() {
  const state = getState();
  const currentTheme = THEMES.find((theme) => theme.id === state.theme) || THEMES[0];
  const currentPalette = PALETTES.find((palette) => palette.id === state.palette) || PALETTES[0];
  const info = getSyncInfo();
  const syncMeta = [];
  if (info.connected) {
    syncMeta.push(`<span>Gist: <a href="${escapeHtml(info.gistUrl)}" target="_blank" rel="noopener noreferrer">открыть на GitHub</a></span>`);
    if (info.syncedAt) {
      syncMeta.push(`<span>Последняя синхронизация: ${escapeHtml(formatSyncTime(info.syncedAt))}</span>`);
    }
  } else if (info.hasToken) {
    syncMeta.push('<span>Ключ сохранён. При первом сохранении создастся приватный Gist.</span>');
  }

  return `<section class="view settings-view">
    <div class="page-head">
      <div>
        <h1 class="page-title">Настройки</h1>
        <p class="page-subtitle">Оформление, данные и синхронизация</p>
      </div>
    </div>

    <div class="settings-section">
      <div class="section-label">Оформление</div>
      <div class="settings-card">
        <div class="setting-head">
          <span class="setting-title">Тема</span>
          <span class="setting-value">${THEME_TITLES[state.theme] || 'как в системе'}</span>
        </div>
        <div class="theme-segmented" role="group" aria-label="Тема оформления">
          ${THEMES.map((theme) => themeButton(theme, state.theme)).join('')}
        </div>
      </div>

      <div class="settings-card">
        <div class="setting-head">
          <span class="setting-title">Основной цвет</span>
          <span class="setting-value">${escapeHtml(currentPalette.label)}</span>
        </div>
        <div class="palette-grid" role="group" aria-label="Основная палитра">
          ${PALETTES.map((palette) => paletteButton(palette, state.palette)).join('')}
        </div>
      </div>
    </div>

    <div class="settings-section">
      <div class="section-label">Данные</div>
      <div class="settings-card settings-list">
        <button type="button" class="setting-row" data-action="export-data">
          <span class="setting-row-icon">${icon('download')}</span>
          <span class="setting-row-main">
            <span class="setting-row-title">Экспорт</span>
            <span class="setting-row-sub">Скачать резервную копию в JSON</span>
          </span>
          <span class="setting-chev">${icon('chevron-right')}</span>
        </button>
        <button type="button" class="setting-row" data-action="import-data">
          <span class="setting-row-icon">${icon('upload')}</span>
          <span class="setting-row-main">
            <span class="setting-row-title">Импорт</span>
            <span class="setting-row-sub">Восстановить данные из файла</span>
          </span>
          <span class="setting-chev">${icon('chevron-right')}</span>
        </button>
        <input id="import-file" type="file" accept=".json,application/json" hidden>
      </div>
    </div>

    <div class="settings-section">
      <div class="section-label">Синхронизация</div>
      <div class="settings-card">
        <div class="sync-head">
          <span class="sync-brand">
            <span class="sync-icon">${icon('cloud')}</span>
            <span class="sync-name">GitHub Gist</span>
          </span>
          <span class="sync-status ${info.connected ? 'is-on' : ''}">
            <span class="dot"></span>${info.connected ? 'Подключено' : info.hasToken ? 'Нужен Gist' : 'Не подключено'}
          </span>
        </div>
        <p class="setting-text">Приватная резервная копия в Gist. Ключ хранится только на этом устройстве и не попадает в файл экспорта.</p>
        ${syncMeta.length ? `<div class="sync-meta">${syncMeta.join('')}</div>` : ''}
        <div class="settings-actions">
          <button type="button" class="btn btn-primary btn-small" data-action="sync-upload" ${info.hasToken ? '' : 'disabled'}>${icon('upload')} Сохранить</button>
          <button type="button" class="btn btn-secondary btn-small" data-action="sync-download" ${info.hasToken ? '' : 'disabled'}>${icon('download')} Загрузить</button>
        </div>
        <div class="settings-link-row">
          <button type="button" class="text-link" data-action="sync-open">${icon('key')} ${info.hasToken ? 'Настроить ключ' : 'Подключить GitHub'}</button>
        </div>
      </div>
    </div>

    <p class="settings-footnote">${icon('lock')} Данные хранятся локально на iPhone. Синхронизация с GitHub включается только по вашей команде.</p>
  </section>`;
}

export async function exportBackup() {
  const payload = {
    app: 'work-calendar',
    version: 2,
    exportedAt: new Date().toISOString(),
    state: exportState(),
  };
  const json = JSON.stringify(payload, null, 2);
  const now = new Date();
  const filename = `work-calendar-${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}.json`;
  const file = new File([json], filename, { type: 'application/json' });

  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Мой график — резервная копия' });
      return;
    } catch (error) {
      if (error?.name === 'AbortError') return;
    }
  }

  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  showToast('Резервная копия сохранена');
}

export function openImportSheet(raw, fileName, onImported) {
  const source = raw && typeof raw === 'object' && raw.state && typeof raw.state === 'object'
    ? raw.state
    : raw;
  const shifts = Array.isArray(source?.shifts) ? source.shifts.length : 0;
  const vacations = Array.isArray(source?.vacations) ? source.vacations.length : 0;
  const overrides = source?.overrides && typeof source.overrides === 'object'
    ? Object.keys(source.overrides).length
    : 0;
  const holidays = Array.isArray(source?.holidays) ? source.holidays.length : 0;
  const exportedDate = raw?.exportedAt ? new Date(raw.exportedAt) : null;
  const exportedText = exportedDate && !Number.isNaN(exportedDate.getTime())
    ? `Файл создан ${exportedDate.toLocaleString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })}`
    : '';

  const body = `<div class="import-summary">
      <div class="import-stat"><strong>${shifts}</strong><span>${plural(shifts, ['смена', 'смены', 'смен'])}</span></div>
      <div class="import-stat"><strong>${vacations}</strong><span>${plural(vacations, ['отпуск', 'отпуска', 'отпусков'])}</span></div>
      <div class="import-stat"><strong>${overrides}</strong><span>${plural(overrides, ['изменённый день', 'изменённых дня', 'изменённых дней'])}</span></div>
      <div class="import-stat"><strong>${holidays}</strong><span>${plural(holidays, ['праздник', 'праздника', 'праздников'])}</span></div>
    </div>
    <div class="info-card">${icon('spark')}<span>Текущие смены, отпуска, заметки и настройки будут заменены данными из файла.</span></div>
    ${exportedText ? `<p class="field-hint">${escapeHtml(exportedText)}</p>` : ''}`;

  const sheet = openSheet({
    eyebrow: 'Импорт',
    title: 'Импортировать данные?',
    subtitle: fileName ? escapeHtml(fileName) : 'Файл резервной копии',
    body,
    footer: '<button type="button" class="btn btn-secondary" data-import-cancel>Отмена</button><button type="button" class="btn btn-primary" data-import-confirm>Импортировать</button>',
  });

  sheet.querySelector('[data-import-cancel]').addEventListener('click', () => closeSheet());
  sheet.querySelector('[data-import-confirm]').addEventListener('click', () => {
    try {
      importState(raw);
      closeSheet();
      showToast('Данные импортированы');
      onImported?.();
    } catch (error) {
      showToast(error?.message || 'Не удалось импортировать данные', { error: true, duration: 5000 });
    }
  });
}

export function openSyncSheet(onSaved) {
  const info = getSyncInfo();
  const body = `<div class="field">
      <label class="field-label" for="sync-token">Личный токен GitHub</label>
      <input class="input" id="sync-token" type="password" value="${escapeHtml(info.token)}" placeholder="ghp_… или github_pat_…" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false">
      <p class="field-hint">Fine-grained token: Account permissions → Gists → Read and write. Классический токен: галочка «gist».</p>
    </div>
    <div class="field">
      <label class="field-label" for="sync-gist">ID Gist (необязательно)</label>
      <input class="input" id="sync-gist" value="${escapeHtml(info.gistId)}" placeholder="Оставьте пустым — создам сам" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false">
      <p class="field-hint">Можно вставить ссылку на Gist. Если оставить поле пустым, при первом сохранении создастся новый приватный Gist.</p>
    </div>
    <div class="info-card">${icon('lock')}<span>Ключ хранится только в localStorage этого устройства и не попадает в экспорт. Не вводите его на чужих устройствах.</span></div>
    <div class="form-error" id="sync-error" hidden></div>
    ${info.hasToken ? `<div class="reset-row"><button type="button" class="text-link" data-sync-clear>${icon('trash')} Отключить синхронизацию</button></div>` : ''}`;

  const sheet = openSheet({
    eyebrow: 'GitHub',
    title: info.hasToken ? 'Ключ доступа' : 'Подключить GitHub',
    subtitle: 'Приватная резервная копия в Gist',
    body,
    footer: `<button type="button" class="btn btn-secondary" data-sync-cancel>Отмена</button><button type="button" class="btn btn-primary" data-sync-save>${info.hasToken ? 'Сохранить' : 'Подключить'}</button>`,
  });

  const errorEl = sheet.querySelector('#sync-error');
  const showError = (message) => {
    if (!errorEl) return;
    errorEl.textContent = message;
    errorEl.hidden = false;
  };

  sheet.querySelector('[data-sync-cancel]').addEventListener('click', () => closeSheet());

  sheet.querySelector('[data-sync-save]').addEventListener('click', () => {
    const token = sheet.querySelector('#sync-token')?.value || '';
    const gistId = sheet.querySelector('#sync-gist')?.value || '';
    if (!token.trim()) {
      showError('Введите ключ GitHub или отключите синхронизацию.');
      return;
    }
    try {
      saveSyncSettings({ token, gistId });
      closeSheet();
      showToast('GitHub подключён');
      onSaved?.();
    } catch (error) {
      showError(error?.message || 'Не удалось сохранить ключ.');
    }
  });

  sheet.querySelector('[data-sync-clear]')?.addEventListener('click', () => {
    if (!window.confirm('Отключить синхронизацию и удалить ключ GitHub с этого устройства?')) return;
    clearSyncSettings();
    closeSheet();
    showToast('Синхронизация отключена');
    onSaved?.();
  });
}
