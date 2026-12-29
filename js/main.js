/* 여백 — 앱 초기화 및 이벤트 배선 */

import { formatPoem, readPoemFile, downloadText, SAMPLE_POEM } from './poem.js';
import { getSettings, saveSettings, clearKey, hasKey, requestAi } from './ai.js';
import { listPoems, getPoem, savePoem, removePoem, exportPoems } from './library.js';
import {
  loadPublished, listItemComments, addItemComment, removeItemComment,
  loadUploads, saveUploads, makeItemId, DEFAULT_STYLE, DEFAULT_UPLOAD_MUSIC, publishCatalog,
  deleteCatalogItem,
} from './data.js';
import {
  inspectVideo, saveVideoFile, deleteVideoFile, formatLabel, safeName, inferVideoMime, downloadBlob,
} from './media.js';
import { createCarousel } from './carousel.js';
import { createGallery, createViewer } from './gallery.js';
import { createLandscapeGrid, isLandscape } from './landscape.js';
import { createConfirm } from './confirm.js';
import { initStudio } from './studio.js';
import { isUnlocked } from './auth.js';

const $ = (id) => document.getElementById(id);
const dom = {
  header: document.querySelector('.site-header'),
  input: $('poem-input'),
  file: $('file-input'),
  stats: $('stats'),
  previewMeta: $('preview-meta'),
  previewTitle: $('preview-title'),
  previewFormatted: $('preview-formatted'),
  previewOriginal: $('preview-original'),
  previewAi: $('preview-ai'),
  aiSettings: $('ai-settings'),
  apiKey: $('api-key'),
  modelSelect: $('model-select'),
  commentPoemTitle: $('comment-poem-title'),
  commentCount: $('comment-count'),
  commentForm: $('comment-form'),
  commentAuthor: $('comment-author'),
  commentText: $('comment-text'),
  commentLimit: $('comment-limit'),
  commentList: $('comment-list'),
  libraryGrid: $('library-grid'),
  showcaseCount: $('showcase-count'),
  galleryCount: $('gallery-count'),
  toast: $('toast'),
};

/** 업로드 영상의 배경 음악 선택지 — 기본값은 잔잔한 합성 음악입니다. */
const UPLOAD_MUSIC_PRESETS = [
  { value: DEFAULT_UPLOAD_MUSIC, label: '별빛 (브라우저 합성)' },
  { value: 'ambient:wave', label: '물결 (브라우저 합성)' },
  { value: 'none', label: '음악 없음' },
];

const state = {
  raw: '',
  original: '',
  formatted: null,
  aiText: '',
  mode: 'local',
  fx: null,
  catalog: [],
  selected: null,
};

let toastTimer = null;
let visualizeTimer = null;
let carousel = null;
let gallery = null;
let landscape = null;
let viewer = null;
let studio = null;
let confirmDialog = null;

function toast(message, isError = false) {
  dom.toast.textContent = message;
  dom.toast.classList.toggle('is-error', isError);
  dom.toast.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => dom.toast.classList.remove('is-visible'), 3600);
}

function updateStats() {
  const text = state.raw;
  const lines = text.split('\n').filter((line) => line.trim()).length;
  const chars = text.replace(/\s/g, '').length;
  dom.stats.textContent = `${lines}줄 · ${chars}자`;
}

function renderLines(container, lines, changed) {
  container.replaceChildren();
  if (!lines || !lines.length) {
    const empty = document.createElement('p');
    empty.className = 'muted small';
    empty.textContent = '아직 내용이 없습니다.';
    container.appendChild(empty);
    return;
  }
  lines.forEach((line, index) => {
    const span = document.createElement('span');
    span.className = 'poem-line';
    if (changed && changed[index]) span.classList.add('poem-line--changed');
    span.textContent = line;
    container.appendChild(span);
  });
}

function renderPreview() {
  const formatted = state.formatted;
  if (!formatted) return;

  dom.previewTitle.textContent = formatted.title;
  renderLines(dom.previewFormatted, formatted.body, formatted.changed);
  renderLines(dom.previewOriginal, (state.original || '').split('\n'));
  dom.previewMeta.textContent = `${formatted.stanzas}연 · ${formatted.lines}줄 · ${formatted.chars}자`;
}

