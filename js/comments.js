/* 시평/댓글 — localStorage 저장 */

const PREFIX = 'yeobaek.comments.v1:';

function makeId() {
  if (globalThis.crypto && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function read(key) {
  try {
    const value = JSON.parse(localStorage.getItem(PREFIX + key) || '[]');
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function write(key, items) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(items));
    return true;
  } catch {
    return false;
  }
}

export function listComments(key) {
  return read(key).sort((a, b) => b.createdAt - a.createdAt);
}

export function addComment(key, { author, text }) {
  const items = read(key);
  const item = {
    id: makeId(),
    author: (author || '').trim() || '익명',
    text: (text || '').trim(),
    createdAt: Date.now(),
  };
  if (!item.text) return null;
  items.push(item);
  return write(key, items) ? item : null;
}

export function removeComment(key, id) {
  const items = read(key).filter((item) => item.id !== id);
  return write(key, items);
}

export function commentCount(key) {
  return read(key).length;
}
