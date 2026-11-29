import { updateUserProfile } from './api';

const STORAGE_KEY_GLOBAL = 'isaac_textarea_sizes_v1';
const MIN_HEIGHT_PX = 56;
const MAX_HEIGHT_PX = 900;

let activeUserId = null;
let activeProfile = null;
let activeOnProfileUpdated = null;
let cachedSizes = {};
let initialized = false;
let cloudSyncTimer = null;
let resizeObserver = null;
let mutationObserver = null;
const trackedElements = new WeakSet();
let pointerActiveTarget = null;
let pointerStartHeight = 0;

function getStorageKey(uid = activeUserId) {
  return uid ? `${STORAGE_KEY_GLOBAL}_u_${uid}` : STORAGE_KEY_GLOBAL;
}

function loadMapFromStorage(uid = activeUserId) {
  if (typeof window === 'undefined') return {};
  try {
    const rawUser = uid ? localStorage.getItem(getStorageKey(uid)) : null;
    const rawGlobal = localStorage.getItem(STORAGE_KEY_GLOBAL);
    const parsedGlobal = rawGlobal ? JSON.parse(rawGlobal) : {};
    const parsedUser = rawUser ? JSON.parse(rawUser) : {};
    return {
      ...(parsedGlobal && typeof parsedGlobal === 'object' ? parsedGlobal : {}),
      ...(parsedUser && typeof parsedUser === 'object' ? parsedUser : {}),
    };
  } catch {
    return {};
  }
}

function saveMapToStorage(map, uid = activeUserId) {
  if (typeof window === 'undefined') return;
  try {
    const serialized = JSON.stringify(map);
    localStorage.setItem(STORAGE_KEY_GLOBAL, serialized);
    if (uid) {
      localStorage.setItem(getStorageKey(uid), serialized);
    }
  } catch {
    // Ignora limite de quota do navegador
  }
}

function clampHeight(px) {
  const num = Math.round(Number(px) || 0);
  return Math.max(MIN_HEIGHT_PX, Math.min(MAX_HEIGHT_PX, num));
}

