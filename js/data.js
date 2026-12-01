/* 공개 작품 카탈로그 · 스튜디오 초안 · 시평 — 로컬 전용 데이터 계층 */

import { downloadText } from './poem.js';
import { listComments, addComment, removeComment, commentCount } from './comments.js';

const CATALOG_URL = './data/poems.json';
const LOCAL_CATALOG_KEY = 'yeobaek.catalog.local.v1';
const DRAFT_KEY = 'yeobaek.studio.draft.v1';

export const DEFAULT_STYLE = {
  font: 'serif',
  background: '',
  music: '',
  border: 'thin',
  effect: 'fade',
  duration: 12,
};

const FALLBACK_ITEMS = [
  {
    id: 'fallback-1',
    type: 'video',
    title: '별이 되는 밤',
    body: '해가 지면\n말들이 먼저 잠든다\n\n내가 아끼던 한 줄이\n창문 너머로 떠오른다',
    style: { ...DEFAULT_STYLE, effect: 'typewriter', border: 'gold', font: 'batang', music: 'ambient:night' },
  },
  {
    id: 'fallback-2',
    type: 'video',
    title: '쉼표',
    body: '문장을 멈추면\n그 자리에\n숲이 자란다',
    style: { ...DEFAULT_STYLE, effect: 'fade', border: 'frame' },
  },
];

function normalizeItem(item, index) {
  if (!item || typeof item !== 'object') return null;
  return {
    id: String(item.id || `item-${Date.now()}-${index}`),
    type: item.type === 'video' ? 'video' : 'card',
    title: String(item.title || '제목 없는 시'),
    body: String(item.body ?? item.text ?? ''),
    createdAt: item.createdAt || new Date().toISOString(),
    style: { ...DEFAULT_STYLE, ...(item.style || {}) },
  };
}

export function normalizeCatalog(value) {
  const raw = Array.isArray(value) ? value : (value && Array.isArray(value.items) ? value.items : []);
  return raw.map(normalizeItem).filter(Boolean);
}

function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

/** 정적 JSON을 먼저 읽고, 로컬에서 발행한 카탈로그가 있으면 그것을 우선합니다. */
export async function loadPublished() {
  let base = [];
  try {
    const response = await fetch(CATALOG_URL, { cache: 'no-store' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    base = normalizeCatalog(await response.json());
  } catch {
    base = normalizeCatalog(FALLBACK_ITEMS);
  }

  const local = readJSON(LOCAL_CATALOG_KEY, null);
  if (local && Array.isArray(local.items)) {
    return { items: normalizeCatalog(local), source: 'local' };
  }
  return { items: base, source: 'file' };
}

export function hasLocalCatalog() {
  return Boolean(readJSON(LOCAL_CATALOG_KEY, null));
}

export function resetLocalCatalog() {
  try { localStorage.removeItem(LOCAL_CATALOG_KEY); } catch { /* noop */ }
}

/** 카탈로그를 로컬에 반영하고 poems.json 파일로 다운로드합니다. */
export function publishCatalog(items) {
  const payload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    items: normalizeCatalog(items),
  };
  try { localStorage.setItem(LOCAL_CATALOG_KEY, JSON.stringify(payload)); } catch { /* noop */ }
  downloadText('poems.json', JSON.stringify(payload, null, 2));
  return payload;
}

export function makeItemId() {
  if (globalThis.crypto && typeof crypto.randomUUID === 'function') return `p-${crypto.randomUUID().slice(0, 8)}`;
  return `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function loadDraft() {
  const draft = readJSON(DRAFT_KEY, null) || {};
  return { ...DEFAULT_STYLE, title: '', body: '', type: 'video', ...draft };
}

export function saveDraft(draft) {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

/* 시평은 작품 ID를 키로 저장해 본문을 고쳐도 댓글이 유지됩니다. */
export const listItemComments = (id) => listComments(id);
export const addItemComment = (id, data) => addComment(id, data);
export const removeItemComment = (id, commentId) => removeComment(id, commentId);
export const countItemComments = (id) => commentCount(id);
