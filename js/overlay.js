import { icon } from './ui.js';

const overlay = document.getElementById('overlay');
const toastEl = document.getElementById('toast');

let closeTimer = 0;
let isOpen = false;
let lastFocused = null;
let dragCleanup = null;
let onKeyDown = null;
let toastTimer = 0;

export function openSheet(options) {
  const {
    eyebrow = '', title, subtitle = '', body = '', footer = '',
    onMount = null, className = '', grab = true,
  } = options;
  window.clearTimeout(closeTimer);
  window.clearTimeout(toastTimer);
  hideToast();

  if (!isOpen) lastFocused = document.activeElement;
  isOpen = true;
  overlay.hidden = false;
  const hasFoot = Boolean(footer);

  overlay.innerHTML = `
    <div class="sheet ${hasFoot ? 'has-foot' : ''} ${className}" role="dialog" aria-modal="true" aria-labelledby="sheet-title"${subtitle ? ' aria-describedby="sheet-subtitle"' : ''}>
      ${grab ? '<div class="sheet-grab" data-sheet-grab></div>' : ''}
      <div class="sheet-head">
        <div class="sheet-head-text">
          ${eyebrow ? `<div class="sheet-eyebrow">${eyebrow}</div>` : ''}
          <h2 class="sheet-title" id="sheet-title" tabindex="-1">${title}</h2>
          ${subtitle ? `<p class="sheet-subtitle" id="sheet-subtitle">${subtitle}</p>` : ''}
        </div>
        <button class="sheet-close" type="button" data-sheet-close aria-label="Закрыть">${icon('x')}</button>
      </div>
      <div class="sheet-scroll">${body}</div>
      ${hasFoot ? `<div class="sheet-foot">${footer}</div>` : ''}
    </div>`;

  const sheet = overlay.querySelector('.sheet');
  const titleEl = sheet.querySelector('.sheet-title');
  requestAnimationFrame(() => {
    overlay.classList.add('open');
    setTimeout(() => titleEl?.focus({ preventScroll: true }), 30);
  });

  overlay.querySelectorAll('[data-sheet-close]').forEach((btn) => {
    btn.addEventListener('click', () => closeSheet());
  });
  overlay.addEventListener('click', backdropClick);
  onKeyDown = (event) => {
    if (event.key === 'Escape') { event.preventDefault(); closeSheet(); return; }
    if (event.key !== 'Tab') return;
    const focusables = getFocusable(sheet);
    if (!focusables.length) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault(); last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault(); first.focus();
    }
  };
  document.addEventListener('keydown', onKeyDown);
  dragCleanup = setupDrag(sheet, closeSheet);
  if (onMount) onMount(sheet);
  return sheet;
}

function backdropClick(event) {
  if (event.target === overlay) closeSheet();
}

function getFocusable(root) {
  return [...root.querySelectorAll('a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])')]
    .filter((el) => el.offsetParent !== null || el === document.activeElement);
}

export function closeSheet(immediate = false) {
  if (!isOpen) return;
  isOpen = false;
  window.clearTimeout(closeTimer);
  if (onKeyDown) {
    document.removeEventListener('keydown', onKeyDown);
    onKeyDown = null;
  }
  if (!immediate) dragCleanup?.restore();
  dragCleanup?.destroy();
  dragCleanup = null;
  overlay.removeEventListener('click', backdropClick);
  overlay.classList.remove('open');
  if (immediate) {
    overlay.hidden = true;
    overlay.innerHTML = '';
  } else {
    closeTimer = window.setTimeout(() => {
      overlay.hidden = true;
      overlay.innerHTML = '';
    }, 330);
  }
  if (lastFocused && typeof lastFocused.focus === 'function' && document.contains(lastFocused)) {
    setTimeout(() => lastFocused?.focus({ preventScroll: true }), immediate ? 0 : 320);
  }
}

function setupDrag(sheet, closeFn) {
  const grab = sheet.querySelector('[data-sheet-grab]');
  if (!grab) return { destroy() {}, restore() {} };
  let startY = 0;
  let delta = 0;
  let dragging = false;
  let activeId = null;

  const onStart = (event) => {
    if (event.button !== undefined && event.button !== 0) return;
    dragging = true;
    delta = 0;
    startY = event.clientY;
    activeId = event.pointerId;
    sheet.classList.add('is-dragging');
    grab.setPointerCapture?.(event.pointerId);
  };
  const onMove = (event) => {
    if (!dragging || event.pointerId !== activeId) return;
    delta = Math.max(0, event.clientY - startY);
    sheet.style.transform = `translateY(${delta}px)`;
  };
  const finish = (event) => {
    if (!dragging || (event.pointerId !== undefined && event.pointerId !== activeId)) return;
    dragging = false;
    activeId = null;
    sheet.classList.remove('is-dragging');
    if (delta > 92) {
      closeFn();
    } else {
      sheet.style.transform = '';
    }
    delta = 0;
  };
  const onCancel = () => {
    dragging = false;
    activeId = null;
    sheet.classList.remove('is-dragging');
    sheet.style.transform = '';
    delta = 0;
  };

  grab.addEventListener('pointerdown', onStart);
  grab.addEventListener('pointermove', onMove);
  grab.addEventListener('pointerup', finish);
  grab.addEventListener('pointercancel', onCancel);

  return {
    restore() { sheet.style.transform = ''; },
    destroy() {
      grab.removeEventListener('pointerdown', onStart);
      grab.removeEventListener('pointermove', onMove);
      grab.removeEventListener('pointerup', finish);
      grab.removeEventListener('pointercancel', onCancel);
      sheet.style.transform = '';
    },
  };
}

export function showToast(message, options = {}) {
  const { actionLabel = '', onAction = null, error = false, duration = 2800 } = options;
  window.clearTimeout(toastTimer);
  toastEl.innerHTML = '';
  toastEl.classList.toggle('is-error', error);
  const text = document.createElement('span');
  text.textContent = message;
  toastEl.appendChild(text);
  if (actionLabel && onAction) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = actionLabel;
    btn.addEventListener('click', () => {
      hideToast();
      onAction();
    }, { once: true });
    toastEl.appendChild(btn);
  }
  toastEl.classList.add('show');
  toastTimer = window.setTimeout(hideToast, duration);
}

export function hideToast() {
  toastEl.classList.remove('show');
  toastEl.innerHTML = '';
}

export function isOverlayOpen() { return isOpen; }