function normalizeKeyPart(val = '') {
  return String(val || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

/**
 * Gera chave deterministica estavel para identificar cada textarea em qualquer tela ou modal.
 */
export function resolveTextareaKey(el) {
  if (!el || typeof window === 'undefined') return '';
  if (el.id === 'isaac-chat-input' || el.dataset?.noResize === 'true') return '';

  const explicit =
    el.dataset?.resizeKey ||
    el.getAttribute('data-resize-key') ||
    el.id ||
    el.getAttribute('name');
  if (explicit) {
    return `k:${normalizeKeyPart(explicit)}`;
  }

  const routePart = normalizeKeyPart(window.location.pathname || 'home') || 'home';
  const labelHint =
    el.getAttribute('aria-label') ||
    el.getAttribute('placeholder') ||
    el.closest('div')?.querySelector('label')?.textContent ||
    'textarea';

  const containerHint = el.closest('form')?.id || el.closest('[id]')?.id || '';
  return `auto:${routePart}:${normalizeKeyPart(containerHint)}:${normalizeKeyPart(labelHint)}`;
}

function applySavedHeight(el) {
  const key = resolveTextareaKey(el);
  if (!key) return;
  const saved = Number(cachedSizes[key] || 0);
  if (saved >= MIN_HEIGHT_PX && saved <= MAX_HEIGHT_PX) {
    el.dataset.userResizedHeight = String(saved);
    el.style.height = `${saved}px`;
  }
}

function scheduleCloudSync() {
  if (!activeUserId) return;
  if (cloudSyncTimer) clearTimeout(cloudSyncTimer);
  cloudSyncTimer = setTimeout(async () => {
    try {
      const uid = activeUserId;
      if (!uid) return;
      const basePrefs = activeProfile?.preferences && typeof activeProfile.preferences === 'object'
        ? activeProfile.preferences
        : {};
      const nextPrefs = {
        ...basePrefs,
        textarea_sizes: cachedSizes,
      };
      const res = await updateUserProfile(uid, { preferences: nextPrefs });
      if (activeOnProfileUpdated && res?.profile) {
        activeOnProfileUpdated(res.profile);
      }
    } catch {
      // Silencioso: localStorage continua garantindo persistencia local imediata
    }
  }, 1500);
}

function persistTextareaHeight(el, rawHeight) {
  const key = resolveTextareaKey(el);
  if (!key) return;
  const clamped = clampHeight(rawHeight);
  const current = Number(cachedSizes[key] || 0);
  if (Math.abs(clamped - current) < 2) return;

  el.dataset.userResizedHeight = String(clamped);
  el.style.height = `${clamped}px`;
  cachedSizes = {
    ...cachedSizes,
    [key]: clamped,
  };
  saveMapToStorage(cachedSizes, activeUserId);
  scheduleCloudSync();
}

function attachTextarea(el) {
  if (!el || trackedElements.has(el)) return;
  if (el.id === 'isaac-chat-input' || el.dataset?.noResize === 'true') return;
  trackedElements.add(el);

  applySavedHeight(el);
  if (resizeObserver) {
    resizeObserver.observe(el);
  }
}

function scanAndAttachAllTextareas(root = document) {
  if (!root || typeof root.querySelectorAll !== 'function') return;
  const list = root.querySelectorAll('textarea');
  list.forEach((el) => attachTextarea(el));
}

export function hydrateTextareaSizesFromProfile(userId, preferences) {
  if (userId) activeUserId = userId;
  const localMap = loadMapFromStorage(activeUserId);
  const cloudMap =
    preferences?.textarea_sizes && typeof preferences.textarea_sizes === 'object'
      ? preferences.textarea_sizes
      : {};

  cachedSizes = {
    ...cloudMap,
    ...localMap,
  };
  saveMapToStorage(cachedSizes, activeUserId);

  if (typeof document !== 'undefined') {
    document.querySelectorAll('textarea').forEach((el) => applySavedHeight(el));
  }
}

export function setTextareaPersistenceContext({ userId = null, profile = null, onProfileUpdated = null } = {}) {
  activeUserId = userId || null;
  activeProfile = profile || null;
  activeOnProfileUpdated = onProfileUpdated || null;
  hydrateTextareaSizesFromProfile(activeUserId, activeProfile?.preferences);
}

export function initGlobalTextareaResizePersistence() {
  if (initialized || typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }
  initialized = true;
  cachedSizes = loadMapFromStorage(activeUserId);

  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const el = entry.target;
        if (!(el instanceof HTMLTextAreaElement)) continue;
        if (el.id === 'isaac-chat-input' || el.dataset?.noResize === 'true') continue;

        // Detecta alteracao explicita de height inline feita pelo usuario via resize handle nativo
        const inlineH = parseFloat(el.style?.height || '0');
        const userPrev = Number(el.dataset?.userResizedHeight || 0);
        const isPointerDraggingThis = pointerActiveTarget === el;

        if (inlineH > 0 && (isPointerDraggingThis || Math.abs(inlineH - userPrev) >= 2)) {
          // Evita gravar se for auto-grow inicial sem interacao e sem diferenca real
          if (isPointerDraggingThis) {
            persistTextareaHeight(el, inlineH);
          }
        }
      }
    });
  }

  window.addEventListener(
    'pointerdown',
    (e) => {
      const target = e.target;
      if (target instanceof HTMLTextAreaElement && target.id !== 'isaac-chat-input') {
        pointerActiveTarget = target;
        pointerStartHeight = target.offsetHeight || 0;
      } else {
        pointerActiveTarget = null;
        pointerStartHeight = 0;
      }
    },
    true
  );

  const finalizePointerResize = () => {
    const el = pointerActiveTarget;
    pointerActiveTarget = null;
    if (!el || !(el instanceof HTMLTextAreaElement)) return;
    if (el.id === 'isaac-chat-input' || el.dataset?.noResize === 'true') return;

    const endHeight = el.offsetHeight || parseFloat(el.style?.height || '0');
    if (endHeight >= MIN_HEIGHT_PX && Math.abs(endHeight - pointerStartHeight) >= 3) {
      persistTextareaHeight(el, endHeight);
    }
  };

  window.addEventListener('pointerup', finalizePointerResize, true);
  window.addEventListener('pointercancel', finalizePointerResize, true);

  scanAndAttachAllTextareas(document);

  if (typeof MutationObserver !== 'undefined' && document.body) {
    mutationObserver = new MutationObserver((mutations) => {
      for (const m of mutations) {
        for (const node of m.addedNodes) {
          if (node instanceof HTMLTextAreaElement) {
            attachTextarea(node);
          } else if (node instanceof Element) {
            scanAndAttachAllTextareas(node);
          }
        }
      }
    });
    mutationObserver.observe(document.body, { childList: true, subtree: true });
  }
}