function currentPoemBody() {
  return state.formatted?.body.length ? state.formatted.body.join('\n') : state.raw.trim();
}

function refresh() {
  state.formatted = formatPoem(state.raw);
  renderPreview();
  updateStats();
  studio?.suggestTitle(state.formatted?.title);
  studio?.syncBody(currentPoemBody());
  clearTimeout(visualizeTimer);
  visualizeTimer = setTimeout(visualize, 350);
}

function visualize() {
  if (!state.fx) return;
  state.fx.setText(state.formatted?.text || state.raw || '시를 적어 주세요');
}

function selectTab(name) {
  document.querySelectorAll('[data-tab]').forEach((button) => {
    const active = button.dataset.tab === name;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-selected', String(active));
  });
  document.querySelectorAll('.tab-panel').forEach((panel) => {
    const active = panel.id === `tab-${name}`;
    panel.hidden = !active;
    panel.classList.toggle('is-active', active);
  });
}

function selectMode(mode) {
  state.mode = mode;
  document.querySelectorAll('[data-mode]').forEach((button) => {
    button.classList.toggle('is-active', button.dataset.mode === mode);
  });
}

async function runAi() {
  if (!hasKey()) {
    dom.previewAi.textContent = 'API 키가 없습니다. 아래 AI 설정에서 무료 키를 입력해 주세요.';
    dom.aiSettings.open = true;
    toast('AI 키가 없습니다. AI 설정에서 무료 키를 입력해 주세요.', true);
    return;
  }

  const mode = state.mode === 'ai' ? 'critique' : 'polish';
  dom.previewAi.textContent = 'AI가 시를 읽고 있습니다…';
  selectTab('ai');

  try {
    const text = await requestAi({ poem: state.formatted?.text || state.raw, mode });
    state.aiText = text;
    dom.previewAi.textContent = text;
    toast(mode === 'polish' ? '다듬기 제안을 받았습니다.' : '시평을 받았습니다.');
  } catch (error) {
    dom.previewAi.textContent = `제안을 가져오지 못했습니다.\n${error.message}`;
    toast(error.message, true);
  }
}

function formatCurrent() {
  if (!state.raw.trim()) {
    toast('시를 먼저 적어 주세요.', true);
    return;
  }
  state.original = state.raw;
  $('restore-btn').hidden = true;
  state.formatted = formatPoem(state.raw);
  renderPreview();
  updateStats();
  studio?.suggestTitle(state.formatted?.title);
  studio?.syncBody(currentPoemBody());
  studio?.renderPreview();
  clearTimeout(visualizeTimer);
  visualize();

  if (state.mode === 'local') {
    state.aiText = '';
    dom.previewAi.textContent = '아직 AI 제안이 없습니다. ‘AI’ 또는 ‘함께’ 모드에서 시를 정리해 보세요.';
    toast('시를 정리했습니다.');
  } else {
    runAi();
  }
}

function setPoemText(text, message) {
  dom.input.value = text;
  state.raw = text;
  state.original = text;
  $('restore-btn').hidden = true;
  refresh();
  visualize();
  if (message) toast(message);
}

/* ---------------- 시평 (작품 ID 기반) ---------------- */
function renderThread(listEl, poemId, options = {}) {
  const { countElement, onCount } = options;
  const items = listItemComments(poemId);

  if (countElement) countElement.textContent = `시평 ${items.length}개`;
  if (onCount) onCount(items.length);
  listEl.replaceChildren();

  if (!items.length) {
    const li = document.createElement('li');
    li.className = 'empty-state';
    li.textContent = '아직 시평이 없습니다. 첫 번째 감상을 남겨 보세요.';
    listEl.appendChild(li);
    return;
  }

  items.forEach((item) => {
    const li = document.createElement('li');
    li.className = 'comment-item';

    const avatar = document.createElement('div');
    avatar.className = 'comment-avatar';
    avatar.textContent = item.author.slice(0, 1);

    const body = document.createElement('div');
    body.className = 'comment-body';
    const meta = document.createElement('div');
    meta.className = 'comment-body__meta';
    const author = document.createElement('strong');
    author.textContent = item.author;
    const time = document.createElement('time');
    time.dateTime = new Date(item.createdAt).toISOString();
    time.textContent = new Date(item.createdAt).toLocaleString('ko-KR', {
      month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
    });
    meta.append(author, time);
    const text = document.createElement('p');
    text.className = 'comment-body__text';
    text.textContent = item.text;
    body.append(meta, text);

    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'comment-delete';
    del.textContent = '삭제';
    del.setAttribute('aria-label', `${item.author}의 시평 삭제`);
    del.addEventListener('click', () => {
      removeItemComment(poemId, item.id);
      renderThread(listEl, poemId, options);
      toast('시평을 삭제했습니다.');
    });

    li.append(avatar, body, del);
    listEl.appendChild(li);
  });
}

