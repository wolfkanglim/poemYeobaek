/* 업로드 동영상 저장소 — 원본 파일은 IndexedDB에, 카탈로그에는 가벼운 메타데이터만 저장합니다. */

const DB_NAME = 'yeobaek-media';
const DB_VERSION = 1;
const STORE = 'videos';
const URL_CACHE = new Map();
let dbPromise = null;

export const VIDEO_ACCEPT = 'video/mp4,video/webm,video/quicktime,video/x-m4v,video/ogg,video/*';

const YOUTUBE_TYPES = new Set([
  'video/mp4', 'video/x-m4v', 'video/webm', 'video/quicktime', 'video/ogg',
]);
const SOCIAL_TYPES = new Set([
  'video/mp4', 'video/x-m4v', 'video/quicktime',
]);

const MIME_BY_EXTENSION = {
  mp4: 'video/mp4',
  m4v: 'video/x-m4v',
  webm: 'video/webm',
  mov: 'video/quicktime',
  ogv: 'video/ogg',
  ogg: 'video/ogg',
  mkv: 'video/x-matroska',
};

export function inferVideoMime(name) {
  const match = /\.([a-z0-9]+)$/i.exec(String(name || ''));
  return match ? (MIME_BY_EXTENSION[match[1].toLowerCase()] || '') : '';
}

