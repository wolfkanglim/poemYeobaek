/* 보관함 — localStorage 저장 */

const KEY = 'yeobaek.poems.v1';
const MAX_ITEMS = 60;

function makeId() {
  if (globalThis.crypto && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function read() {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function write(items) {
  try {
    localStorage.setItem(KEY, JSON.stringify(items.slice(0, MAX_ITEMS)));
    return true;
  } catch {
    return false;
  }
}

export function listPoems() {
  return read().sort((a, b) => b.createdAt - a.createdAt);
}

export function getPoem(id) {
  return read().find((item) => item.id === id) || null;
}

export function savePoem({ title, original, formatted, text, stats }) {
  const items = read();
  const item = {
    id: makeId(),
    title: title || '제목 없는 시',
    original: original || '',
    formatted: formatted || '',
    text: text || formatted || '',
    stats: stats || {},
    createdAt: Date.now(),
  };
  items.unshift(item);
  return write(items) ? item : null;
}

export function removePoem(id) {
  return write(read().filter((item) => item.id !== id));
}

export function exportPoems() {
  const items = read();
  if (!items.length) return '';
  return items.map((item) => [
    `제목: ${item.title}`,
    `저장일: ${new Date(item.createdAt).toLocaleString('ko-KR')}`,
    '',
    item.formatted || item.text || '',
    '—'.repeat(24),
    '',
  ].join('\n')).join('\n');
}