function selectPoem(item) {
  state.selected = item;
  dom.commentPoemTitle.textContent = item.title;
  renderThread(dom.commentList, item.id, { countElement: dom.commentCount });
}

function openPoem(item) {
  selectPoem(item);
  landscape?.pauseAll();
  viewer?.open(item);
}

/* ---------------- 목록에서 삭제 (확인 팝업 포함) ---------------- */
async function requestDelete(item) {
  if (!item || !confirmDialog) return;
  const uploaded = Boolean(item.media && (item.media.id || item.media.src || item.media.url));
  const isVideo = uploaded || item.type === 'video';
  const noun = uploaded ? '동영상' : (isVideo ? '영상' : '카드');

  const confirmed = await confirmDialog.ask({
    titleText: isVideo ? '영상을 삭제할까요?' : '시 카드를 삭제할까요?',
    messageText: `“${item.title}” ${noun}을(를) 목록에서 삭제합니다.`,
    noteText: uploaded
      ? '이 브라우저에 저장된 원본 동영상 파일도 함께 삭제됩니다. 되돌릴 수 없습니다.'
      : '이 브라우저의 홈페이지 목록에서 삭제되며, 새로고침해도 표시되지 않습니다.',
  });
  if (!confirmed) return false;

  if (!deleteCatalogItem(item.id)) {
    toast('삭제 정보를 저장하지 못했습니다. 브라우저 저장 공간을 확인해 주세요.', true);
    return false;
  }

  if (item.media && item.media.id) {
    try {
      await deleteVideoFile(item.media.id);
    } catch {
      toast('목록에서는 삭제했지만 저장된 동영상 파일을 지우지 못했습니다.', true);
    }
  }

  applyCatalog(state.catalog.filter((entry) => entry.id !== item.id));
  toast(uploaded ? '동영상과 저장된 파일을 삭제했습니다.' : '목록에서 삭제했습니다.');
  return true;
}

/* ---------------- 로컬 동영상 업로드 ---------------- */
function initUploadMusic() {
  const select = $('video-upload-music');
  if (!select) return;
  select.replaceChildren();
  UPLOAD_MUSIC_PRESETS.forEach(({ value, label }) => {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = label;
    select.appendChild(option);
  });
  select.value = DEFAULT_UPLOAD_MUSIC;
}

function isVideoFile(file) {
  if (!file) return false;
  return String(file.type || '').startsWith('video/')
    || /\.(mp4|m4v|webm|mov|ogv)$/i.test(String(file.name || ''));
}

