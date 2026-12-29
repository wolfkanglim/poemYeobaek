/* 공개 작품 카탈로그 · 스튜디오 초안 · 시평 — 로컬 전용 데이터 계층 */

import { downloadText } from './poem.js';
import { listComments, addComment, removeComment, commentCount } from './comments.js';

const CATALOG_URL = './data/poems.json';
const LOCAL_CATALOG_KEY = 'yeobaek.catalog.local.v1';
const UPLOADS_KEY = 'yeobaek.uploads.v1';
const DRAFT_KEY = 'yeobaek.studio.draft.v1';
const DELETED_KEY = 'yeobaek.catalog.deleted.v1';
const AUTHOR_KEY = 'yeobaek.studio.author.v1';

/** 기본 배경 그림 — 온라인 프리셋의 첫 번째 이미지 */
export const DEFAULT_BACKGROUND_URL = 'https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=1400&q=80';

export const DEFAULT_STYLE = {
  font: 'serif',
  align: 'center',
  background: DEFAULT_BACKGROUND_URL,
  music: '',
  border: 'thin',
  effect: 'fadeUp',
  duration: 12,
  particle: 'none',
  particleCount: 30,
  particleSpeed: 1,
  particleDirection: 'down',
};

/** 업로드 영상의 기본 배경 음악 — 소리가 없는 영상도 비지 않도록 잔잔한 합성 음악을 켭니다. */
export const DEFAULT_UPLOAD_MUSIC = 'ambient:night';

const FALLBACK_ITEMS = [
  {
    id: 'fallback-1',
    type: 'video',
    title: '별이 되는 밤',
    author: '데이비드',
    body: '해가 지면\n말들이 먼저 잠든다\n\n내가 아끼던 한 줄이\n창문 너머로 떠오른다',
    style: { ...DEFAULT_STYLE, effect: 'typewriter', border: 'gold', font: 'batang', music: 'ambient:night' },
  },
  {
    id: 'fallback-2',
    type: 'video',
    title: '쉼표',
    author: '데이비드',
    body: '문장을 멈추면\n그 자리에\n숲이 자란다',
    style: { ...DEFAULT_STYLE, effect: 'fadeUp', border: 'frame' },
  },
];

function normalizeMedia(value) {
  if (!value || typeof value !== 'object') return null;
  const id = String(value.id || '').trim();
  const src = String(value.src || value.url || '').trim();
  if (!id && !src) return null;
  const media = {
    ...(id ? { id } : {}),
    ...(src ? { src } : {}),
    name: String(value.name || ''),
    mime: String(value.mime || ''),
    size: Number(value.size) || 0,
    duration: Number(value.duration) || 0,
    width: Number(value.width) || 0,
    height: Number(value.height) || 0,
    hasAudio: typeof value.hasAudio === 'boolean' ? value.hasAudio : null,
    musicEmbedded: value.musicEmbedded === true,
    thumbnail: String(value.thumbnail || ''),
    savedAt: value.savedAt || '',
  };
  return media;
}

const VALID_ALIGNS = new Set(['left', 'center', 'right', 'justify', 'pre']);

function normalizeAlign(value) {
  const name = String(value || '').trim();
  return VALID_ALIGNS.has(name) ? name : 'center';
}

const VALID_PARTICLES = new Set(['none', 'stars', 'snow', 'rain', 'fireflies', 'dust', 'petals', 'leaves', 'falling', 'hearts', 'bubbles']);
const VALID_PARTICLE_DIRECTIONS = new Set(['down', 'up', 'left', 'right', 'drift']);

export function normalizeParticle(value) {
  const name = String(value || '').trim();
  return VALID_PARTICLES.has(name) ? name : 'none';
}

export function normalizeParticleDirection(value) {
  const name = String(value || '').trim();
  return VALID_PARTICLE_DIRECTIONS.has(name) ? name : 'down';
}

export function normalizeParticleCount(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 30;
  return Math.min(120, Math.max(5, Math.round(n)));
}

