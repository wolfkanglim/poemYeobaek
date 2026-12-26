/* 업로드 동영상 저장소 — 원본 파일은 IndexedDB에, 카탈로그에는 가벼운 메타데이터만 저장합니다. */

const DB_NAME = 'yeobaek-media';
const DB_VERSION = 3;
const STORE = 'videos';
const BACKGROUND_STORE = 'backgrounds';
const AUDIO_STORE = 'audio';
const URL_CACHE = new Map();
const BACKGROUND_URL_CACHE = new Map();
const AUDIO_URL_CACHE = new Map();
let dbPromise = null;

export const VIDEO_ACCEPT = 'video/mp4,video/webm,video/quicktime,video/x-m4v,video/ogg,video/*';
export const BACKGROUND_VALUE_PREFIX = 'bg:';
export const AUDIO_VALUE_PREFIX = 'audio:';
const AUDIO_EXTENSIONS = new Set(['mp3', 'wav', 'ogg', 'oga', 'm4a', 'aac', 'flac', 'opus', 'weba']);
const VIDEO_URL_RE = /\.(mp4|m4v|webm|mov|ogv|ogg)(?:$|[?#])/i;
const IMAGE_MIME_BY_EXTENSION = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp',
  gif: 'image/gif', avif: 'image/avif', bmp: 'image/bmp', svg: 'image/svg+xml',
};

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

function makeBackgroundId() {
  if (globalThis.crypto && typeof crypto.randomUUID === 'function') return `bg-${crypto.randomUUID()}`;
  return `bg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function makeAudioId() {
  if (globalThis.crypto && typeof crypto.randomUUID === 'function') return `a-${crypto.randomUUID()}`;
  return `a-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function openDb() {
  if (!('indexedDB' in window)) {
    return Promise.reject(new Error('이 브라우저는 로컬 파일 저장(IndexedDB)을 지원하지 않습니다.'));
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(BACKGROUND_STORE)) db.createObjectStore(BACKGROUND_STORE, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(AUDIO_STORE)) db.createObjectStore(AUDIO_STORE, { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('로컬 파일 저장소를 열 수 없습니다.'));
  });
  return dbPromise;
}

function withStore(storeName, mode, run) {
  return openDb().then((db) => new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, mode);
    const store = transaction.objectStore(storeName);
    let result;
    try {
      result = run(store);
    } catch (error) {
      reject(error);
      return;
    }
    transaction.oncomplete = () => resolve(result);
    transaction.onerror = () => reject(transaction.error || new Error('로컬 파일 저장소 작업에 실패했습니다.'));
    transaction.onabort = () => reject(transaction.error || new Error('로컬 파일 저장소 작업이 취소되었습니다.'));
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
  await withStore(STORE, 'readwrite', (store) => store.put(record));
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

/** 공유(src/url) 또는 로컬 IndexedDB(id)에서 재생 가능한 동영상 URL을 찾습니다. */
export async function resolveVideoSource(media) {
  if (!media || typeof media !== 'object') return null;
  const id = String(media.id || '').trim();
  if (id) {
    const local = await getVideoUrl(id);
    if (local) return local;
  }
  const src = String(media.src || media.url || '').trim();
  return src || null;
}

export function hasVideoSource(media) {
  if (!media || typeof media !== 'object') return false;
  return Boolean(String(media.id || '').trim() || String(media.src || media.url || '').trim());
}

export async function deleteVideoFile(id) {
  if (!id) return;
  const cached = URL_CACHE.get(id);
  if (cached) {
    URL.revokeObjectURL(cached);
    URL_CACHE.delete(id);
  }
  await withStore(STORE, 'readwrite', (store) => store.delete(id));
}

/* ---- 배경 그림(업로드 이미지 · 동영상) 저장소 ---- */

export function isCustomBackground(value) {
  return String(value || '').startsWith(BACKGROUND_VALUE_PREFIX);
}

export function makeBackgroundValue(id) {
  return `${BACKGROUND_VALUE_PREFIX}${id}`;
}

export function getBackgroundRecord(id) {
  if (!id) return Promise.resolve(null);
  return openDb().then((db) => new Promise((resolve, reject) => {
    const transaction = db.transaction(BACKGROUND_STORE, 'readonly');
    const request = transaction.objectStore(BACKGROUND_STORE).get(id);
    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => reject(request.error || new Error('배경 파일을 읽지 못했습니다.'));
  }));
}

export async function getBackgroundUrl(id) {
  if (!id) return null;
  if (BACKGROUND_URL_CACHE.has(id)) return BACKGROUND_URL_CACHE.get(id);
  const record = await getBackgroundRecord(id);
  if (!record || !record.blob) return null;
  const url = URL.createObjectURL(record.blob);
  BACKGROUND_URL_CACHE.set(id, url);
  return url;
}

export async function deleteBackgroundFile(id) {
  if (!id) return;
  const cached = BACKGROUND_URL_CACHE.get(id);
  if (cached) {
    URL.revokeObjectURL(cached);
    BACKGROUND_URL_CACHE.delete(id);
  }
  await withStore(BACKGROUND_STORE, 'readwrite', (store) => store.delete(id));
}

/** 업로드한 배경 값을 재생 가능한 URL과 종류(image/video)로 바꿉니다. */
export async function resolveBackgroundSource(value) {
  const raw = String(value || '').trim();
  if (!raw) return null;
  if (isCustomBackground(raw)) {
    const id = raw.slice(BACKGROUND_VALUE_PREFIX.length);
    const record = await getBackgroundRecord(id);
    if (!record || !record.blob) return null;
    const url = await getBackgroundUrl(id);
    if (!url) return null;
    return {
      url,
      kind: record.kind === 'video' ? 'video' : 'image',
      thumbnail: String(record.thumbnail || ''),
      name: String(record.name || ''),
    };
  }
  return { url: raw, kind: VIDEO_URL_RE.test(raw) ? 'video' : 'image', thumbnail: '', name: '' };
}

/** 카드·썸네일처럼 CSS 배경/미리보기 이미지에 쓸 수 있는 값을 돌려줍니다. */
export async function resolveBackgroundThumb(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (isCustomBackground(raw)) {
    const id = raw.slice(BACKGROUND_VALUE_PREFIX.length);
    const record = await getBackgroundRecord(id);
    if (!record) return '';
    if (record.thumbnail) return record.thumbnail;
    if (record.kind === 'image') return (await getBackgroundUrl(id)) || '';
    return '';
  }
  return VIDEO_URL_RE.test(raw) ? '' : raw;
}

/* ---- 배경 음악(업로드 오디오) 저장소 ---- */

export function isCustomAudio(value) {
  return String(value || '').startsWith(AUDIO_VALUE_PREFIX);
}

export function makeAudioValue(id) {
  return `${AUDIO_VALUE_PREFIX}${id}`;
}

export function getAudioRecord(id) {
  if (!id) return Promise.resolve(null);
  return openDb().then((db) => new Promise((resolve, reject) => {
    const transaction = db.transaction(AUDIO_STORE, 'readonly');
    const request = transaction.objectStore(AUDIO_STORE).get(id);
    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => reject(request.error || new Error('음악 파일을 읽지 못했습니다.'));
  }));
}

export async function getAudioUrl(id) {
  if (!id) return null;
  if (AUDIO_URL_CACHE.has(id)) return AUDIO_URL_CACHE.get(id);
  const record = await getAudioRecord(id);
  if (!record || !record.blob) return null;
  const url = URL.createObjectURL(record.blob);
  AUDIO_URL_CACHE.set(id, url);
  return url;
}

export async function deleteAudioFile(id) {
  if (!id) return;
  const cached = AUDIO_URL_CACHE.get(id);
  if (cached) {
    URL.revokeObjectURL(cached);
    AUDIO_URL_CACHE.delete(id);
  }
  await withStore(AUDIO_STORE, 'readwrite', (store) => store.delete(id));
}

/** 사용자가 기기에서 고른 음악 파일을 IndexedDB에 저장합니다. */
export async function saveAudioFile(file) {
  const name = String((file && file.name) || 'music');
  const extension = fileExtension(name);
  const mime = String((file && file.type) || '').toLowerCase();
  if (!mime.startsWith('audio/') && !AUDIO_EXTENSIONS.has(extension)) {
    throw new Error('음악 파일(mp3, wav, m4a 등)만 업로드할 수 있습니다.');
  }

  const id = makeAudioId();
  const record = {
    id,
    blob: file,
    name,
    mime: mime || `audio/${extension || 'mpeg'}`,
    size: Number(file.size) || 0,
    savedAt: new Date().toISOString(),
  };
  await withStore(AUDIO_STORE, 'readwrite', (store) => store.put(record));
  AUDIO_URL_CACHE.delete(id);
  return record;
}

/** `audio:` 값이면 저장된 파일의 재생 URL로, 일반 URL이면 그대로 돌려줍니다. */
export async function resolveAudioSource(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (isCustomAudio(raw)) {
    return (await getAudioUrl(raw.slice(AUDIO_VALUE_PREFIX.length))) || '';
  }
  return raw;
}

function fileExtension(name) {
  const match = /\.([a-z0-9]+)$/i.exec(String(name || ''));
  return match ? match[1].toLowerCase() : '';
}

async function captureImageThumbnail(file) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.decoding = 'async';
    image.src = url;
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(new Error('이미지 파일을 읽을 수 없습니다.'));
    });
    const sourceWidth = image.naturalWidth || image.width || 1;
    const sourceHeight = image.naturalHeight || image.height || 1;
    const targetWidth = 480;
    const targetHeight = 270;
    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const context = canvas.getContext('2d');
    if (!context) return '';
    const scale = Math.max(targetWidth / sourceWidth, targetHeight / sourceHeight);
    const drawWidth = sourceWidth * scale;
    const drawHeight = sourceHeight * scale;
    context.drawImage(image, (targetWidth - drawWidth) / 2, (targetHeight - drawHeight) / 2, drawWidth, drawHeight);
    return canvas.toDataURL('image/jpeg', 0.8);
  } catch {
    return '';
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** 배경 그림용 이미지/동영상 파일을 IndexedDB에 저장하고 썸네일을 만듭니다. */
export async function saveBackgroundFile(file) {
  const name = String((file && file.name) || 'background');
  const extension = fileExtension(name);
  let mime = String((file && file.type) || '').toLowerCase();
  let kind = '';
  if (mime.startsWith('image/')) kind = 'image';
  else if (mime.startsWith('video/')) kind = 'video';
  else if (IMAGE_MIME_BY_EXTENSION[extension]) { kind = 'image'; mime = IMAGE_MIME_BY_EXTENSION[extension]; }
  else if (inferVideoMime(name)) { kind = 'video'; mime = inferVideoMime(name); }
  if (!kind) throw new Error('이미지 또는 동영상 파일만 업로드할 수 있습니다.');

  const id = makeBackgroundId();
  let thumbnail = '';
  let width = 0;
  let height = 0;
  let duration = 0;
  if (kind === 'image') {
    thumbnail = await captureImageThumbnail(file);
  } else {
    const info = await inspectVideo(file, { detectAudio: false });
    thumbnail = info.thumbnail || '';
    width = info.width || 0;
    height = info.height || 0;
    duration = info.duration || 0;
  }

  const record = {
    id,
    blob: file,
    name,
    mime,
    kind,
    size: Number(file.size) || 0,
    width,
    height,
    duration,
    thumbnail,
    savedAt: new Date().toISOString(),
  };
  await withStore(BACKGROUND_STORE, 'readwrite', (store) => store.put(record));
  BACKGROUND_URL_CACHE.delete(id);
  return record;
}

export async function getVideoFile(item) {
  const media = item && item.media;
  if (!media) return null;
  const record = media.id ? await getVideoRecord(media.id) : null;
  if (record && record.blob) {
    const fallbackType = media.mime || record.mime || 'video/mp4';
    const fallbackName = media.name || record.name || `${safeName(item && item.title)}.mp4`;
    return new File([record.blob], fallbackName, { type: fallbackType });
  }
  const src = String(media.src || media.url || '').trim();
  if (!src) return null;
  const response = await fetch(src);
  if (!response.ok) throw new Error('공유된 동영상 파일을 불러오지 못했습니다.');
  const blob = await response.blob();
  const fallbackType = media.mime || blob.type || 'video/mp4';
  const fallbackName = media.name || `${safeName(item && item.title)}.mp4`;
  return new File([blob], fallbackName, { type: fallbackType });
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
export async function inspectVideo(file, options = {}) {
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
    if (options.detectAudio !== false) {
      try {
        result.hasAudio = await detectAudioTrack(video);
      } catch { /* 오디오 확인에 실패하면 알 수 없음으로 둡니다. */ }
    }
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