async function handleVideoUpload(file) {
  const button = $('video-upload-btn');
  const input = $('video-upload-input');
  if (!file) return;
  if (!isUnlocked()) {
    toast('스튜디오 비밀번호로 로그인한 후에만 영상을 공유할 수 있습니다.', true);
    openStudio();
    return;
  }
  if (!isVideoFile(file)) {
    toast('동영상 파일만 업로드할 수 있습니다.', true);
    return;
  }
  if (button.disabled) return;

  button.disabled = true;
  button.textContent = '업로드 준비 중...';
  let savedMediaId = null;

  try {
    toast('동영상 정보를 확인하는 중입니다.');
    const info = await inspectVideo(file);
    if (!info.width || !info.height) throw new Error('동영상 크기를 읽을 수 없습니다.');

    const mediaId = makeItemId();
    const mime = file.type || inferVideoMime(file.name) || 'video/mp4';
    const ext = (String(file.name || '').match(/\.([a-z0-9]+)$/i)?.[1] || (mime.includes('webm') ? 'webm' : mime.includes('quicktime') ? 'mov' : 'mp4')).toLowerCase();
    const shareName = `${safeName(file.name) || 'video'}-${mediaId.slice(-6)}.${ext}`;
    const shareSrc = `./media/videos/${shareName}`;

    await saveVideoFile(file, { id: mediaId, name: file.name, mime });
    savedMediaId = mediaId;

    const musicSelect = $('video-upload-music');
    const selectedMusic = musicSelect ? (musicSelect.value || DEFAULT_UPLOAD_MUSIC) : DEFAULT_UPLOAD_MUSIC;
    const hasMusic = Boolean(selectedMusic) && selectedMusic !== 'none';

    const item = {
      id: `u-${mediaId}`,
      type: 'video',
      title: safeName(file.name),
      body: '',
      createdAt: new Date().toISOString(),
      style: { ...DEFAULT_STYLE, music: selectedMusic },
      media: {
        id: mediaId,
        src: shareSrc,
        name: shareName,
        mime,
        size: file.size || 0,
        duration: info.duration,
        width: info.width,
        height: info.height,
        hasAudio: typeof info.hasAudio === 'boolean' ? info.hasAudio : null,
        thumbnail: info.thumbnail,
        savedAt: new Date().toISOString(),
      },
    };

    // 공유(A): 로컬 미리보기용 업로드 목록 + 배포용 카탈로그(local catalog)에 함께 저장합니다.
    const uploads = [item, ...loadUploads()];
    if (!saveUploads(uploads)) throw new Error('동영상 정보를 저장하지 못했습니다. 브라우저 저장 공간을 확인해 주세요.');

    const nextCatalog = [item, ...state.catalog.filter((entry) => entry.id !== item.id)];
    publishCatalog(nextCatalog);
    applyCatalog(nextCatalog);
    downloadBlob(new File([file], shareName, { type: mime }), shareName);
    document.getElementById('showcase').scrollIntoView({ behavior: 'smooth' });

    const audioNote = info.hasAudio === false
      ? (hasMusic ? '영상 소리는 없고 배경 음악이 재생됩니다.' : '영상에 소리가 없습니다.')
      : (hasMusic ? '영상 소리와 배경 음악이 함께 재생됩니다.' : '영상 소리가 재생됩니다.');
    toast(`${formatLabel(item.media.mime)} 영상 추가 완료. ${audioNote} ${shareName} 파일을 media/videos/ 폴더에 넣고 poems.json을 함께 배포하면 다른 사용자도 볼 수 있습니다.`);
  } catch (error) {
    if (savedMediaId) deleteVideoFile(savedMediaId).catch(() => { /* noop */ });
    toast(error.message || '동영상을 불러오지 못했습니다. MP4(H.264) 또는 WebM으로 다시 시도해 주세요.', true);
  } finally {
    button.disabled = false;
    button.textContent = '동영상 업로드';
    input.value = '';
  }
}