export function normalizeParticleSpeed(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 1;
  return Math.min(3, Math.max(0.2, Math.round(n * 10) / 10));
}

function normalizeItem(item, index) {
  if (!item || typeof item !== 'object') return null;
  const media = normalizeMedia(item.media);
  const genres = Array.from(new Set(
    (Array.isArray(item.genres) ? item.genres : (item.genres ? [item.genres] : []))
      .map((genre) => String(genre).trim())
      .filter(Boolean),
  ));
  return {
    id: String(item.id || `item-${Date.now()}-${index}`),
    type: media ? 'video' : (item.type === 'video' ? 'video' : 'card'),
    title: String(item.title || '제목 없는 시'),
    author: String(item.author || '').trim(),
    body: String(item.body ?? item.text ?? ''),
    date: String(item.date || '').trim(),
    place: String(item.place || '').trim(),
    genres,
    quote: String(item.quote || '').trim(),
    keywords: String(item.keywords || '').trim(),
    createdAt: item.createdAt || new Date().toISOString(),
    style: {
      ...DEFAULT_STYLE,
      ...(item.style || {}),
      align: normalizeAlign(item.style && item.style.align),
      particle: normalizeParticle((item.style && item.style.particle) || DEFAULT_STYLE.particle),
      particleCount: normalizeParticleCount((item.style && item.style.particleCount) ?? DEFAULT_STYLE.particleCount),
      particleSpeed: normalizeParticleSpeed((item.style && item.style.particleSpeed) ?? DEFAULT_STYLE.particleSpeed),
      particleDirection: normalizeParticleDirection((item.style && item.style.particleDirection) || DEFAULT_STYLE.particleDirection),
    },
    ...(media ? { media } : {}),
  };
}

export function normalizeCatalog(value) {
  const raw = Array.isArray(value) ? value : (value && Array.isArray(value.items) ? value.items : []);
  return raw.map(normalizeItem).filter(Boolean);
}

/** 같은 id의 작품이 두 번 보이지 않도록 업로드 목록과 기본 목록을 합칩니다. */
function mergeUnique(...lists) {
  const seen = new Set();
  const merged = [];
  lists.flat().forEach((item) => {
    if (!item || seen.has(item.id)) return;
    seen.add(item.id);
    merged.push(item);
  });
  return merged;
}

function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

/** 정적 poems.json처럼 브라우저에서 고칠 수 없는 작품은 삭제 ID를 기억해 로컬에서 숨깁니다. */
function readDeletedIds() {
  const saved = readJSON(DELETED_KEY, []);
  return Array.isArray(saved) ? saved.map(String) : [];
}

function writeDeletedIds(ids) {
  const unique = Array.from(new Set(ids.map(String)));
  try {
    localStorage.setItem(DELETED_KEY, JSON.stringify(unique));
    return true;
  } catch {
    return false;
  }
}

/**
 * 업로드 메타데이터(원본 파일 제외)만 localStorage에 보관합니다.
 * 배경 음악을 고르지 않은 기존 업로드에는 기본 음악을 채워, 영상이 소리 없이 재생되지 않게 합니다.
 * “음악 없음”을 직접 고른 업로드는 music: 'none'으로 저장되어 그대로 유지됩니다.
 */
export function loadUploads() {
  const saved = readJSON(UPLOADS_KEY, []);
  return normalizeCatalog(saved).map((item) => {
    if (item.media && !item.media.musicEmbedded && !item.style.music) {
      return { ...item, style: { ...item.style, music: DEFAULT_UPLOAD_MUSIC } };
    }
    return item;
  });
}

export function saveUploads(items) {
  try {
    localStorage.setItem(UPLOADS_KEY, JSON.stringify(normalizeCatalog(items)));
    return true;
  } catch {
    return false;
  }
}