function makeMediaId() {
  if (globalThis.crypto && typeof crypto.randomUUID === 'function') return `m-${crypto.randomUUID()}`;
  return `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function openDb() {
  if (!('indexedDB' in window)) {
    return Promise.reject(new Error('이 브라우저는 로컬 동영상 저장(IndexedDB)을 지원하지 않습니다.'));
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('로컬 동영상 저장소를 열 수 없습니다.'));
  });
  return dbPromise;
}

function withStore(mode, run) {
  return openDb().then((db) => new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE, mode);
    const store = transaction.objectStore(STORE);
    let result;
    try {
      result = run(store);
    } catch (error) {
      reject(error);
      return;
    }
    transaction.oncomplete = () => resolve(result);
    transaction.onerror = () => reject(transaction.error || new Error('동영상 저장소 작업에 실패했습니다.'));
    transaction.onabort = () => reject(transaction.error || new Error('동영상 저장소 작업이 취소되었습니다.'));
  }));
}

export async function saveVideoFile(file, options = {}) {
  const id = options.id || makeMediaId();
  const record = {
    id,
    blob: file,
    name: String(options.name || file.name || 'video'),
    mime: String(file.type || options.mime || ''),
    size: Number(file.size) || 0,
    savedAt: new Date().toISOString(),
  };
  await withStore('readwrite', (store) => store.put(record));
  URL_CACHE.delete(id);
  return record;
}

export function getVideoRecord(id) {
  if (!id) return Promise.resolve(null);
  return openDb().then((db) => new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE, 'readonly');
    const request = transaction.objectStore(STORE).get(id);
    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => reject(request.error || new Error('동영상을 읽지 못했습니다.'));
  }));
}

export async function getVideoUrl(id) {
  if (!id) return null;
  if (URL_CACHE.has(id)) return URL_CACHE.get(id);
  const record = await getVideoRecord(id);
  if (!record || !record.blob) return null;
  const url = URL.createObjectURL(record.blob);
  URL_CACHE.set(id, url);
  return url;
}

export async function deleteVideoFile(id) {
  if (!id) return;
  const cached = URL_CACHE.get(id);
  if (cached) {
    URL.revokeObjectURL(cached);
    URL_CACHE.delete(id);
  }
  await withStore('readwrite', (store) => store.delete(id));
}

export async function getVideoFile(item) {
  const media = item && item.media;
  const record = await getVideoRecord(media && media.id);
  if (!record || !record.blob) return null;

  const fallbackType = (media && media.mime) || record.mime || 'video/mp4';
  const fallbackName = (media && media.name) || record.name || `${safeName(item.title)}.mp4`;
  return new File([record.blob], fallbackName, { type: fallbackType });
}

export function safeName(value) {
  return String(value || '여백-동영상')
    .replace(/\.[a-z0-9]{1,5}$/i, '')
    .replace(/[\\/:*?"<>|]/g, '')
    .trim()
    .slice(0, 60) || '여백-동영상';
}

export function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function downloadVideo(item) {
  const file = await getVideoFile(item);
  if (!file) throw new Error('저장된 동영상을 찾을 수 없습니다.');
  downloadBlob(file, file.name);
  return file;
}

/**
 * 파일 공유를 지원하는 브라우저에서는 원본 파일을 SNS/메신저로 바로 공유하고,
 * 지원하지 않으면 다운로드로 대체합니다.
 * @returns {Promise<'shared'|'downloaded'>}
 */
export async function shareVideo(item) {
  const file = await getVideoFile(item);
  if (!file) throw new Error('저장된 동영상을 찾을 수 없습니다.');

  const data = {
    files: [file],
    title: String(item.title || '여백 시 영상'),
    text: `${item.title || '여백 시 영상'} — 여백`,
  };

  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    await navigator.share(data);
    return 'shared';
  }

  downloadBlob(file, file.name);
  return 'downloaded';
}

export function formatBytes(bytes) {
  const size = Number(bytes) || 0;
  if (size <= 0) return '';
  if (size < 1024 * 1024) return `${Math.max(1, Math.round(size / 1024))} KB`;
  return `${(size / (1024 * 1024)).toFixed(size < 10 * 1024 * 1024 ? 1 : 0)} MB`;
}

export function formatLabel(mime) {
  const type = String(mime || '').toLowerCase();
  if (type.includes('mp4') || type.includes('m4v')) return 'MP4';
  if (type.includes('webm')) return 'WebM';
  if (type.includes('quicktime')) return 'MOV';
  if (type.includes('ogg')) return 'OGG';
  if (type.includes('matroska')) return 'MKV';
  return '동영상';
}

export function canUseOn(list, mime) {
  return list.has(String(mime || '').toLowerCase());
}

export function videoSummary(media) {
  if (!media) return '';
  const parts = [formatLabel(media.mime)];
  const size = formatBytes(media.size);
  if (size) parts.push(size);
  if (media.width && media.height) parts.push(`${media.width}×${media.height}`);
  if (media.hasAudio === false) parts.push('소리 없음');
  else if (media.hasAudio === true) parts.push('소리 있음');
  return parts.join(' · ');
}

export function shareHint(media) {
  const mime = String((media && media.mime) || '').toLowerCase();
  const youtube = canUseOn(YOUTUBE_TYPES, mime);
  const social = canUseOn(SOCIAL_TYPES, mime);
  if (youtube && social) return 'YouTube · SNS 공유에 적합한 형식입니다.';
  if (youtube) return 'YouTube 업로드에 적합합니다. 일부 SNS는 MP4 변환이 필요할 수 있습니다.';
  if (social) return 'SNS 공유에 적합합니다.';
  return 'YouTube에는 올릴 수 있지만, 일부 SNS에서는 재생되지 않을 수 있습니다.';
}

function waitForEvent(target, name, timeout = 6000) {
  return new Promise((resolve, reject) => {
    let timer = 0;
    const cleanup = () => {
      clearTimeout(timer);
      target.removeEventListener(name, onEvent);
      target.removeEventListener('error', onError);
    };
    const onEvent = () => { cleanup(); resolve(); };
    const onError = () => {
      cleanup();
      const detail = target && target.error ? (target.error.message || `code ${target.error.code}`) : '';
      reject(new Error(detail ? `동영상을 읽을 수 없습니다. (${detail})` : '동영상을 읽을 수 없습니다.'));
    };
    timer = setTimeout(() => { cleanup(); reject(new Error('동영상 정보를 읽는 시간이 초과되었습니다.')); }, timeout);
    target.addEventListener(name, onEvent, { once: true });
    target.addEventListener('error', onError, { once: true });
  });
}

function delay(ms) {
  return new Promise((resolve) => { setTimeout(resolve, ms); });
}

/**
 * 업로드한 파일에 실제 오디오 트랙이 있는지 확인합니다.
 * Firefox/Safari는 메타데이터만으로 알 수 있고, Chrome은 잠깐 재생해 디코딩된 바이트를 확인합니다.
 * @returns {Promise<boolean|null>} 확인할 수 없으면 null
 */
async function detectAudioTrack(video) {
  if (typeof video.mozHasAudio === 'boolean') return video.mozHasAudio;
  if (video.audioTracks && typeof video.audioTracks.length === 'number') return video.audioTracks.length > 0;
  if (typeof video.webkitAudioDecodedByteCount !== 'number') return null;

  let playable = false;
  try {
    video.muted = true;
    const result = video.play();
    playable = true;
    if (result && typeof result.catch === 'function') result.catch(() => { playable = false; });
  } catch {
    playable = false;
  }

  // 오디오가 있으면 곧 디코딩 바이트가 늘어납니다. 없으면 900ms까지 확인합니다.
  for (let waited = 0; waited < 900 && video.webkitAudioDecodedByteCount === 0; waited += 100) {
    await delay(100);
  }
  const hasAudio = video.webkitAudioDecodedByteCount > 0;
  try { video.pause(); } catch { /* noop */ }
  return playable || hasAudio ? hasAudio : null;
}

async function captureThumbnail(video) {
  if (video.readyState < 2) await waitForEvent(video, 'loadeddata', 6000);

  const duration = Number.isFinite(video.duration) ? video.duration : 0;
  const target = duration > 0.4 ? Math.min(duration * 0.12, 2) : 0;
  if (target > 0.05) {
    try {
      video.currentTime = target;
      await waitForEvent(video, 'seeked', 6000);
    } catch { /* 첫 프레임으로 대체 */ }
  }

  const sourceWidth = video.videoWidth || 640;
  const sourceHeight = video.videoHeight || 360;
  const scale = Math.min(1, 720 / sourceWidth);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(sourceWidth * scale));
  canvas.height = Math.max(1, Math.round(sourceHeight * scale));
  const context = canvas.getContext('2d');
  if (!context) return '';
  context.drawImage(video, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.74);
}

/** 브라우저에서 실제로 읽을 수 있는지 확인하고, 길이·해상도·오디오 유무·썸네일을 뽑습니다. */
export async function inspectVideo(file) {
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.preload = 'auto';
  video.muted = true;
  video.playsInline = true;
  video.setAttribute('playsinline', '');
  video.setAttribute('aria-hidden', 'true');
  // Chrome은 화면에 붙은 영상만 오디오 디코딩 바이트를 세는 경우가 있어 보이지 않게 붙여 둡니다.
  video.style.cssText = 'position:fixed;left:-9999px;top:0;width:2px;height:2px;opacity:0;pointer-events:none;';
  document.body.appendChild(video);
  video.src = url;

  try {
    await waitForEvent(video, 'loadedmetadata', 10000);
    const result = {
      duration: Number.isFinite(video.duration) ? video.duration : 0,
      width: video.videoWidth || 0,
      height: video.videoHeight || 0,
      hasAudio: null,
      thumbnail: '',
    };
    try {
      result.hasAudio = await detectAudioTrack(video);
    } catch { /* 오디오 확인에 실패하면 알 수 없음으로 둡니다. */ }
    try {
      result.thumbnail = await captureThumbnail(video);
    } catch { /* 썸네일이 없어도 업로드는 계속합니다. */ }
    return result;
  } finally {
    video.removeAttribute('src');
    try { video.load(); } catch { /* noop */ }
    video.remove();
    URL.revokeObjectURL(url);
  }
}