/* ---------------- 보관함 ---------------- */
function renderLibrary() {
  const items = listPoems();
  dom.libraryGrid.replaceChildren();

  if (!items.length) {
    const empty = document.createElement('div');
    empty.className = 'panel empty-state';
    empty.style.gridColumn = '1 / -1';
    empty.textContent = '보관된 시가 없습니다. 시를 정리한 뒤 “보관함에 저장”을 눌러 보세요.';
    dom.libraryGrid.appendChild(empty);
    return;
  }

  items.forEach((item) => {
    const card = document.createElement('article');
    card.className = 'lib-card';

    const title = document.createElement('h3');
    title.className = 'lib-card__title';
    title.textContent = item.title;
    const meta = document.createElement('p');
    meta.className = 'lib-card__meta';
    meta.textContent = new Date(item.createdAt).toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' });
    const excerpt = document.createElement('p');
    excerpt.className = 'lib-card__excerpt';
    excerpt.textContent = item.formatted || item.text || '';
    const actions = document.createElement('div');
    actions.className = 'lib-card__actions';

    const load = document.createElement('button');
    load.type = 'button';
    load.className = 'btn btn--ghost btn--sm';
    load.textContent = '불러오기';
    load.addEventListener('click', () => {
      const poem = getPoem(item.id);
      if (!poem) return;
      setPoemText(poem.original || poem.formatted || poem.text, '보관함에서 시를 불러왔습니다.');
      document.getElementById('write').scrollIntoView({ behavior: 'smooth' });
    });

    const download = document.createElement('button');
    download.type = 'button';
    download.className = 'btn btn--ghost btn--sm';
    download.textContent = '다운로드';
    download.addEventListener('click', () => {
      const name = (item.title || '제목 없는 시').replace(/[\\/:*?"<>|]/g, '').slice(0, 40);
      downloadText(`${name}.txt`, item.formatted || item.text || '');
      toast('텍스트 파일로 저장했습니다.');
    });

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'btn btn--ghost btn--sm';
    remove.textContent = '삭제';
    remove.addEventListener('click', () => {
      if (!window.confirm(`“${item.title}”을(를) 보관함에서 삭제할까요?`)) return;
      removePoem(item.id);
      renderLibrary();
      toast('보관함에서 삭제했습니다.');
    });

    actions.append(load, download, remove);
    card.append(title, meta, excerpt, actions);
    dom.libraryGrid.appendChild(card);
  });
}

/* ---------------- 공개 카탈로그 ---------------- */
function applyCatalog(items) {
  state.catalog = Array.isArray(items) ? items : [];
  const videos = state.catalog.filter((item) => item.type === 'video');
  // 포트레이트(card)는 시 카드 섹션, 가로 영상(landscape)은 가로로 흐르는 시 섹션에 배치합니다.
  const cards = state.catalog.filter((item) => !(item.type === 'video' && isLandscape(item)));
  dom.showcaseCount.textContent = `영상 ${videos.length}편`;
  carousel?.setItems(videos);
  gallery?.setItems(cards);
  landscape?.setItems(videos);

  if (!state.selected || !state.catalog.some((item) => item.id === state.selected.id)) {
    state.selected = null;
    dom.commentPoemTitle.textContent = '작품을 선택해 주세요';
    dom.commentCount.textContent = '시평 0개';
    dom.commentList.replaceChildren();
    const empty = document.createElement('li');
    empty.className = 'empty-state';
    empty.textContent = '영상이나 카드를 선택하면 여기에 시평이 표시됩니다.';
    dom.commentList.appendChild(empty);
  }
}

async function initCatalog() {
  const { items, source } = await loadPublished();
  applyCatalog(items);
  if (source === 'local') toast('로컬에서 발행한 작품을 표시하고 있습니다.');
  if (source === 'mixed' && items.some((item) => item.media)) {
    toast('업로드한 동영상을 포함해 표시하고 있습니다.');
  }
}

/* ---------------- 3D 초기화 ---------------- */
async function initFx() {
  const container = $('hero-canvas');
  try {
    const module = await import('./particles.js');
    state.fx = module.createParticles(container);
  } catch (error) {
    console.warn('WebGL 파티클을 사용할 수 없어 2D 연출로 대체합니다.', error);
    try {
      const fallback = await import('./fallback.js');
      state.fx = fallback.createFallback(container);
    } catch (inner) {
      console.warn('2D 연출도 사용할 수 없습니다.', inner);
    }
  }
  visualize();
}

/* ---------------- 이벤트 ---------------- */
function wireEvents() {
  window.addEventListener('scroll', () => {
    dom.header.classList.toggle('is-scrolled', window.scrollY > 24);
  }, { passive: true });

  dom.input.addEventListener('input', () => {
    state.raw = dom.input.value;
    state.original = state.raw;
    $('restore-btn').hidden = true;
    refresh();
  });

  $('format-btn').addEventListener('click', formatCurrent);
  $('visualize-btn').addEventListener('click', () => {
    clearTimeout(visualizeTimer);
    visualize();
    document.getElementById('home').scrollIntoView({ behavior: 'smooth' });
    toast('시를 3D 공간에 띄웠습니다.');
  });

  $('sample-btn').addEventListener('click', () => setPoemText(SAMPLE_POEM, '예시 시를 불러왔습니다.'));
  $('clear-btn').addEventListener('click', () => {
    setPoemText('', '입력란을 비웠습니다.');
    dom.input.focus();
  });

  dom.file.addEventListener('change', async () => {
    try {
      const text = await readPoemFile(dom.file.files[0]);
      setPoemText(text, '파일에서 시를 불러왔습니다.');
    } catch (error) {
      toast(error.message, true);
    } finally {
      dom.file.value = '';
    }
  });

  $('video-upload-btn').addEventListener('click', () => $('video-upload-input').click());
  $('video-upload-input').addEventListener('change', () => {
    handleVideoUpload($('video-upload-input').files[0]);
  });

  $('restore-btn').addEventListener('click', () => {
    setPoemText(state.original, '원문으로 돌아왔습니다.');
  });

  $('save-poem-btn').addEventListener('click', () => {
    if (!state.formatted || !state.formatted.body.length) {
      toast('저장할 시가 없습니다.', true);
      return;
    }
    const saved = savePoem({
      title: state.formatted.title,
      original: state.original,
      formatted: state.formatted.body.join('\n'),
      text: state.formatted.text,
      stats: { lines: state.formatted.lines, chars: state.formatted.chars, stanzas: state.formatted.stanzas },
    });
    if (!saved) { toast('브라우저 저장 공간이 부족합니다.', true); return; }
    renderLibrary();
    toast('보관함에 저장했습니다.');
  });

  $('download-all-btn').addEventListener('click', () => {
    const content = exportPoems();
    if (!content) { toast('내보낼 시가 없습니다.', true); return; }
    downloadText('여백-보관함.txt', content);
    toast('보관함을 내보냈습니다.');
  });

  document.querySelectorAll('[data-tab]').forEach((button) => {
    button.addEventListener('click', () => selectTab(button.dataset.tab));
  });
  document.querySelectorAll('[data-mode]').forEach((button) => {
    button.addEventListener('click', () => selectMode(button.dataset.mode));
  });

  dom.commentText.addEventListener('input', () => {
    dom.commentLimit.textContent = `${dom.commentText.value.length} / 500`;
  });
  dom.commentForm.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!state.selected) { toast('먼저 영상이나 카드를 선택해 주세요.', true); return; }
    const text = dom.commentText.value.trim();
    if (!text) { toast('시평을 적어 주세요.', true); return; }
    const added = addItemComment(state.selected.id, { author: dom.commentAuthor.value, text });
    if (!added) { toast('시평을 저장할 수 없습니다.', true); return; }
    dom.commentText.value = '';
    dom.commentLimit.textContent = '0 / 500';
    renderThread(dom.commentList, state.selected.id, { countElement: dom.commentCount });
    toast('시평을 남겼습니다.');
  });

  $('save-key-btn').addEventListener('click', () => {
    saveSettings(dom.apiKey.value, dom.modelSelect.value);
    toast(hasKey() ? 'API 키를 이 브라우저에 저장했습니다.' : '키를 입력해 주세요.', !hasKey());
  });
  $('clear-key-btn').addEventListener('click', () => {
    clearKey();
    dom.apiKey.value = '';
    toast('저장된 API 키를 삭제했습니다.');
  });

  window.addEventListener('keydown', (event) => {
    if (event.ctrlKey && event.shiftKey && (event.key === 'Y' || event.key === 'y')) {
      event.preventDefault();
      studio?.syncLock();
      if (!isUnlocked()) $('studio-passcode').focus();
      document.getElementById('write').scrollIntoView({ behavior: 'smooth' });
    }
  });

  document.querySelector('.site-nav a[href="#write"]').addEventListener('click', () => {
    if (!isUnlocked()) setTimeout(() => $('studio-passcode').focus(), 420);
  });

  // 전체 영상 뷰어가 닫히면 보이던 썸네일 루프를 다시 시작합니다.
  $('poem-modal').addEventListener('close', () => landscape?.resume());
}