/** 정적 JSON을 먼저 읽고, 업로드 영상과 로컬 발행본을 앞에 합칩니다. */
export async function loadPublished() {
  let base = [];
  try {
    const response = await fetch(CATALOG_URL, { cache: 'no-store' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    base = normalizeCatalog(await response.json());
  } catch {
    base = normalizeCatalog(FALLBACK_ITEMS);
  }

  const uploads = loadUploads();
  const local = readJSON(LOCAL_CATALOG_KEY, null);
  const deleted = new Set(readDeletedIds());
  const visible = (items) => items.filter((item) => !deleted.has(item.id));

  if (local && Array.isArray(local.items)) {
    return { items: visible(mergeUnique(uploads, normalizeCatalog(local))), source: 'local' };
  }
  return {
    items: visible(mergeUnique(uploads, base)),
    source: uploads.length ? 'mixed' : 'file',
  };
}

export function hasLocalCatalog() {
  return Boolean(readJSON(LOCAL_CATALOG_KEY, null));
}

export function resetLocalCatalog() {
  try {
    localStorage.removeItem(LOCAL_CATALOG_KEY);
    localStorage.removeItem(DELETED_KEY);
  } catch { /* noop */ }
}

/**
 * 목록에서 작품을 삭제합니다.
 * 업로드·로컬 발행본은 저장소에서 바로 지우고, poems.json처럼 파일로 제공되는 작품은
 * 삭제 ID를 기억해 이 브라우저에서 보이지 않게 합니다. (원본 파일은 삭제하지 않습니다.)
 */
export function deleteCatalogItem(id) {
  const key = String(id || '');
  if (!key) return false;

  const uploads = loadUploads();
  const nextUploads = uploads.filter((item) => item.id !== key);
  if (nextUploads.length !== uploads.length && !saveUploads(nextUploads)) return false;

  const local = readJSON(LOCAL_CATALOG_KEY, null);
  if (local && Array.isArray(local.items)) {
    const nextItems = local.items.filter((item) => String(item.id) !== key);
    if (nextItems.length !== local.items.length) {
      try {
        localStorage.setItem(LOCAL_CATALOG_KEY, JSON.stringify({ ...local, items: nextItems }));
      } catch {
        return false;
      }
    }
  }

  const deleted = readDeletedIds();
  if (!deleted.includes(key) && !writeDeletedIds([...deleted, key])) return false;
  return true;
}

/** 카탈로그를 로컬에 발행(저장)합니다. 업로드 영상은 별도 보관합니다. */
export function publishCatalog(items) {
  const published = normalizeCatalog(items).filter((item) => !item.media || item.media.src || item.media.url);
  const payload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    items: published,
  };
  try { localStorage.setItem(LOCAL_CATALOG_KEY, JSON.stringify(payload)); } catch { /* noop */ }
  // 다시 발행한 작품은 이전에 삭제 표시가 있어도 보이도록 되살립니다.
  const publishedIds = new Set(published.map((item) => item.id));
  writeDeletedIds(readDeletedIds().filter((id) => !publishedIds.has(id)));
  return payload;
}

/** 현재 발행된 카탈로그를 poems.json 파일로 다운로드합니다. */
export function downloadCatalog(items) {
  const published = normalizeCatalog(items).filter((item) => !item.media || item.media.src || item.media.url);
  const payload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    items: published,
  };
  downloadText('poems.json', JSON.stringify(payload, null, 2));
  return payload;
}

export function makeItemId() {
  if (globalThis.crypto && typeof crypto.randomUUID === 'function') return `p-${crypto.randomUUID().slice(0, 8)}`;
  return `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function loadDraft() {
  const draft = readJSON(DRAFT_KEY, null) || {};
  return {
    ...DEFAULT_STYLE,
    title: '',
    author: '',
    body: '',
    type: 'video',
    date: '',
    place: '',
    genres: [],
    quote: '',
    keywords: '',
    ...draft,
  };
}

export function loadSavedAuthor() {
  try { return localStorage.getItem(AUTHOR_KEY) || ''; } catch { return ''; }
}

export function saveAuthor(name) {
  try {
    const value = String(name || '').trim();
    if (value) localStorage.setItem(AUTHOR_KEY, value);
    else localStorage.removeItem(AUTHOR_KEY);
    return true;
  } catch {
    return false;
  }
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
