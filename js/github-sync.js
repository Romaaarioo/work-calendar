import { exportState, importState } from './store.js';

const TOKEN_KEY = 'work-calendar:sync-token';
const GIST_KEY = 'work-calendar:sync-gist';
const URL_KEY = 'work-calendar:sync-url';
const SYNCED_KEY = 'work-calendar:sync-time';
const FILE_NAME = 'work-calendar.json';
const API = 'https://api.github.com';

export class SyncError extends Error {
  constructor(message, code = 'sync') {
    super(message);
    this.name = 'SyncError';
    this.code = code;
  }
}

function read(key) {
  try { return localStorage.getItem(key) || ''; } catch { return ''; }
}

function write(key, value) {
  try { localStorage.setItem(key, value); } catch { /* хранилище недоступно */ }
}

function remove(key) {
  try { localStorage.removeItem(key); } catch { /* хранилище недоступно */ }
}

export function getSyncInfo() {
  const token = read(TOKEN_KEY);
  const gistId = read(GIST_KEY);
  return {
    connected: Boolean(token && gistId),
    hasToken: Boolean(token),
    token,
    gistId,
    gistUrl: read(URL_KEY) || (gistId ? `https://gist.github.com/${gistId}` : ''),
    syncedAt: read(SYNCED_KEY),
  };
}

function normalizeToken(raw) {
  const token = String(raw || '').trim().replace(/^Bearer\s+/i, '');
  if (token && (token.length < 20 || /\s/.test(token))) {
    throw new SyncError('Ключ выглядит некорректно. Скопируйте токен GitHub целиком.', 'bad-token');
  }
  return token;
}

function normalizeGistId(raw) {
  let value = String(raw || '').trim();
  if (!value) return '';
  const fromUrl = value.match(/gist\.github\.com\/(?:[^/]+\/)?([a-f0-9]+)/i);
  if (fromUrl) value = fromUrl[1];
  if (!/^[a-f0-9]{8,64}$/i.test(value)) {
    throw new SyncError('ID Gist должен состоять из латинских букв и цифр.', 'bad-gist');
  }
  return value;
}

export function saveSyncSettings({ token, gistId }) {
  const cleanToken = normalizeToken(token);
  const cleanGist = normalizeGistId(gistId);
  if (!cleanToken) {
    clearSyncSettings();
    return getSyncInfo();
  }
  write(TOKEN_KEY, cleanToken);
  if (cleanGist) write(GIST_KEY, cleanGist);
  else remove(GIST_KEY);
  if (!cleanGist) {
    remove(URL_KEY);
    remove(SYNCED_KEY);
  }
  return getSyncInfo();
}

export function clearSyncSettings() {
  remove(TOKEN_KEY);
  remove(GIST_KEY);
  remove(URL_KEY);
  remove(SYNCED_KEY);
  return getSyncInfo();
}

function requireToken() {
  const token = read(TOKEN_KEY);
  if (!token) throw new SyncError('Сначала добавьте ключ GitHub.', 'no-token');
  return token;
}

async function api(path, token, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  let response;
  try {
    response = await fetch(`${API}${path}`, {
      ...options,
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(options.headers || {}),
      },
      signal: controller.signal,
    });
  } catch (error) {
    if (error?.name === 'AbortError') {
      throw new SyncError('GitHub не ответил. Проверьте интернет и попробуйте ещё раз.', 'network');
    }
    throw new SyncError('Не удалось связаться с GitHub. Проверьте интернет.', 'network');
  } finally {
    clearTimeout(timer);
  }

  let data = null;
  try { data = await response.json(); } catch { data = null; }
  if (!response.ok) {
    throw new SyncError(apiErrorText(response.status, data), response.status === 401 ? 'auth' : 'api');
  }
  return data;
}

function apiErrorText(status, data) {
  if (status === 401) return 'GitHub не принял ключ. Проверьте токен.';
  if (status === 403) return 'GitHub отклонил запрос. Нужны права Gists: Read and write.';
  if (status === 404) return 'Gist не найден. Проверьте ID или сохраните новую копию.';
  if (status === 422) return 'GitHub не принял резервную копию. Попробуйте ещё раз.';
  if (status === 429) return 'Слишком много запросов к GitHub. Попробуйте позже.';
  const message = data && typeof data.message === 'string' ? data.message : '';
  return message ? `GitHub: ${message}` : `Ошибка GitHub (${status}).`;
}

function backupPayload() {
  return JSON.stringify({
    app: 'work-calendar',
    version: 2,
    exportedAt: new Date().toISOString(),
    state: exportState(),
  }, null, 2);
}

function rememberGist(data) {
  if (!data || typeof data !== 'object') return;
  if (data.id) write(GIST_KEY, String(data.id));
  if (data.html_url) write(URL_KEY, String(data.html_url));
}

function stampSynced() {
  write(SYNCED_KEY, new Date().toISOString());
}

export async function uploadBackup() {
  const token = requireToken();
  const content = backupPayload();
  const gistId = read(GIST_KEY);
  let data;

  if (gistId) {
    data = await api(`/gists/${encodeURIComponent(gistId)}`, token, {
      method: 'PATCH',
      body: JSON.stringify({ files: { [FILE_NAME]: { content } } }),
    });
  } else {
    data = await api('/gists', token, {
      method: 'POST',
      body: JSON.stringify({
        description: 'Мой график — резервная копия',
        public: false,
        files: { [FILE_NAME]: { content } },
      }),
    });
  }

  rememberGist(data);
  stampSynced();
  return getSyncInfo();
}

async function findBackupGist(token) {
  const gists = await api('/gists?per_page=100', token);
  if (!Array.isArray(gists)) throw new SyncError('Не удалось получить список Gist.', 'api');
  const candidate = gists.find((gist) => gist?.files?.[FILE_NAME])
    || gists.find((gist) => /мой график|work-calendar/i.test(String(gist?.description || '')));
  if (!candidate) {
    throw new SyncError('На GitHub пока нет резервной копии. Сначала нажмите «Сохранить».', 'no-gist');
  }
  rememberGist(candidate);
  return String(candidate.id);
}

export async function downloadBackup() {
  const token = requireToken();
  let gistId = read(GIST_KEY);
  if (!gistId) gistId = await findBackupGist(token);

  const data = await api(`/gists/${encodeURIComponent(gistId)}`, token);
  rememberGist(data);

  const files = data && data.files ? data.files : {};
  const file = files[FILE_NAME]
    || Object.values(files).find((item) => item && /\.json$/i.test(String(item.filename || '')));
  if (!file) throw new SyncError('В этом Gist нет файла резервной копии.', 'no-file');

  let content = file.content;
  if ((file.truncated || !content) && file.raw_url) {
    let response;
    try {
      response = await fetch(file.raw_url, {
        headers: { Authorization: `Bearer ${token}` },
      });
    } catch {
      throw new SyncError('Не удалось скачать файл из Gist. Проверьте интернет.', 'network');
    }
    if (!response.ok) throw new SyncError(`GitHub не отдал файл (${response.status}).`, 'api');
    content = await response.text();
  }
  if (!content) throw new SyncError('Файл резервной копии пуст.', 'empty');

  let parsed;
  try {
    parsed = JSON.parse(content);
  } catch {
    throw new SyncError('В файле Gist повреждён JSON.', 'bad-json');
  }

  try {
    importState(parsed);
  } catch (error) {
    throw new SyncError(error?.message || 'В файле нет данных календаря.', 'bad-backup');
  }

  stampSynced();
  return { info: getSyncInfo(), fileName: file.filename || FILE_NAME };
}