function initSettings() {
  const settings = getSettings();
  dom.apiKey.value = settings.key;
  dom.modelSelect.value = settings.model;
}

/** hero 소개 문단을 글자 단위로 나누어 타이핑처럼 순서대로 나타나게 합니다. */
function initHeroTyping() {
  const lead = document.querySelector('.hero__lead');
  if (!lead) return;

  const walker = document.createTreeWalker(lead, NodeFilter.SHOW_TEXT);
  const textNodes = [];
  while (walker.nextNode()) textNodes.push(walker.currentNode);

  let charIndex = 0;
  textNodes.forEach((node) => {
    // HTML 들여쓰기로 생긴 앞뒤 공백은 타이핑 순서에서 제외합니다.
    const text = (node.nodeValue || '').replace(/^\s+|\s+$/g, '');
    if (!text) {
      node.nodeValue = '';
      return;
    }
    const fragment = document.createDocumentFragment();
    for (const ch of text) {
      const span = document.createElement('span');
      span.className = 'hero-char';
      span.style.setProperty('--char-index', String(charIndex));
      span.textContent = ch;
      fragment.appendChild(span);
      charIndex += 1;
    }
    node.parentNode.replaceChild(fragment, node);
  });

  if (!charIndex) return;

  const cursor = document.createElement('span');
  cursor.className = 'hero-typing-cursor';
  cursor.setAttribute('aria-hidden', 'true');
  cursor.style.animationDelay = `calc(0.75s + ${charIndex} * 14ms)`;
  lead.appendChild(cursor);

  const hero = lead.closest('.hero');
  if (!hero) return;

  const reduceMotion = window.matchMedia
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function playHeroAnimation() {
    if (reduceMotion) {
      hero.classList.remove('is-animating');
      return;
    }
    // 클래스를 지웠다가 강제로 레이아웃을 다시 계산해 CSS 애니메이션을 처음부터 재생합니다.
    hero.classList.remove('is-animating');
    void hero.offsetWidth;
    hero.classList.add('is-animating');
  }

  playHeroAnimation();
  hero.addEventListener('mouseenter', playHeroAnimation);
}

function init() {
  // TextEffectAnimation 장면을 홈페이지 전체의 고정 배경으로 불러옵니다.
  import('./background.js').catch((error) => {
    console.warn('홈페이지 배경 효과를 불러오지 못했습니다.', error);
  });

  initHeroTyping();
  initSettings();
  initUploadMusic();

  confirmDialog = createConfirm({
    dialog: $('confirm-dialog'),
    title: $('confirm-title'),
    message: $('confirm-message'),
    note: $('confirm-note'),
    accept: $('confirm-accept'),
  });

  wireEvents();
  renderLibrary();
  setPoemText(SAMPLE_POEM);

  viewer = createViewer({
    elements: {
      dialog: $('poem-modal'),
      close: $('poem-modal-close'),
      visual: $('poem-modal-visual'),
      kicker: $('poem-modal-kicker'),
      title: $('poem-modal-title'),
      meta: $('poem-modal-meta'),
      info: $('poem-modal-info'),
      date: $('poem-modal-date'),
      place: $('poem-modal-place'),
      genres: $('poem-modal-genres'),
      quote: $('poem-modal-quote'),
      keywords: $('poem-modal-keywords'),
      sound: $('poem-modal-sound'),
      fullViewBtn: $('poem-modal-fullview'),
      share: $('poem-modal-share'),
      download: $('poem-modal-download'),
      youtube: $('poem-modal-youtube'),
      deleteBtn: $('poem-modal-delete'),
      mediaNote: $('poem-modal-media-note'),
      commentForm: $('poem-modal-comment-form'),
      commentAuthor: $('poem-modal-comment-author'),
      commentInput: $('poem-modal-comment-input'),
      commentList: $('poem-modal-comment-list'),
      commentCount: $('poem-modal-comment-count'),
    },
    renderComments: renderThread,
    onCommentAdded: (poemId, data) => addItemComment(poemId, data),
    onDelete: requestDelete,
    toast,
    getItems: () => state.catalog,
  });

  carousel = createCarousel({
    root: $('carousel'),
    dots: $('carousel-dots'),
    prevBtn: $('carousel-prev'),
    nextBtn: $('carousel-next'),
    toggleBtn: $('carousel-toggle'),
    soundBtn: $('carousel-sound'),
    items: [],
    onSelect: openPoem,
  });

  gallery = createGallery({
    rail: $('gallery-rail'),
    countElement: dom.galleryCount,
    items: [],
    onSelect: openPoem,
  });

  landscape = createLandscapeGrid({
    root: $('landscape-grid'),
    countElement: $('landscape-count'),
    items: [],
    onSelect: openPoem,
  });

  studio = initStudio({
    elements: {
      lockPanel: $('studio-lock'),
      body: $('studio-body'),
      status: $('studio-status'),
      unlockForm: $('studio-unlock-form'),
      passcode: $('studio-passcode'),
      lockBtn: $('studio-lock-btn'),
      titleInput: $('compose-title'),
      authorInput: $('compose-author'),
      bodyInput: $('compose-body'),
      dateInput: $('compose-date'),
      placeInput: $('compose-place'),
      genreDropdown: $('compose-genres'),
      quoteInput: $('compose-quote'),
      keywordsInput: $('compose-keywords'),
      authorSaveBtn: $('save-author-btn'),
      newWriteBtn: $('new-write-btn'),
      backgroundSelect: $('compose-bg-preset'),
      backgroundInput: $('compose-bg-url'),
      backgroundThumbs: $('compose-bg-thumbs'),
      backgroundFileInput: $('compose-bg-file'),
      backgroundUploadBtn: $('compose-bg-upload'),
      backgroundClearBtn: $('compose-bg-clear'),
      particleSelect: $('compose-particle'),
      particleCountInput: $('compose-particle-count'),
      particleCountValue: $('compose-particle-count-value'),
      particleDirectionSelect: $('compose-particle-direction'),
      particleSpeedInput: $('compose-particle-speed'),
      particleSpeedValue: $('compose-particle-speed-value'),
      musicSelect: $('compose-music-preset'),
      musicInput: $('compose-music-url'),
      musicFileEl: $('compose-music-file'),
      musicFileInput: $('compose-music-file-input'),
      musicUploadBtn: $('compose-music-upload'),
      fontSelect: $('compose-font'),
      alignButtons: Array.from(document.querySelectorAll('#compose-align [data-align]')),
      titleSizeSelect: $('compose-title-size'),
      authorSizeSelect: $('compose-author-size'),
      bodySizeSelect: $('compose-body-size'),
      borderSelect: $('compose-border'),
      effectSelect: $('compose-effect'),
      durationInput: $('compose-duration'),
      durationTotal: $('compose-duration-total'),
      durationFasterBtn: $('compose-duration-faster'),
      durationSlowerBtn: $('compose-duration-slower'),
      bodyStats: $('compose-body-stats'),
      typeButtons: Array.from(document.querySelectorAll('[data-publish-type]')),
      preview: $('compose-preview'),
      publishMeta: $('publish-meta'),
      draftBtn: $('draft-save-btn'),
      publishBtn: $('publish-btn'),
      downloadBtn: $('download-json-btn'),
      resetBtn: $('reset-publish-btn'),
      downloadCatalogBtn: $('download-catalog-btn'),
      createVideoBtn: $('create-video-btn'),
      shareVideoBtn: $('share-video-btn'),
      createVideoStatus: $('create-video-status'),
    },
    toast,
    getCatalog: () => state.catalog,
    getBody: currentPoemBody,
    onPublished: applyCatalog,
    onReset: initCatalog,
    onNewWrite: () => setPoemText(''),
  });

  initFx();
  initCatalog();

  // hero 시인 프로필의 한 줄 표현은 브라우저에 저장해 새로고침 후에도 유지합니다.
  const profileInput = $('poet-profile-input');
  if (profileInput) {
    const PROFILE_LINE_KEY = 'yeobaek.profile.line.v1';
    try {
      const savedLine = localStorage.getItem(PROFILE_LINE_KEY);
      if (savedLine !== null) profileInput.value = savedLine;
    } catch { /* 저장소를 쓸 수 없으면 기본 문구를 유지합니다. */ }
    profileInput.addEventListener('input', () => {
      try { localStorage.setItem(PROFILE_LINE_KEY, profileInput.value); } catch { /* noop */ }
    });
  }
}

init();
