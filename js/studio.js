/* 숨김 스튜디오 — 잠금 해제, 발행 설정, 실시간 미리보기, 로컬 발행 */

import { createPlayer, createAmbient, PLAY_FIXED_EXTRA } from './player.js';
import { mountScreenFx } from './screenfx.js';
import { isUnlocked, tryUnlock, lock } from './auth.js';
import { renderPoemMp4, pickMp4Mime } from './video-export.js';
import {
  publishCatalog, downloadCatalog, makeItemId, loadDraft, saveDraft, resetLocalCatalog,
  loadSavedAuthor, saveAuthor, loadUploads, saveUploads, DEFAULT_STYLE, DEFAULT_BACKGROUND_URL,
  normalizeParticle, normalizeParticleDirection, normalizeParticleCount, normalizeParticleSpeed,
} from './data.js';
import {
  saveBackgroundFile, deleteBackgroundFile, resolveBackgroundThumb,
  isCustomBackground, makeBackgroundValue,
  saveAudioFile, makeAudioValue, resolveAudioSource, isCustomAudio,
  saveVideoFile, downloadBlob, shareVideo, safeName, formatBytes,
} from './media.js';

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

const EFFECT_ALIASES = { fade: 'fadeUp', parallax: 'wave' };
const CHAR_EFFECTS = new Set(['letterBloom', 'tracking', 'twinkle']);

const VALID_ALIGNS = new Set(['left', 'center', 'right', 'justify', 'pre']);

function normalizeAlign(value) {
  const name = String(value || '').trim();
  return VALID_ALIGNS.has(name) ? name : 'center';
}

function normalizeEffect(value) {
  const name = String(value || '').trim();
  if (!name) return 'fadeUp';
  return EFFECT_ALIASES[name] || name;
}

/** 정적 사이트라 서버 폴더를 직접 읽을 수 없으므로 images 폴더 구성을 그대로 등록합니다. */
function makeBackgroundFolder(id, label, dir, files) {
  const prefix = dir ? `./images/${dir}/` : './images/';
  return {
    id,
    label,
    images: files.map((file) => {
      const dot = file.lastIndexOf('.');
      const base = dot > 0 ? file.slice(0, dot) : file;
      const extension = dot > 0 ? file.slice(dot).toLowerCase() : '';
      return {
        value: `${prefix}${file}`,
        // webp는 썸네일 생성 대상에서 제외해 원본을 그대로 사용합니다.
        thumb: extension === '.webp' ? `${prefix}${file}` : `./images/thumbs/${dir || 'root'}/${base}.jpg`,
        label: base,
      };
    }),
  };
}

const BG_LIBRARY = [
  makeBackgroundFolder('root', '불새 (firebird)', '', [
    'firebird-1.png', 'firebird-2.png', 'firebird-3.png', 'firebird-4.png',
  ]),
  makeBackgroundFolder('blue-sky', 'blue-sky', 'blue-sky', [
    'bluesky.jpg', 'bluesky2.jpg', 'bluesky3.jpg', 'bluesky4.jpg',
    'bluesky5.jpg', 'bluesky6.jpg', 'bluesky7.jpg',
  ]),
  makeBackgroundFolder('collection', 'collection', 'collection', [
    'greentree.jpg', 'openbook.jpg', 'redflower.jpg',
    'sunsetbeach.jpg', 'sunsetsea.jpg', 'whiteflower.jpg',
  ]),
  makeBackgroundFolder('mountains', 'mountains', 'mountains', [
    'negx.jpg', 'negz.jpg', 'posx.jpg', 'posz.jpg',
  ]),
  makeBackgroundFolder('nebula', 'nebula', 'nebula', [
    'skybox_back.png', 'skybox_down.png', 'skybox_front.png',
    'skybox_left.png', 'skybox_right.png', 'skybox_up.png',
  ]),
  makeBackgroundFolder('night-sky-blue', 'night-sky-blue', 'night-sky-blue', [
    'bkg1_back.png', 'bkg1_bot.png', 'bkg1_front.png',
    'bkg1_left.png', 'bkg1_right.png', 'bkg1_top.png',
  ]),
  makeBackgroundFolder('undersea', 'undersea', 'undersea', [
    'undersea_1.png', 'undersea_2.png', 'undersea_3.png',
    'undersea_4.png', 'undersea_5.jpg',
  ]),
  makeBackgroundFolder('snow-forest', 'snow-forest', 'snow-forest', [
    'snow-forest-1.jpg', 'snow-forest-2.jpg', 'snow-forest-3.jpg',
    'snow-forest-4.jpg', 'snow-forest-5.jpg', 'snow-forest-6.jpg', 'snow-forest-7.jpg', 'snow-forest-8.jpg', 'snow-forest-9.jpg', 'snow-forest-10.jpg', 'snow-forest-11.jpg', 
  ]),  
  makeBackgroundFolder('waterfalls', 'waterfalls', 'waterfalls', [
    'falls1.jpg', 'falls2.jpg', 'falls3.jpg',
    'falls4.jpg', 'falls5.jpg', 'falls6.jpg',
  ]),
  {
    id: 'online',
    label: '온라인 프리셋',
    images: [
      { value: DEFAULT_BACKGROUND_URL, label: '별빛 산야' },
      { value: 'https://images.unsplash.com/photo-1470252649378-9c29740c9fa8?auto=format&fit=crop&w=1400&q=80', label: '저녁 노을' },
      { value: 'https://images.unsplash.com/photo-1441974231531-c6227db76b6e?auto=format&fit=crop&w=1400&q=80', label: '숲' },
      { value: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1400&q=80', label: '호수' },
      { value: 'https://images.unsplash.com/photo-1519501025264-65ba15a82390?auto=format&fit=crop&w=1400&q=80', label: '밤 도시' },
    ].map((image) => ({ ...image, thumb: image.value })),
  },
];

const BG_FOLDER_OPTIONS = BG_LIBRARY.map(({ id, label }) => ({ value: id, label }));
const DEFAULT_BG_FOLDER_ID = 'online';
const DEFAULT_BG_FOLDER = BG_LIBRARY.find((folder) => folder.id === DEFAULT_BG_FOLDER_ID) || BG_LIBRARY[0];
const BG_SLOT_COUNT = 12;
const BG_ORDER_KEY = 'yeobaek.studio.bgslots.v1';
const CUSTOM_BG_KEY = 'yeobaek.studio.backgrounds.v1';
const BG_DISMISSED_KEY = 'yeobaek.studio.bgdismissed.v1';

function loadCustomBackgrounds() {
  try {
    const parsed = JSON.parse(localStorage.getItem(CUSTOM_BG_KEY) || '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((entry) => entry && typeof entry.id === 'string'
      && typeof entry.folderId === 'string' && entry.id);
  } catch {
    return [];
  }
}

const AUDIO_FILES = [
  '7daysofsummer.mp3',
  'ambient-deep.mp3',
  'Ave Maria - The Soundlings.mp3',
  'Humoresque - half.cool.mp3',
  'NeptunePiano6.mp3',
  'Partita No.3 in E Major 1 Preludio - The Soundlings.mp3',
  'Piano1.mp3',
  'Piano2.mp3',
  'Piano3.mp3',
  'Preludes, L117 No 8 La fille aux cheveaux de lin - The Soundlings.mp3',
  'The Swan - The Soundlings.mp3',
];

function audioLabel(file) {
  const dot = file.lastIndexOf('.');
  return dot > 0 ? file.slice(0, dot) : file;
}

// audios 폴더의 음악 파일을 먼저 보여주고, 기존 합성 음악과 ‘배경음악 없음’을 마지막에 둡니다.
const MUSIC_FILE_PRESETS = AUDIO_FILES.map((file) => ({ value: `./audios/${file}`, label: audioLabel(file) }));
const AMBIENT_MUSIC_PRESETS = [
  { value: 'ambient:night', label: '별빛 (브라우저 합성)' },
  { value: 'ambient:wave', label: '물결 (브라우저 합성)' },
];
const NO_MUSIC_PRESET = { value: '', label: '배경음악 없음' };
const CUSTOM_AUDIO_KEY = 'yeobaek.studio.audiofiles.v1';

function loadCustomAudio() {
  try {
    const parsed = JSON.parse(localStorage.getItem(CUSTOM_AUDIO_KEY) || '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((entry) => entry && typeof entry.id === 'string' && entry.id);
  } catch {
    return [];
  }
}

function fillSelect(select, presets) {
  select.replaceChildren();
  presets.forEach(({ value, label }) => {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = label;
    select.appendChild(option);
  });
}

export function initStudio({ elements, toast, getCatalog, getBody, onPublished, onReset, onNewWrite }) {
  const {
    lockPanel, body, status, unlockForm, passcode, lockBtn,
    titleInput, authorInput, bodyInput, dateInput, placeInput, genreDropdown, quoteInput, keywordsInput, authorSaveBtn, newWriteBtn,
    backgroundSelect, backgroundInput, backgroundThumbs, backgroundFileInput, backgroundUploadBtn, backgroundClearBtn,
    particleSelect, particleCountInput, particleCountValue, particleDirectionSelect, particleSpeedInput, particleSpeedValue,
    musicSelect, musicInput, musicFileEl, musicFileInput, musicUploadBtn,
    fontSelect, alignButtons, titleSizeSelect, authorSizeSelect, bodySizeSelect,
    borderSelect, effectSelect, durationInput, durationTotal, durationFasterBtn, durationSlowerBtn, bodyStats, typeButtons,
    preview, publishMeta, draftBtn, publishBtn, downloadBtn, resetBtn,
    createVideoBtn, shareVideoBtn, createVideoStatus, downloadCatalogBtn,
  } = elements;

  const genreToggle = genreDropdown ? genreDropdown.querySelector('.compose-multiselect__toggle') : null;
  const genrePanel = genreDropdown ? genreDropdown.querySelector('.compose-multiselect__panel') : null;
  const genreOptions = genreDropdown ? genreDropdown.querySelector('.compose-multiselect__options') : null;
  const genreSummary = genreDropdown ? genreDropdown.querySelector('.compose-multiselect__summary') : null;
  const genreCustomInput = genreDropdown ? genreDropdown.querySelector('#compose-genre-custom') : null;
  const genreAddBtn = genreDropdown ? genreDropdown.querySelector('#compose-genre-add') : null;

  let previewPlayer = null;
  let previewTimer = null;
  let suggestedTitle = '';
  let draggingSlot = null;
  let suppressThumbClick = false;
  let selectedThumbValue = '';
  let backgroundOrders = loadBackgroundOrders();
  let customBackgrounds = loadCustomBackgrounds();
  let dismissedBackgrounds = loadDismissedBackgrounds();
  let pendingBgUpload = null;
  let uploadInProgress = false;
  let customAudio = loadCustomAudio();
  let audioUploadInProgress = false;
  let renderedPreviewForm = null;
  let lastPreviewWidth = 0;
  let previewMusic = null;
  let previewAmbient = null;
  let previewMusicToken = 0;
  let previewMusicValue = '';
  let previewVolume = 0.55;
  let previewLoop = false;
  let previewControllerFrame = 0;
  let previewEffectFrame = 0;
  let portraitEffect = null;
  let previewScreenFx = null;
  let generatedVideo = null;
  let makingVideo = false;

  function setVideoStatus(text) {
    if (createVideoStatus) createVideoStatus.textContent = text;
  }

  /** MP4가 준비되고 설정이 바뀌지 않았을 때만 발행·다운로드·공유를 허용합니다. */
  function syncVideoGate() {
    const ready = Boolean(generatedVideo) && !makingVideo;
    if (createVideoBtn) {
      createVideoBtn.disabled = makingVideo;
      createVideoBtn.textContent = makingVideo ? '영상 만드는 중…' : '영상 만들기';
    }
    if (publishBtn) publishBtn.disabled = makingVideo || (selectedType() === 'video' && !ready);
    if (downloadBtn) downloadBtn.disabled = makingVideo || !ready;
    if (shareVideoBtn) shareVideoBtn.disabled = makingVideo || !ready;
    return ready;
  }

  function invalidateGeneratedVideo(message) {
    if (!generatedVideo) return;
    generatedVideo = null;
    setVideoStatus(message || '발행 설정이 바뀌었습니다. MP4 영상을 다시 만들어 주세요.');
    syncVideoGate();
  }

  /** audios 폴더 파일 → 기기에서 업로드한 음악 → 합성 음악 → 배경음악 없음 순서의 목록. */
  function musicPresetList() {
    return [
      ...MUSIC_FILE_PRESETS,
      ...customAudio.map((entry) => ({
        value: makeAudioValue(entry.id),
        label: entry.name || '업로드한 음악',
      })),
      ...AMBIENT_MUSIC_PRESETS,
      NO_MUSIC_PRESET,
    ];
  }

  function rebuildMusicOptions() {
    fillSelect(musicSelect, musicPresetList());
  }

  function saveCustomAudio() {
    try {
      localStorage.setItem(CUSTOM_AUDIO_KEY, JSON.stringify(customAudio));
    } catch { /* 저장할 수 없으면 현재 목록만 유지합니다. */ }
  }

  fillSelect(backgroundSelect, BG_FOLDER_OPTIONS);
  rebuildMusicOptions();

  /** 현재 선택된 배경 음악 파일 이름을 드롭다운 아래에 표시합니다. */
  function syncMusicLabel() {
    if (!musicFileEl) return;
    const custom = musicInput.value.trim();
    let name = '';
    if (custom) {
      const leaf = custom.split(/[\\/]/).pop().split(/[?#]/)[0];
      try { name = decodeURIComponent(leaf); } catch { name = leaf; }
    } else {
      const selected = musicSelect.options[musicSelect.selectedIndex];
      name = selected && selected.value ? selected.textContent : '';
    }
    musicFileEl.textContent = `선택한 파일: ${name || '배경음악 없음'}`;
  }

  /** 미리보기 화면에서 재생 중인 배경 음악을 완전히 멈춥니다. */
  function haltPreviewMusic() {
    previewMusicToken += 1;
    previewMusicValue = '';
    if (previewMusic) {
      try { previewMusic.pause(); } catch { /* noop */ }
      previewMusic = null;
    }
    if (previewAmbient) {
      try { previewAmbient.stop(); } catch { /* noop */ }
      previewAmbient = null;
    }
  }

  /** 배경 음악을 일시정지합니다. (재개 시 현재 선택값으로 다시 재생) */
  function pausePreviewMusic() {
    if (previewMusic) {
      try { previewMusic.pause(); } catch { /* noop */ }
    }
    if (previewAmbient) {
      try { previewAmbient.stop(); } catch { /* noop */ }
      previewAmbient = null;
    }
  }

  /** 일시정지된 배경 음악을 이어서 재생합니다. */
  function resumePreviewMusic() {
    if (!previewMusicValue) return;
    if (previewMusic) {
      const result = previewMusic.play();
      if (result && typeof result.catch === 'function') result.catch(() => { /* 자동재생 차단 시 무시 */ });
      return;
    }
    playPreviewMusic(previewMusicValue);
  }

  /** 배경 음악이 선택되면 미리보기 화면에서 즉시 재생합니다. */
  function playPreviewMusic(value) {
    const music = String(value || '').trim();
    haltPreviewMusic();
    if (!music) return;
    previewMusicValue = music;
    const token = previewMusicToken;

    if (music.startsWith('ambient:')) {
      previewAmbient = createAmbient(music.slice('ambient:'.length));
      return;
    }

    const start = (url) => {
      if (!url || token !== previewMusicToken) return;
      const audio = new Audio(url);
      audio.loop = previewLoop;
      audio.volume = previewVolume;
      previewMusic = audio;
      const result = audio.play();
      if (result && typeof result.catch === 'function') result.catch(() => { /* 자동재생 차단 시 무시 */ });
    };

    if (isCustomAudio(music)) {
      resolveAudioSource(music).then(start).catch(() => { /* 저장된 음악을 읽지 못하면 재생하지 않습니다. */ });
    } else {
      start(music);
    }
  }

  function loadBackgroundOrders() {
    try {
      const parsed = JSON.parse(localStorage.getItem(BG_ORDER_KEY) || '{}');
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }

  function saveBackgroundOrders() {
    try {
      localStorage.setItem(BG_ORDER_KEY, JSON.stringify(backgroundOrders));
    } catch { /* 저장할 수 없으면 현재 화면 순서만 유지합니다. */ }
  }

  function saveCustomBackgrounds() {
    try {
      localStorage.setItem(CUSTOM_BG_KEY, JSON.stringify(customBackgrounds));
    } catch { /* 저장할 수 없으면 현재 화면 항목만 유지합니다. */ }
  }

  function loadDismissedBackgrounds() {
    try {
      const parsed = JSON.parse(localStorage.getItem(BG_DISMISSED_KEY) || '{}');
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }

  function saveDismissedBackgrounds() {
    try {
      localStorage.setItem(BG_DISMISSED_KEY, JSON.stringify(dismissedBackgrounds));
    } catch { /* 저장할 수 없으면 현재 화면 상태만 유지합니다. */ }
  }

  /** 12칸을 넘겨 목록에서 밀려난 기본 배경이 빈칸이 생겨도 다시 채워지지 않도록 기록합니다. */
  function dismissBackground(folderId, value) {
    const list = Array.isArray(dismissedBackgrounds[folderId]) ? dismissedBackgrounds[folderId].slice() : [];
    if (!list.includes(value)) list.push(value);
    dismissedBackgrounds[folderId] = list;
    saveDismissedBackgrounds();
  }

  function restoreBackgrounds(folderId, values) {
    if (!Array.isArray(dismissedBackgrounds[folderId])) return;
    dismissedBackgrounds[folderId] = dismissedBackgrounds[folderId].filter((value) => !values.includes(value));
    if (!dismissedBackgrounds[folderId].length) delete dismissedBackgrounds[folderId];
    saveDismissedBackgrounds();
  }

  function customBackgroundItem(entry) {
    return {
      value: makeBackgroundValue(entry.id),
      thumb: '',
      label: entry.name || '업로드한 배경',
      custom: true,
      kind: entry.kind || 'image',
    };
  }

  /** 폴더에 기본으로 들어 있는 이미지와 사용자가 빈 슬롯에 추가한 업로드 배경을 합칩니다. */
  function folderImages(folder) {
    const custom = customBackgrounds
      .filter((entry) => entry.folderId === folder.id)
      .map(customBackgroundItem);
    return [...folder.images, ...custom];
  }

  function backgroundSlots(folder) {
    const images = folderImages(folder);
    const byValue = new Map(images.map((image) => [image.value, image]));
    const saved = Array.isArray(backgroundOrders[folder.id]) ? backgroundOrders[folder.id] : [];
    const dismissed = new Set(
      Array.isArray(dismissedBackgrounds[folder.id]) ? dismissedBackgrounds[folder.id] : [],
    );
    const slots = [];
    const used = new Set();

    for (let index = 0; index < BG_SLOT_COUNT; index += 1) {
      const image = typeof saved[index] === 'string' ? byValue.get(saved[index]) : null;
      if (image && !used.has(image.value)) {
        slots.push(image);
        used.add(image.value);
      } else {
        slots.push(null);
      }
    }

    // 새로 추가된 폴더 이미지는 빈 슬롯부터 자동으로 채웁니다.
    // 단, 12칸을 넘겨 밀려난 기본 배경은 빈칸이 생겨도 다시 넣지 않습니다.
    images.forEach((image) => {
      if (used.has(image.value) || dismissed.has(image.value)) return;
      const emptyIndex = slots.findIndex((slot) => !slot);
      if (emptyIndex !== -1) {
        slots[emptyIndex] = image;
        used.add(image.value);
      }
    });

    return slots;
  }

  function selectedFolder() {
    return BG_LIBRARY.find((folder) => folder.id === backgroundSelect.value) || DEFAULT_BG_FOLDER;
  }

  function folderForBackground(value) {
    const target = String(value || '').trim();
    if (!target) return null;
    const builtIn = BG_LIBRARY.find((folder) => folder.images.some((image) => image.value === target));
    if (builtIn) return builtIn;
    if (isCustomBackground(target)) {
      const entry = customBackgrounds.find((item) => makeBackgroundValue(item.id) === target);
      if (entry) return BG_LIBRARY.find((folder) => folder.id === entry.folderId) || null;
    }
    return null;
  }

  /* ---- 배경 파일 업로드 (빈 썸네일 · URL 옆 업로드 버튼) ---- */

  /** 12칸을 넘겨 목록에서 밀려난 업로드 배경의 목록 정보와 저장 파일을 정리합니다. */
  async function discardCustomBackground(value) {
    if (!isCustomBackground(value)) return;
    const entry = customBackgrounds.find((item) => makeBackgroundValue(item.id) === value);
    if (!entry) return;
    customBackgrounds = customBackgrounds.filter((item) => item.id !== entry.id);
    saveCustomBackgrounds();
    Object.keys(backgroundOrders).forEach((folderId) => {
      const order = backgroundOrders[folderId];
      if (!Array.isArray(order)) return;
      backgroundOrders[folderId] = order.map((item) => (item === value ? '' : item));
    });
    saveBackgroundOrders();
    try { await deleteBackgroundFile(entry.id); } catch { /* 저장소에서 이미 지워졌으면 무시 */ }
  }

  function openBackgroundFilePicker(folder) {
    if (!backgroundFileInput) return;
    pendingBgUpload = {
      folderId: folder ? folder.id : selectedFolder().id,
    };
    backgroundFileInput.value = '';
    backgroundFileInput.click();
  }

  async function handleBackgroundFile(file) {
    if (!file || uploadInProgress) return;
    uploadInProgress = true;
    const requested = pendingBgUpload || {};
    const folder = BG_LIBRARY.find((item) => item.id === requested.folderId) || selectedFolder();
    // 새 업로드 항목은 기존 배경 목록을 한 칸씩 뒤로 밀고 맨 앞에 들어갑니다.
    const slotsBefore = backgroundSlots(folder);

    try {
      const record = await saveBackgroundFile(file);
      const entry = {
        id: record.id,
        folderId: folder.id,
        name: record.name || file.name || '업로드한 배경',
        kind: record.kind === 'video' ? 'video' : 'image',
        mime: record.mime || file.type || '',
      };
      const value = makeBackgroundValue(entry.id);
      const nextSlots = [customBackgroundItem(entry), ...slotsBefore];
      const overflow = nextSlots.length > BG_SLOT_COUNT ? nextSlots.pop() : null;
      customBackgrounds.push(entry);
      saveCustomBackgrounds();

      backgroundOrders[folder.id] = nextSlots.map((slot) => (slot ? slot.value : ''));
      saveBackgroundOrders();
      if (overflow) {
        if (overflow.custom) await discardCustomBackground(overflow.value);
        else dismissBackground(folder.id, overflow.value);
      }

      selectedThumbValue = value;
      backgroundInput.value = '';
      backgroundSelect.value = folder.id;
      renderBackgroundThumbs();
      renderPreview();
      const kindLabel = record.kind === 'video' ? '동영상' : '이미지';
      const objectParticle = record.kind === 'video' ? '을' : '를';
      toast(`${kindLabel}${objectParticle} 맨 앞에 추가했습니다.`);
    } catch (error) {
      toast(error && error.message ? error.message : '배경 파일을 업로드하지 못했습니다.', true);
    } finally {
      uploadInProgress = false;
      pendingBgUpload = null;
    }
  }

  async function removeCustomBackground(folder, image) {
    const entry = customBackgrounds.find((item) => makeBackgroundValue(item.id) === image.value);
    if (!entry) return;
    customBackgrounds = customBackgrounds.filter((item) => item.id !== entry.id);
    saveCustomBackgrounds();

    Object.keys(backgroundOrders).forEach((folderId) => {
      const order = backgroundOrders[folderId];
      if (!Array.isArray(order)) return;
      backgroundOrders[folderId] = order.map((value) => (value === image.value ? '' : value));
    });
    saveBackgroundOrders();

    if (selectedThumbValue === image.value) {
      selectedThumbValue = '';
      if (selectedFolder().id === folder.id) {
        const first = backgroundSlots(selectedFolder()).find(Boolean);
        selectedThumbValue = first ? first.value : '';
      }
    }
    try { await deleteBackgroundFile(entry.id); } catch { /* 저장소에서 이미 지워졌으면 무시 */ }
    renderBackgroundThumbs();
    renderPreview();
    toast('업로드한 배경을 삭제했습니다.');
  }

  /** 업로드한 모든 배경을 목록과 저장소에서 지우고, 기본 배경 목록으로 되돌립니다. */
  async function clearCustomBackgrounds() {
    if (!customBackgrounds.length) {
      toast('지울 업로드 배경이 없습니다.');
      return;
    }
    const ids = customBackgrounds.map((entry) => entry.id);
    customBackgrounds = [];
    saveCustomBackgrounds();
    dismissedBackgrounds = {};
    saveDismissedBackgrounds();

    Object.keys(backgroundOrders).forEach((folderId) => {
      const order = backgroundOrders[folderId];
      if (!Array.isArray(order)) return;
      backgroundOrders[folderId] = order.filter((value) => !isCustomBackground(value));
    });
    saveBackgroundOrders();

    if (isCustomBackground(selectedThumbValue)) {
      selectedThumbValue = '';
      const first = backgroundSlots(selectedFolder()).find(Boolean);
      selectedThumbValue = first ? first.value : '';
    }
    renderBackgroundThumbs();
    renderPreview();
    toast('업로드한 배경을 모두 지웠습니다.');
    await Promise.all(ids.map(async (id) => {
      try { await deleteBackgroundFile(id); } catch { /* 저장소에서 이미 지워졌으면 무시 */ }
    }));
  }

  function currentBackground() {
    return backgroundInput.value.trim() || selectedThumbValue;
  }

  function orderedBackgrounds() {
    return backgroundSlots(selectedFolder())
      .filter(Boolean)
      .map((image) => image.value);
  }

  function syncBackgroundThumbs() {
    if (!backgroundThumbs) return;
    const current = currentBackground();
    backgroundThumbs.querySelectorAll('[data-bg]').forEach((button) => {
      button.classList.toggle('is-active', button.dataset.bg === current);
    });
  }

  function clearDropTargets() {
    if (!backgroundThumbs) return;
    backgroundThumbs.querySelectorAll('.is-drop-target').forEach((slot) => {
      slot.classList.remove('is-drop-target');
    });
  }

  function swapSlots(folder, from, to) {
    if (from === to) return;
    const slots = backgroundSlots(folder);
    if (from < 0 || from >= slots.length || to < 0 || to >= slots.length) return;
    [slots[from], slots[to]] = [slots[to], slots[from]];
    backgroundOrders[folder.id] = slots.map((image) => (image ? image.value : ''));
    saveBackgroundOrders();
    renderBackgroundThumbs();
    renderPreview();
  }

  /** 선택한 배경을 맨 앞으로 옮기고, 앞에 있던 배경들은 한 칸씩 뒤로 밀어 순서를 유지합니다. */
  function moveSlotToFront(folder, from) {
    const slots = backgroundSlots(folder);
    if (from <= 0 || from >= slots.length || !slots[from]) return false;
    const [selected] = slots.splice(from, 1);
    slots.unshift(selected);
    backgroundOrders[folder.id] = slots.map((image) => (image ? image.value : ''));
    saveBackgroundOrders();
    return true;
  }

  function renderBackgroundThumbs() {
    if (!backgroundThumbs) return;
    const folder = selectedFolder();
    const slots = backgroundSlots(folder);
    backgroundThumbs.replaceChildren();

    slots.forEach((image, index) => {
      const slot = document.createElement('button');
      slot.type = 'button';
      slot.className = `compose-bg-thumb${image ? '' : ' compose-bg-thumb--empty'}`;
      slot.dataset.slot = String(index);

      if (image) {
        slot.draggable = true;
        slot.dataset.bg = image.value;
        slot.title = image.custom
          ? `${image.label}${image.kind === 'video' ? ' (동영상)' : ''}`
          : image.label;
        slot.setAttribute('aria-label', `배경 그림: ${image.label}${image.kind === 'video' ? ', 동영상' : ''}`);

        const thumbnail = document.createElement('img');
        thumbnail.alt = '';
        thumbnail.loading = 'lazy';
        thumbnail.decoding = 'async';
        thumbnail.draggable = false;
        if (image.custom) {
          resolveBackgroundThumb(image.value).then((url) => {
            if (url && thumbnail.isConnected) thumbnail.src = url;
          }).catch(() => { /* 썸네일을 읽지 못하면 빈 배경으로 둡니다. */ });
        } else {
          thumbnail.src = image.thumb;
        }
        slot.appendChild(thumbnail);

        if (image.custom) {
          const removeBtn = document.createElement('span');
          removeBtn.className = 'compose-bg-thumb__remove';
          removeBtn.setAttribute('role', 'button');
          removeBtn.tabIndex = 0;
          removeBtn.textContent = '×';
          removeBtn.title = '업로드한 배경 삭제';
          removeBtn.setAttribute('aria-label', `${image.label} 삭제`);
          removeBtn.addEventListener('pointerdown', (event) => event.stopPropagation());
          removeBtn.addEventListener('click', (event) => {
            event.stopPropagation();
            removeCustomBackground(folder, image);
          });
          removeBtn.addEventListener('keydown', (event) => {
            if (event.key !== 'Enter' && event.key !== ' ') return;
            event.preventDefault();
            event.stopPropagation();
            removeCustomBackground(folder, image);
          });
          slot.appendChild(removeBtn);
        }

        slot.addEventListener('click', () => {
          if (suppressThumbClick) return;
          selectedThumbValue = image.value;
          backgroundInput.value = '';
          if (moveSlotToFront(folder, index)) renderBackgroundThumbs();
          else syncBackgroundThumbs();
          renderPreview();
        });

        slot.addEventListener('dragstart', (event) => {
          draggingSlot = index;
          suppressThumbClick = true;
          if (event.dataTransfer) {
            event.dataTransfer.effectAllowed = 'move';
            event.dataTransfer.setData('text/plain', String(index));
          }
          slot.classList.add('is-dragging');
        });

        slot.addEventListener('dragend', () => {
          draggingSlot = null;
          slot.classList.remove('is-dragging');
          clearDropTargets();
          setTimeout(() => { suppressThumbClick = false; }, 0);
        });
      } else {
        slot.title = '이미지 또는 동영상 추가';
        slot.setAttribute('aria-label', '빈 썸네일 — 이미지 또는 동영상 추가');
        const addIcon = document.createElement('span');
        addIcon.className = 'compose-bg-thumb__add';
        addIcon.setAttribute('aria-hidden', 'true');
        addIcon.textContent = '+';
        slot.appendChild(addIcon);
        slot.addEventListener('click', () => {
          if (suppressThumbClick) return;
          openBackgroundFilePicker(folder);
        });
      }

      slot.addEventListener('dragover', (event) => {
        if (draggingSlot === null) return;
        event.preventDefault();
        if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
        clearDropTargets();
        slot.classList.add('is-drop-target');
      });

      slot.addEventListener('dragleave', (event) => {
        if (!event.relatedTarget || !slot.contains(event.relatedTarget)) {
          slot.classList.remove('is-drop-target');
        }
      });

      slot.addEventListener('drop', (event) => {
        if (draggingSlot === null) return;
        event.preventDefault();
        const source = draggingSlot;
        const target = Number(slot.dataset.slot);
        draggingSlot = null;
        clearDropTargets();
        setTimeout(() => { suppressThumbClick = false; }, 0);
        if (Number.isInteger(target) && target !== source) swapSlots(folder, source, target);
      });

      backgroundThumbs.appendChild(slot);
    });

    syncBackgroundThumbs();
    if (backgroundClearBtn) backgroundClearBtn.disabled = !customBackgrounds.length;
  }

  function syncLock() {
    const unlocked = isUnlocked();
    const uploadBlock = document.querySelector('.studio__upload');
    if (uploadBlock) uploadBlock.hidden = !unlocked;
    lockPanel.hidden = unlocked;
    body.hidden = !unlocked;
    status.textContent = unlocked ? '열림' : '잠김';
    status.classList.toggle('is-open', unlocked);
    if (unlocked) {
      renderPreview();
      return;
    }
    // 잠그면 숨은 미리보기 영상과 배경 음악, 텍스트 효과가 계속 돌지 않도록 정리합니다.
    stopPreviewController();
    stopPortraitEffect();
    haltPreviewMusic();
    if (previewPlayer) { previewPlayer.destroy(); previewPlayer = null; }
    preview.replaceChildren();
  }

  function selectedType() {
    const active = typeButtons.find((button) => button.classList.contains('is-active'));
    return active ? active.dataset.publishType : 'card';
  }

  function currentBody() {
    return typeof getBody === 'function' ? String(getBody() || '') : '';
  }

  function sizeValue(select) {
    const value = Number(select.value);
    return Number.isFinite(value) && value > 0 ? value : '';
  }

  const alignButtonList = Array.isArray(alignButtons) ? alignButtons : [];

  function selectedAlign() {
    const active = alignButtonList.find((button) => button.classList.contains('is-active'));
    return normalizeAlign(active ? active.dataset.align : DEFAULT_STYLE.align);
  }

  function setAlign(value) {
    const next = normalizeAlign(value);
    alignButtonList.forEach((button) => {
      const active = button.dataset.align === next;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
  }

  function genreCheckboxes() {
    return genreOptions ? Array.from(genreOptions.querySelectorAll('input[type="checkbox"]')) : [];
  }

  function selectedGenres() {
    return genreCheckboxes().filter((checkbox) => checkbox.checked).map((checkbox) => checkbox.value);
  }

  function updateGenreSummary() {
    if (!genreSummary) return;
    const selected = selectedGenres();
    genreSummary.textContent = selected.length ? selected.join(', ') : '시의 종류를 선택하세요';
    genreSummary.classList.toggle('is-empty', !selected.length);
    genreSummary.title = selected.join(', ');
  }

  function addGenreOption(value, checked = true) {
    if (!genreOptions) return null;
    const name = String(value || '').trim();
    if (!name) return null;
    const existing = genreCheckboxes().find((checkbox) => checkbox.value === name);
    if (existing) {
      if (checked) existing.checked = true;
      return existing;
    }
    const option = document.createElement('label');
    option.className = 'compose-multiselect__option';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.value = name;
    input.checked = checked;
    const label = document.createElement('span');
    label.textContent = name;
    option.append(input, label);
    genreOptions.appendChild(option);
    return input;
  }

  function setGenres(values) {
    const list = Array.isArray(values) ? values : (values ? [values] : []);
    const selected = new Set(
      list.map((value) => String(value || '').trim()).filter(Boolean),
    );
    selected.forEach((value) => {
      if (!genreCheckboxes().some((checkbox) => checkbox.value === value)) addGenreOption(value, false);
    });
    genreCheckboxes().forEach((checkbox) => { checkbox.checked = selected.has(checkbox.value); });
    updateGenreSummary();
  }

  function setGenrePanel(open) {
    if (!genreToggle || !genrePanel) return;
    genrePanel.hidden = !open;
    genreToggle.setAttribute('aria-expanded', String(open));
  }

  function addCustomGenre() {
    if (!genreCustomInput) return;
    const value = genreCustomInput.value.trim();
    if (!value) { genreCustomInput.focus(); return; }
    addGenreOption(value, true);
    genreCustomInput.value = '';
    updateGenreSummary();
    schedulePreview();
    genreCustomInput.focus();
  }

  function syncParticleLabels() {
    if (particleCountValue && particleCountInput) particleCountValue.textContent = String(normalizeParticleCount(particleCountInput.value));
    if (particleSpeedValue && particleSpeedInput) particleSpeedValue.textContent = Number(normalizeParticleSpeed(particleSpeedInput.value)).toFixed(1);
  }

  function calcBodyDurationFromText(text) {
    const rawLines = String(text || '').replace(/\r\n/g, '\n').split('\n');
    const lines = [];
    let stanza = 0;
    let pendingBreak = false;
    rawLines.forEach((raw) => {
      const normalized = raw.trim();
      if (!normalized) { if (lines.length) pendingBreak = true; return; }
      if (pendingBreak && lines.length) { stanza += 1; pendingBreak = false; }
      lines.push({ text: normalized, stanza });
    });
    if (!lines.length) return 12;
    const enter = 0.45;
    const exit = 0.8;
    const gapBetweenStanzas = 1.0;
    let t = 0;
    lines.forEach((line, i) => {
      if (i > 0 && line.stanza !== lines[i - 1].stanza) t += gapBetweenStanzas;
      const chars = line.text.replace(/\s+/g, '').length;
      const hold = Math.max(0.6, chars * 0.45);
      t += enter + hold + exit;
    });
    return Math.min(120, Math.max(4, Math.round(t * 10) / 10));
  }

  function syncDurationTotal() {
    if (!durationTotal || !durationInput) return;
    const body = Math.min(120, Math.max(4, Number(durationInput.value) || 12));
    const total = Math.round((body + PLAY_FIXED_EXTRA) * 10) / 10;
    durationTotal.textContent = `(총 ${total.toFixed(1)}초)`;
  }

  function setDurationValue(value) {
    if (!durationInput) return;
    const next = Math.min(120, Math.max(4, Math.round((Number(value) || 12) * 10) / 10));
    durationInput.value = String(next.toFixed(1)).replace(/\.0$/, '');
    syncDurationTotal();
  }

  function autoSetDurationFromBody() {
    if (!durationInput) return;
    const text = bodyInput ? bodyInput.value : currentBody();
    setDurationValue(calcBodyDurationFromText(text));
  }

  function syncBodyStats() {
    if (!bodyStats) return;
    const text = bodyInput ? String(bodyInput.value || '') : currentBody();
    const linesAll = String(text || '').replace(/\r\n/g, '\n').split('\n');
    const nonEmptyLines = linesAll.filter((line) => line.trim().length > 0).length;
    const chars = String(text || '').replace(/\s+/g, '').length;
    let stanzas = 0;
    if (text.trim()) {
      stanzas = String(text || '').replace(/\r\n/g, '\n').trim().split(/\n\s*\n+/).filter((part) => part.trim().length > 0).length;
    }
    bodyStats.textContent = `${stanzas}연 ${nonEmptyLines}줄 ${chars}자`;
  }

  function readForm() {
    const manualBackground = backgroundInput.value.trim();
    const sequence = orderedBackgrounds();
    const backgrounds = manualBackground ? [manualBackground] : sequence;
    const selectedBackground = manualBackground || selectedThumbValue || backgrounds[0] || '';
    const selectedMusic = musicInput.value.trim() || musicSelect.value;
    const style = {
      font: fontSelect.value || DEFAULT_STYLE.font,
      align: selectedAlign(),
      background: selectedBackground,
      backgrounds,
      music: selectedMusic,
      border: borderSelect.value || DEFAULT_STYLE.border,
      effect: effectSelect.value || DEFAULT_STYLE.effect,
      duration: Math.min(120, Math.max(4, Math.round((Number(durationInput.value) || 12) * 10) / 10)),
      particle: normalizeParticle(particleSelect?.value || DEFAULT_STYLE.particle),
      particleCount: normalizeParticleCount(particleCountInput?.value ?? DEFAULT_STYLE.particleCount),
      particleDirection: normalizeParticleDirection(particleDirectionSelect?.value || DEFAULT_STYLE.particleDirection),
      particleSpeed: normalizeParticleSpeed(particleSpeedInput?.value ?? DEFAULT_STYLE.particleSpeed),
    };
    const titleSize = sizeValue(titleSizeSelect);
    const authorSize = sizeValue(authorSizeSelect);
    const bodySize = sizeValue(bodySizeSelect);
    if (titleSize) style.titleSize = titleSize;
    if (authorSize) style.authorSize = authorSize;
    if (bodySize) style.bodySize = bodySize;
    return {
      title: titleInput.value.trim() || '제목 없는 시',
      author: authorInput.value.trim(),
      body: bodyInput ? String(bodyInput.value || '') : currentBody(),
      date: dateInput ? dateInput.value : '',
      place: placeInput ? placeInput.value.trim() : '',
      genres: selectedGenres(),
      quote: quoteInput
        ? (selectedAlign() === 'pre'
          ? (quoteInput.value.trim() ? quoteInput.value : '')
          : quoteInput.value.trim())
        : '',
      keywords: keywordsInput ? keywordsInput.value.trim() : '',
      type: selectedType(),
      style,
    };
  }

  function applyForm(form) {
    titleInput.value = form.title || '';
    authorInput.value = form.author || loadSavedAuthor();
    if (bodyInput) bodyInput.value = String(form.body || '').trim() ? form.body : currentBody();
    if (dateInput) dateInput.value = form.date || '';
    if (placeInput) placeInput.value = form.place || '';
    setGenres(form.genres);
    if (quoteInput) quoteInput.value = form.quote || '';
    if (keywordsInput) keywordsInput.value = form.keywords || '';
    setGenrePanel(false);
    const background = form.style?.background || '';
    const savedBackgrounds = Array.isArray(form.style?.backgrounds)
      ? form.style.backgrounds.map(String).filter(Boolean)
      : [];
    const folder = folderForBackground(background) || folderForBackground(savedBackgrounds[0]);
    if (folder && savedBackgrounds.length) {
      const slots = new Array(BG_SLOT_COUNT).fill('');
      let cursor = 0;
      savedBackgrounds.forEach((value) => {
        if (cursor < BG_SLOT_COUNT && folderImages(folder).some((image) => image.value === value)) {
          slots[cursor] = value;
          cursor += 1;
        }
      });
      backgroundOrders[folder.id] = slots;
      saveBackgroundOrders();
      restoreBackgrounds(folder.id, slots.filter(Boolean));
    }
    if (folder) {
      backgroundInput.value = '';
      selectedThumbValue = background || (backgroundSlots(folder).find(Boolean)?.value ?? '');
      backgroundSelect.value = folder.id;
    } else if (background) {
      // 프리셋에 없는 직접 입력 URL은 그대로 유지합니다.
      backgroundInput.value = background;
      selectedThumbValue = '';
      backgroundSelect.value = DEFAULT_BG_FOLDER_ID;
    } else {
      // 배경을 고르지 않은 초기 상태에서는 인터넷 프리셋을 기본값으로 사용합니다.
      backgroundInput.value = '';
      const first = backgroundSlots(DEFAULT_BG_FOLDER).find(Boolean);
      selectedThumbValue = first ? first.value : '';
      backgroundSelect.value = DEFAULT_BG_FOLDER_ID;
    }
    renderBackgroundThumbs();
    const musicIsPreset = musicPresetList().some((preset) => preset.value === form.style?.music);
    musicSelect.value = musicIsPreset ? (form.style?.music || '') : '';
    musicInput.value = musicIsPreset ? '' : (form.style?.music || '');
    syncMusicLabel();
    fontSelect.value = form.style?.font || DEFAULT_STYLE.font;
    setAlign(form.style?.align || DEFAULT_STYLE.align);
    titleSizeSelect.value = form.style?.titleSize ? String(form.style.titleSize) : '';
    authorSizeSelect.value = form.style?.authorSize ? String(form.style.authorSize) : '';
    bodySizeSelect.value = form.style?.bodySize ? String(form.style.bodySize) : '';
    borderSelect.value = form.style?.border || DEFAULT_STYLE.border;
    effectSelect.value = normalizeEffect(form.style?.effect);
    durationInput.value = form.style?.duration || DEFAULT_STYLE.duration;
    syncDurationTotal();
    if (particleSelect) particleSelect.value = normalizeParticle(form.style?.particle || DEFAULT_STYLE.particle);
    if (particleCountInput) particleCountInput.value = String(normalizeParticleCount(form.style?.particleCount ?? DEFAULT_STYLE.particleCount));
    if (particleDirectionSelect) particleDirectionSelect.value = normalizeParticleDirection(form.style?.particleDirection || DEFAULT_STYLE.particleDirection);
    if (particleSpeedInput) particleSpeedInput.value = String(normalizeParticleSpeed(form.style?.particleSpeed ?? DEFAULT_STYLE.particleSpeed));
    syncParticleLabels();
    typeButtons.forEach((button) => button.classList.toggle('is-active', button.dataset.publishType === form.type));
    syncBackgroundThumbs();
    syncBodyStats();
  }

  /** CSS 변수 안의 상대 경로는 문서가 아니라 CSS 파일 기준으로 풀리므로 절대 URL로 바꿉니다. */
  function backgroundCssUrl(source) {
    const value = String(source || '').trim();
    if (!value) return '';
    try {
      const href = new URL(value, document.baseURI).href.replace(/"/g, '%22');
      return `url("${href}")`;
    } catch {
      return `url("${value.replace(/"/g, '%22')}")`;
    }
  }

  /** 카드(포트레이트)는 9:16을 유지하되 본문이 넘칠 때만 세로 길이를 늘립니다. */
  function sizePreview(form) {
    if (!preview) return;
    const canvas = preview.querySelector('.studio-preview__canvas');
    if (form.type === 'video') {
      // 랜드스케이프 영상은 항상 16:9 비율을 유지합니다.
      preview.style.minHeight = '';
      if (canvas) canvas.style.minHeight = '';
      return;
    }

    const box = canvas || preview;
    const rect = box.getBoundingClientRect();
    const innerWidth = Math.round(box.clientWidth || rect.width || 0);
    if (!innerWidth) return;
    lastPreviewWidth = innerWidth;

    const baseHeight = rect.width * (16 / 9);
    let requiredHeight = 0;
    const frame = preview.querySelector('.studio-frame');
    if (frame) {
      const children = Array.from(frame.children)
        .filter((child) => !child.classList.contains('screen-fx-canvas'))
        .filter((child) => child.offsetHeight > 0);
      const contentHeight = children.reduce((sum, child) => sum + child.offsetHeight, 0)
        + Math.max(0, children.length - 1) * 18;
      requiredHeight = contentHeight + 68 + 12;
    }

    const nextHeight = requiredHeight > baseHeight + 0.5 ? `${Math.ceil(requiredHeight)}px` : '';
    preview.style.minHeight = '';
    box.style.minHeight = nextHeight;
  }

  function formatPreviewTime(value) {
    const total = Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
    const minutes = Math.floor(total / 60);
    const seconds = total % 60;
    return `${minutes}:${String(seconds).padStart(2, '0')}`;
  }

  function stopPreviewController() {
    if (previewControllerFrame) {
      cancelAnimationFrame(previewControllerFrame);
      previewControllerFrame = 0;
    }
  }

  /** 현재 경과 시간에 맞춰 포트레이트 텍스트 효과 한 프레임을 그립니다. */
  function drawPortraitEffect(elapsed) {
    const state = portraitEffect;
    if (!state) return;
    const { entries, textEl, duration } = state;
    const effect = normalizeEffect(state.effect);
    const perLine = duration / entries.length;
    const frameH = state.frame.clientHeight || 480;

    // 재생 시간에 맞춰 포트레이트 프레임 안의 시간 진행 바를 실시간으로 갱신합니다.
    if (state.timeBarFill) {
      const ratio = duration > 0 ? clamp(elapsed / duration, 0, 1) : 0;
      state.timeBarFill.style.width = `${(ratio * 100).toFixed(2)}%`;
      if (state.timeBarLabel) {
        state.timeBarLabel.textContent = `${formatPreviewTime(elapsed)} / ${formatPreviewTime(duration)}`;
      }
    }

    if (textEl) {
      if (effect === 'marquee') {
        const p = clamp(elapsed / duration, 0, 1);
        const travel = frameH * 0.5;
        textEl.style.transform = `translateY(${((1 - p) * travel - p * travel).toFixed(2)}px)`;
      } else {
        textEl.style.transform = '';
      }
    }

    entries.forEach(({ line, index, fontSize }) => {
      line.style.opacity = '';
      line.style.transform = '';
      line.style.filter = '';
      line.style.textShadow = '';
      line.style.clipPath = '';
      line.style.letterSpacing = '';
      line.style.backgroundPosition = '';

      const chars = Array.from(line.querySelectorAll('.studio-frame__char'));
      chars.forEach((span) => {
        span.style.opacity = '';
        span.style.transform = '';
        span.style.filter = '';
        span.style.marginLeft = '';
        span.style.textShadow = '';
      });

      const t = elapsed - index * perLine;
      if (effect !== 'marquee' && t < 0) {
        line.style.opacity = '0';
        return;
      }

      const progress = (factor) => clamp(t / Math.max(0.001, perLine * factor), 0, 1);
      const e = easeOutCubic(progress(0.72));

      const setLine = (opts = {}) => {
        line.style.opacity = String(clamp(opts.opacity == null ? 1 : opts.opacity, 0, 1));
        line.style.transform = opts.transform || '';
        line.style.filter = opts.filter || '';
        line.style.textShadow = opts.textShadow || '';
        line.style.clipPath = opts.clipPath || '';
        line.style.backgroundPosition = opts.backgroundPosition || '';
      };

      switch (effect) {
        case 'typewriter': {
          const p = progress(0.72);
          setLine({
            opacity: 1,
            clipPath: p >= 1 ? 'none' : `inset(0 ${((1 - p) * 100).toFixed(2)}% 0 0)`,
          });
          break;
        }
        case 'blurIn': {
          setLine({
            opacity: 0.2 + e * 0.8,
            transform: `translateY(${((1 - e) * 6).toFixed(2)}px)`,
            filter: `blur(${((1 - e) * 14).toFixed(2)}px)`,
          });
          break;
        }
        case 'zoomIn': {
          setLine({ opacity: 0.15 + e * 0.85, transform: `scale(${(0.82 + e * 0.18).toFixed(3)})` });
          break;
        }
        case 'slideLeft': {
          setLine({ opacity: 0.2 + e * 0.8, transform: `translateX(${((1 - e) * 12).toFixed(2)}%)` });
          break;
        }
        case 'slideRight': {
          setLine({ opacity: 0.2 + e * 0.8, transform: `translateX(${(-(1 - e) * 12).toFixed(2)}%)` });
          break;
        }
        case 'wave': {
          const wx = Math.sin(elapsed * 1.6 + index * 0.6) * 3;
          const wy = Math.sin(elapsed * 2.4 + index * 0.8) * 5 * (0.4 + e * 0.6);
          setLine({ opacity: 0.35 + e * 0.65, transform: `translate(${wx.toFixed(2)}px, ${wy.toFixed(2)}px)` });
          break;
        }
        case 'glowPulse': {
          const pulse = (Math.sin(elapsed * 2.2 + index * 0.5) + 1) / 2;
          const blur = 14 + pulse * 24;
          const alpha = 0.35 + pulse * 0.45;
          setLine({
            opacity: 0.55 + e * 0.45,
            textShadow: `0 0 ${blur.toFixed(1)}px rgba(244, 222, 170, ${alpha.toFixed(2)})`,
          });
          break;
        }
        case 'shakeIn': {
          const shake = (1 - e) * 6;
          const sx = Math.sin(elapsed * 28 + index * 1.7) * shake;
          const sy = Math.cos(elapsed * 24 + index * 1.3) * shake * 0.4;
          setLine({ opacity: 0.25 + e * 0.75, transform: `translate(${sx.toFixed(2)}px, ${sy.toFixed(2)}px)` });
          break;
        }
        case 'rotateIn': {
          const deg = (1 - e) * (-0.12 + index * 0.01) * (180 / Math.PI);
          setLine({
            opacity: 0.2 + e * 0.8,
            transform: `translateY(${((1 - e) * 14).toFixed(2)}px) rotate(${deg.toFixed(2)}deg) scale(${(0.9 + e * 0.1).toFixed(3)})`,
          });
          break;
        }
        case 'marquee': {
          setLine({ opacity: 1 });
          break;
        }
        case 'letterBloom': {
          const charDelay = Math.min(0.03, (perLine * 0.35) / Math.max(1, chars.length));
          const cd = Math.max(0.08, perLine * 0.45);
          chars.forEach((span, j) => {
            const cr = clamp((t - j * charDelay) / cd, 0, 1);
            const ce = easeOutCubic(cr);
            span.style.opacity = (0.12 + ce * 0.88).toFixed(3);
            span.style.transform = `translateY(${((1 - ce) * 12).toFixed(2)}px) scale(${(0.92 + ce * 0.08).toFixed(3)})`;
          });
          break;
        }
        case 'tracking': {
          const te = easeOutCubic(progress(0.9));
          const gap = -fontSize * 0.28 * (1 - te);
          chars.forEach((span, j) => {
            span.style.opacity = (0.12 + te * 0.88).toFixed(3);
            if (j > 0) span.style.marginLeft = `${gap.toFixed(2)}px`;
          });
          break;
        }
        case 'twinkle': {
          const te = easeOutCubic(progress(0.65));
          chars.forEach((span, j) => {
            const pulse = (Math.sin(elapsed * 3 + j * 0.7 + index * 0.5) + 1) / 2;
            span.style.opacity = ((0.2 + te * 0.8) * (0.7 + pulse * 0.3)).toFixed(3);
            span.style.transform = `translateY(${((1 - te) * 8).toFixed(2)}px)`;
          });
          break;
        }
        case 'mistReveal': {
          const me = easeOutCubic(progress(0.82));
          setLine({
            opacity: 1,
            filter: `blur(${((1 - me) * 6).toFixed(2)}px)`,
            clipPath: me >= 1 ? 'none' : `inset(${((1 - me) * 100).toFixed(2)}% 0 0 0)`,
          });
          break;
        }
        case 'focusIn': {
          const fe = easeOutCubic(progress(0.85));
          setLine({
            opacity: 0.08 + fe * 0.92,
            transform: `scale(${(1.12 - 0.12 * fe).toFixed(3)})`,
            filter: `blur(${((1 - fe) * 14).toFixed(2)}px)`,
          });
          break;
        }
        case 'shimmer': {
          const pos = ((elapsed % 3.6) / 3.6) * 240 - 70;
          setLine({
            opacity: 0.25 + e * 0.75,
            backgroundPosition: `${pos.toFixed(2)}% 0`,
          });
          break;
        }
        case 'inkWash': {
          const ie = easeOutCubic(progress(1));
          setLine({
            opacity: 0.12 + ie * 0.88,
            transform: `scale(${(0.9 + ie * 0.1).toFixed(3)})`,
            filter: `blur(${((1 - ie) * 16).toFixed(2)}px)`,
            textShadow: `0 0 ${((1 - ie) * 40).toFixed(1)}px rgba(226, 210, 173, ${((1 - ie) * 0.65).toFixed(2)})`,
          });
          break;
        }
        case 'breeze': {
          const be = easeOutCubic(progress(0.65));
          const bx = Math.sin(elapsed * 1.1 + index * 0.7) * 10 * be;
          const by = Math.sin(elapsed * 0.8 + index * 0.45) * 4 * be;
          const brot = Math.sin(elapsed * 0.9 + index * 0.5) * 0.008 * be * (180 / Math.PI);
          setLine({
            opacity: 0.3 + be * 0.7,
            transform: `translate(${bx.toFixed(2)}px, ${by.toFixed(2)}px) rotate(${brot.toFixed(2)}deg)`,
          });
          break;
        }
        case 'flicker': {
          const fe = easeOutCubic(progress(0.7));
          const settle = clamp((t - perLine * 0.34) / Math.max(0.001, perLine * 0.2), 0, 1);
          let flick = 1;
          if (settle < 1) {
            const n = Math.sin(elapsed * 41 + index * 2.1) * Math.sin(elapsed * 19 + index * 1.3);
            flick = 0.25 + 0.75 * (n * 0.5 + 0.5);
          }
          const pulse = (Math.sin(elapsed * 2.4 + index * 0.6) + 1) / 2;
          const blur = 12 + pulse * 16;
          const alpha = 0.24 + pulse * 0.26;
          setLine({
            opacity: (0.2 + fe * 0.8) * flick,
            textShadow: `0 0 ${blur.toFixed(1)}px rgba(244, 222, 170, ${alpha.toFixed(2)})`,
          });
          break;
        }
        case 'dropIn': {
          const de = easeOutBack(progress(0.72));
          setLine({
            opacity: 0.15 + clamp(de, 0, 1) * 0.85,
            transform: `translateY(${(-(1 - de) * frameH * 0.14).toFixed(2)}px)`,
          });
          break;
        }
        case 'curtain': {
          const ce = easeOutCubic(progress(0.72));
          setLine({
            opacity: 0.2 + ce * 0.8,
            transform: `scaleX(${(0.05 + ce * 0.95).toFixed(3)})`,
          });
          break;
        }
        case 'fadeUp':
        default: {
          setLine({
            opacity: 0.25 + e * 0.75,
            transform: `translateY(${((1 - e) * 12).toFixed(2)}px)`,
          });
          break;
        }
      }
    });
  }

  function stopPortraitEffect() {
    if (portraitEffect && portraitEffect.textEl) {
      portraitEffect.textEl.style.transform = '';
    }
    if (portraitEffect && portraitEffect.timeBar) {
      portraitEffect.timeBar.remove();
    }
    if (previewEffectFrame) {
      cancelAnimationFrame(previewEffectFrame);
      previewEffectFrame = 0;
    }
    portraitEffect = null;
  }

  function pausePortraitEffect() {
    if (!portraitEffect) return;
    portraitEffect.playing = false;
    if (previewEffectFrame) {
      cancelAnimationFrame(previewEffectFrame);
      previewEffectFrame = 0;
    }
  }

  function resetPortraitEffect() {
    if (!portraitEffect) return;
    portraitEffect.playing = false;
    if (previewEffectFrame) {
      cancelAnimationFrame(previewEffectFrame);
      previewEffectFrame = 0;
    }
    portraitEffect.elapsed = 0;
    drawPortraitEffect(0);
  }

  /** 플레이 버튼을 눌렀을 때만 포트레이트 텍스트 효과를 처음부터 재생합니다. */
  function playPortraitEffect() {
    const state = portraitEffect;
    if (!state || state.playing) return;
    if (state.elapsed >= state.duration - 0.01) state.elapsed = 0;
    state.playing = true;
    state.lastTs = null;
    const step = (now) => {
      const current = portraitEffect;
      if (!current || !current.frame.isConnected || !current.playing) {
        previewEffectFrame = 0;
        return;
      }
      if (current.lastTs === null) current.lastTs = now;
      const delta = Math.min(0.1, (now - current.lastTs) / 1000);
      current.lastTs = now;
      const next = current.elapsed + delta;
      if (next >= current.duration) {
        if (current.loop) {
          current.elapsed = next % current.duration;
        } else {
          current.elapsed = Math.max(0, current.duration - 0.0001);
          current.playing = false;
          drawPortraitEffect(current.elapsed);
          previewEffectFrame = 0;
          pausePreviewMusic();
          return;
        }
      } else {
        current.elapsed = next;
      }
      drawPortraitEffect(current.elapsed);
      previewEffectFrame = requestAnimationFrame(step);
    };
    previewEffectFrame = requestAnimationFrame(step);
  }

  /** 포트레이트 미리보기용 텍스트 효과 상태를 준비합니다. (기본은 정지 상태) */
  function initPortraitEffect(frame, form) {
    stopPortraitEffect();
    const textEl = frame.querySelector('.studio-frame__text');
    if (!textEl) return;
    const entries = Array.from(textEl.querySelectorAll('.studio-frame__line'))
      .filter((line) => !line.classList.contains('is-empty'))
      .map((line, index) => ({
        line,
        index,
        fontSize: parseFloat(window.getComputedStyle(line).fontSize) || 16,
      }));
    if (!entries.length) return;

    const timeBar = document.createElement('div');
    timeBar.className = 'studio-frame__timebar';
    const timeBarLabel = document.createElement('span');
    timeBarLabel.className = 'studio-frame__timebar-label';
    const timeBarTrack = document.createElement('div');
    timeBarTrack.className = 'studio-frame__timebar-track';
    const timeBarFill = document.createElement('div');
    timeBarFill.className = 'studio-frame__timebar-fill';
    timeBarTrack.appendChild(timeBarFill);
    timeBar.append(timeBarLabel, timeBarTrack);
    frame.appendChild(timeBar);

    portraitEffect = {
      frame,
      textEl,
      entries,
      timeBar,
      timeBarLabel,
      timeBarFill,
      effect: normalizeEffect(form.style.effect),
      duration: Math.min(120, Math.max(4, Number(form.style.duration) || 12)),
      elapsed: 0,
      playing: false,
      loop: previewLoop,
      lastTs: null,
    };
    drawPortraitEffect(0);
  }

  /** 미리보기 영상/카드 아래에 재생/일시정지/정지 · 볼륨 · 시간/진행바 · 루프 컨트롤러를 붙입니다. */
  function mountPreviewController(container) {
    stopPreviewController();
    const player = previewPlayer;
    const hasPlayer = Boolean(player && typeof player.play === 'function');
    const hasEffect = Boolean(portraitEffect);
    const canSeek = hasPlayer || hasEffect;

    const bar = document.createElement('div');
    bar.className = 'preview-controller';
    bar.setAttribute('role', 'group');
    bar.setAttribute('aria-label', '미리보기 영상 컨트롤러');

    const progressRow = document.createElement('div');
    progressRow.className = 'preview-controller__progress';
    const timeEl = document.createElement('span');
    timeEl.className = 'preview-controller__time';
    timeEl.textContent = '0:00 / 0:00';
    const seek = document.createElement('input');
    seek.type = 'range';
    seek.className = 'preview-controller__seek';
    seek.min = '0';
    seek.max = '1000';
    seek.step = '1';
    seek.value = '0';
    seek.setAttribute('aria-label', '재생 위치');
    if (!canSeek) {
      seek.disabled = true;
      seek.classList.add('is-disabled');
    }
    progressRow.append(timeEl, seek);

    const controls = document.createElement('div');
    controls.className = 'preview-controller__controls';

    const makeBtn = (label, text, extra = '') => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `preview-controller__btn${extra ? ` ${extra}` : ''}`;
      button.textContent = text;
      button.title = label;
      button.setAttribute('aria-label', label);
      return button;
    };

    const playBtn = makeBtn('재생', '▶');
    const pauseBtn = makeBtn('일시정지', '❚❚');
    const stopBtn = makeBtn('정지', '■');
    const loopBtn = makeBtn('반복 재생', '↻ 루프 OFF', 'preview-controller__loop');
    [playBtn, pauseBtn, stopBtn].forEach((button) => button.setAttribute('aria-pressed', 'false'));

    const volumeWrap = document.createElement('label');
    volumeWrap.className = 'preview-controller__volume';
    const volumeIcon = document.createElement('span');
    volumeIcon.setAttribute('aria-hidden', 'true');
    volumeIcon.textContent = previewVolume <= 0 ? '🔇' : (previewVolume < 0.5 ? '🔉' : '🔊');
    const volume = document.createElement('input');
    volume.type = 'range';
    volume.min = '0';
    volume.max = '100';
    volume.step = '1';
    volume.value = String(Math.round(previewVolume * 100));
    volume.setAttribute('aria-label', '볼륨');
    volumeWrap.append(volumeIcon, volume);

    controls.append(playBtn, pauseBtn, stopBtn, loopBtn, volumeWrap);
    bar.append(progressRow, controls);
    container.appendChild(bar);

    const initialLoop = hasPlayer
      ? Boolean(player.loop)
      : (portraitEffect ? Boolean(portraitEffect.loop) : previewLoop);
    loopBtn.classList.toggle('is-active', initialLoop);
    loopBtn.setAttribute('aria-pressed', String(initialLoop));
    loopBtn.textContent = initialLoop ? '↻ 루프 ON' : '↻ 루프 OFF';

    let seeking = false;
    let wasPlaying = hasPlayer ? Boolean(player.playing) : false;
    let mode = hasPlayer
      ? (player.playing ? 'playing' : ((player.currentTime || 0) > 0 ? 'paused' : 'stopped'))
      : (portraitEffect
        ? (portraitEffect.playing ? 'playing' : 'stopped')
        : ((previewMusic || previewAmbient) ? 'playing' : 'stopped'));

    const syncModeButtons = (isPlaying) => {
      [playBtn, pauseBtn, stopBtn].forEach((button, index) => {
        const state = index === 0 ? 'playing' : (index === 1 ? 'paused' : 'stopped');
        const active = mode === state;
        button.classList.toggle('is-active', active);
        button.setAttribute('aria-pressed', String(active));
      });
      bar.classList.toggle('is-playing', isPlaying);
      bar.dataset.state = mode;
    };

    const update = () => {
      if (!hasPlayer) {
        // 포트레이트 미리보기: 카드 텍스트 효과의 재생 시간에 맞춰 진행 바와 시간을 갱신합니다.
        if (portraitEffect) {
          const duration = portraitEffect.duration || 0;
          const current = Math.min(portraitEffect.elapsed || 0, duration);
          if (!seeking) {
            seek.value = duration ? String(Math.round((current / duration) * 1000)) : '0';
          }
          const ratio = duration ? Number(seek.value) / 1000 : 0;
          seek.style.setProperty('--seek-progress', `${(ratio * 100).toFixed(2)}%`);
          timeEl.textContent = `${formatPreviewTime(current)} / ${formatPreviewTime(duration)}`;

          const isPlaying = Boolean(portraitEffect.playing);
          if (isPlaying) mode = 'playing';
          else if (mode === 'playing') {
            const atEnd = duration > 0 && current >= duration - 0.02;
            mode = atEnd ? 'stopped' : 'paused';
          }
          syncModeButtons(isPlaying);
          return;
        }
        seek.value = '0';
        seek.style.setProperty('--seek-progress', '0%');
        timeEl.textContent = '0:00 / 0:00';
        if (previewMusic && !previewMusic.paused) mode = 'playing';
        else if (previewMusic && previewMusic.paused && mode === 'playing') mode = 'paused';
        syncModeButtons(mode === 'playing');
        return;
      }
      if (!player || player.destroyed) return;
      const duration = player.duration || 0;
      const current = Math.min(player.currentTime || 0, duration);
      if (!seeking) {
        seek.value = duration ? String(Math.round((current / duration) * 1000)) : '0';
      }
      const ratio = duration ? Number(seek.value) / 1000 : 0;
      seek.style.setProperty('--seek-progress', `${(ratio * 100).toFixed(2)}%`);
      timeEl.textContent = `${formatPreviewTime(current)} / ${formatPreviewTime(duration)}`;

      const isPlaying = Boolean(player.playing);
      if (isPlaying) mode = 'playing';
      else if (mode === 'playing') {
        const atEnd = duration > 0 && current >= duration - 0.02;
        mode = atEnd ? 'stopped' : 'paused';
      }
      if (wasPlaying && !isPlaying && mode === 'stopped') pausePreviewMusic();
      wasPlaying = isPlaying;
      syncModeButtons(isPlaying);
    };

    playBtn.addEventListener('click', () => {
      mode = 'playing';
      if (hasPlayer) player.play();
      else if (portraitEffect) playPortraitEffect();
      resumePreviewMusic();
      update();
    });

    pauseBtn.addEventListener('click', () => {
      mode = 'paused';
      if (hasPlayer) player.pause();
      else if (portraitEffect) pausePortraitEffect();
      pausePreviewMusic();
      update();
    });

    stopBtn.addEventListener('click', () => {
      mode = 'stopped';
      if (hasPlayer) {
        player.pause();
        player.seek(0);
      } else if (portraitEffect) {
        resetPortraitEffect();
      }
      pausePreviewMusic();
      if (previewMusic) {
        try { previewMusic.currentTime = 0; } catch { /* noop */ }
      }
      update();
    });

    loopBtn.addEventListener('click', () => {
      const next = !previewLoop;
      previewLoop = next;
      if (hasPlayer) player.setLoop(next);
      else if (portraitEffect) portraitEffect.loop = next;
      if (previewMusic) previewMusic.loop = next;
      loopBtn.classList.toggle('is-active', next);
      loopBtn.setAttribute('aria-pressed', String(next));
      loopBtn.textContent = next ? '↻ 루프 ON' : '↻ 루프 OFF';
    });

    seek.addEventListener('input', () => {
      const ratio = Number(seek.value) / 1000;
      if (hasPlayer) {
        const duration = player.duration || 0;
        player.seek(ratio * duration);
      } else if (portraitEffect) {
        const duration = portraitEffect.duration || 0;
        if (!duration) return;
        portraitEffect.elapsed = ratio * duration;
        portraitEffect.lastTs = null;
        drawPortraitEffect(portraitEffect.elapsed);
        if (previewMusic && Number.isFinite(previewMusic.duration) && previewMusic.duration > 0) {
          try { previewMusic.currentTime = ratio * previewMusic.duration; } catch { /* noop */ }
        }
      } else {
        return;
      }
      update();
    });
    seek.addEventListener('pointerdown', () => { seeking = true; });
    ['pointerup', 'pointercancel', 'change'].forEach((type) => {
      seek.addEventListener(type, () => { seeking = false; });
    });

    volume.addEventListener('input', () => {
      previewVolume = Math.min(1, Math.max(0, Number(volume.value) / 100));
      if (previewMusic) previewMusic.volume = previewVolume;
      volumeIcon.textContent = previewVolume <= 0 ? '🔇' : (previewVolume < 0.5 ? '🔉' : '🔊');
    });

    const tickController = () => {
      if (!bar.isConnected || (hasPlayer && (!player || player.destroyed))) {
        previewControllerFrame = 0;
        return;
      }
      update();
      previewControllerFrame = requestAnimationFrame(tickController);
    };
    update();
    previewControllerFrame = requestAnimationFrame(tickController);
  }

  function renderPreview() {
    if (!isUnlocked()) return;
    const form = readForm();
    syncVideoGate();
    // 발행 설정(배경음악 포함)이 바뀌면 이미 만든 MP4는 다시 만들어야 합니다.
    if (generatedVideo && JSON.stringify(form) !== JSON.stringify(generatedVideo.form)) {
      invalidateGeneratedVideo();
    }

    // 제목·지은이·본문만 바뀐 경우에는 영상 플레이어를 다시 만들지 않고 내용만 갱신합니다.
    if (
      previewPlayer && typeof previewPlayer.setContent === 'function'
      && renderedPreviewForm && renderedPreviewForm.type === 'video' && form.type === 'video'
      && JSON.stringify(renderedPreviewForm.style) === JSON.stringify(form.style)
    ) {
      renderedPreviewForm = form;
      previewPlayer.setContent({ title: form.title, author: form.author, body: form.body });
      return;
    }

    stopPreviewController();
    stopPortraitEffect();
    if (previewScreenFx) { previewScreenFx.destroy(); previewScreenFx = null; }
    if (previewPlayer) { previewPlayer.destroy(); previewPlayer = null; }
    preview.replaceChildren();
    renderedPreviewForm = form;
    preview.classList.toggle('is-portrait', form.type !== 'video');
    preview.classList.toggle('is-landscape', form.type === 'video');
    publishMeta.textContent = form.type === 'video' ? '영상으로 발행' : '카드로 발행';

    if (form.type === 'video') {
      const canvas = document.createElement('div');
      canvas.className = 'studio-preview__canvas';
      const stage = document.createElement('div');
      stage.className = 'studio-preview__stage';
      canvas.appendChild(stage);
      preview.appendChild(canvas);
      sizePreview(form);
      previewPlayer = createPlayer(stage, form, { muted: false, loop: previewLoop, author: form.author });
      // 미리보기 영상은 소리를 기본으로 켜고, 반복 재생은 기본으로 끈 뒤 한 번만 재생합니다.
      previewPlayer.setLoop(previewLoop);
      mountPreviewController(preview);
      return;
    }

    const canvas = document.createElement('div');
    canvas.className = 'studio-preview__canvas';
    const frame = document.createElement('div');
    const previewEffect = normalizeEffect(form.style.effect);
    const previewAlign = normalizeAlign(form.style.align);
    frame.className = `studio-frame font-${form.style.font} align-${previewAlign} border-${form.style.border} effect-${previewEffect}`;
    if (form.style.background) {
      const background = form.style.background;
      if (isCustomBackground(background)) {
        resolveBackgroundThumb(background).then((url) => {
          if (url && frame.isConnected) frame.style.setProperty('--frame-bg', backgroundCssUrl(url));
        }).catch(() => { /* 배경을 읽지 못하면 기본 배경을 유지합니다. */ });
      } else {
        frame.style.setProperty('--frame-bg', backgroundCssUrl(background));
      }
    }
    if (form.style.titleSize) frame.style.setProperty('--frame-title-size', `${form.style.titleSize}px`);
    if (form.style.authorSize) frame.style.setProperty('--frame-author-size', `${form.style.authorSize}px`);
    if (form.style.bodySize) frame.style.setProperty('--frame-body-size', `${form.style.bodySize}px`);
    const heading = document.createElement('p');
    heading.className = 'studio-frame__title';
    heading.textContent = form.title;
    const poem = document.createElement('p');
    poem.className = 'studio-frame__text';
    // 줄 단위로 나누어 22가지 텍스트 효과를 적용합니다.
    const charEffect = CHAR_EFFECTS.has(previewEffect);
    String(form.body || '시를 입력해 주세요.').split(/\r?\n/).forEach((rawLine) => {
      const line = document.createElement('span');
      line.className = `studio-frame__line${rawLine.trim() ? '' : ' is-empty'}`;
      if (charEffect && rawLine.trim()) {
        // 글자 단위 효과는 글자마다 span을 두어 위치·투명도를 따로 움직입니다.
        Array.from(rawLine).forEach((ch) => {
          const charSpan = document.createElement('span');
          charSpan.className = 'studio-frame__char';
          charSpan.textContent = ch;
          line.appendChild(charSpan);
        });
      } else {
        line.textContent = rawLine || '\u00a0';
      }
      poem.appendChild(line);
    });
    frame.append(heading);
    if (form.author) {
      const author = document.createElement('p');
      author.className = 'studio-frame__author';
      author.textContent = `지은이 · ${form.author}`;
      frame.appendChild(author);
    }
    frame.appendChild(poem);
    canvas.appendChild(frame);
    preview.appendChild(canvas);
    sizePreview(form);
    initPortraitEffect(frame, form);
    previewScreenFx = mountScreenFx(frame, form.style);
    mountPreviewController(preview);
  }

  function schedulePreview() {
    syncBackgroundThumbs();
    syncMusicLabel();
    clearTimeout(previewTimer);
    previewTimer = setTimeout(renderPreview, 180);
  }

  /**
   * 원고(정리본)가 바뀌면 화면에 보이는 ‘발행할 시 본문’ 칸을 즉시 갱신해
   * 미리보기와 영상에 실시간으로 반영되게 합니다.
   */
  function syncBody(text) {
    if (!bodyInput) return;
    const next = String(text || '');
    if (bodyInput.value === next) return;
    bodyInput.value = next;
    autoSetDurationFromBody();
    syncBodyStats();
    schedulePreview();
  }

  /**
   * 정리된 시의 제목을 제목 칸에 제안합니다. 사용자가 직접 고친 제목은 덮어쓰지 않습니다.
   */
  function suggestTitle(title) {
    const next = String(title || '').trim();
    if (!next) return;
    const current = titleInput.value.trim();
    if (!current || current === suggestedTitle) titleInput.value = next;
    suggestedTitle = next;
    schedulePreview();
  }

  unlockForm.addEventListener('submit', (event) => {
    event.preventDefault();
    if (tryUnlock(passcode.value)) {
      passcode.value = '';
      syncLock();
      toast('스튜디오를 열었습니다.');
    } else {
      toast('비밀번호가 올바르지 않습니다.', true);
      lockPanel.classList.remove('is-shaking');
      void lockPanel.offsetWidth;
      lockPanel.classList.add('is-shaking');
    }
  });

  lockBtn.addEventListener('click', () => {
    lock();
    syncLock();
    toast('스튜디오를 잠갔습니다.');
  });

  typeButtons.forEach((button) => {
    button.addEventListener('click', () => {
      typeButtons.forEach((other) => other.classList.toggle('is-active', other === button));
      renderPreview();
    });
  });

  alignButtonList.forEach((button) => {
    button.addEventListener('click', () => {
      setAlign(button.dataset.align);
      schedulePreview();
    });
  });

  [
    titleInput, authorInput, bodyInput, dateInput, placeInput, quoteInput, keywordsInput,
    fontSelect, titleSizeSelect, authorSizeSelect, bodySizeSelect,
    borderSelect, effectSelect, durationInput,
    backgroundInput, musicSelect, musicInput,
    particleSelect, particleCountInput, particleDirectionSelect, particleSpeedInput,
  ].filter(Boolean).forEach((control) => {
    control.addEventListener('input', schedulePreview);
    control.addEventListener('change', schedulePreview);
  });
  [particleCountInput, particleSpeedInput].filter(Boolean).forEach((control) => {
    control.addEventListener('input', syncParticleLabels);
    control.addEventListener('change', syncParticleLabels);
  });
  syncParticleLabels();

  if (durationFasterBtn && durationInput) durationFasterBtn.addEventListener('click', () => {
    setDurationValue((Number(durationInput.value) || 12) - 0.1);
    schedulePreview();
  });
  if (durationSlowerBtn && durationInput) durationSlowerBtn.addEventListener('click', () => {
    setDurationValue((Number(durationInput.value) || 12) + 0.1);
    schedulePreview();
  });
  if (durationInput) {
    durationInput.addEventListener('input', syncDurationTotal);
    durationInput.addEventListener('change', () => { setDurationValue(durationInput.value); schedulePreview(); });
  }
  if (bodyInput) {
    bodyInput.addEventListener('input', () => { autoSetDurationFromBody(); syncBodyStats(); schedulePreview(); });
  }
  [musicSelect, musicInput].filter(Boolean).forEach((control) => {
    control.addEventListener('input', syncMusicLabel);
    control.addEventListener('change', syncMusicLabel);
  });

  if (genreToggle && genrePanel && genreDropdown) {
    genreToggle.addEventListener('click', () => setGenrePanel(genrePanel.hidden));
    if (genreOptions) {
      genreOptions.addEventListener('change', (event) => {
        if (!event.target.matches || !event.target.matches('input[type="checkbox"]')) return;
        updateGenreSummary();
        schedulePreview();
      });
    }
    if (genreAddBtn) genreAddBtn.addEventListener('click', addCustomGenre);
    if (genreCustomInput) {
      genreCustomInput.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter') return;
        event.preventDefault();
        addCustomGenre();
      });
    }
    document.addEventListener('click', (event) => {
      if (genrePanel.hidden || genreDropdown.contains(event.target)) return;
      setGenrePanel(false);
    });
    document.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || genrePanel.hidden) return;
      setGenrePanel(false);
      genreToggle.focus();
    });
  }

  backgroundSelect.addEventListener('change', () => {
    backgroundInput.value = '';
    const first = backgroundSlots(selectedFolder()).find(Boolean);
    selectedThumbValue = first ? first.value : '';
    renderBackgroundThumbs();
    renderPreview();
  });

  backgroundInput.addEventListener('input', () => {
    if (!backgroundInput.value.trim()) return;
    syncBackgroundThumbs();
  });

  if (backgroundUploadBtn) {
    backgroundUploadBtn.addEventListener('click', () => {
      openBackgroundFilePicker(selectedFolder());
    });
  }

  if (backgroundClearBtn) {
    backgroundClearBtn.addEventListener('click', () => {
      clearCustomBackgrounds();
    });
  }

  if (backgroundFileInput) {
    backgroundFileInput.addEventListener('change', () => {
      const file = backgroundFileInput.files && backgroundFileInput.files[0];
      if (file) handleBackgroundFile(file);
      backgroundFileInput.value = '';
    });
  }

  /** 기기에서 고른 음악 파일을 저장하고 프리셋 목록에 추가한 뒤 바로 선택합니다. */
  async function handleMusicFile(file) {
    if (!file || audioUploadInProgress) return;
    audioUploadInProgress = true;
    try {
      const record = await saveAudioFile(file);
      const entry = {
        id: record.id,
        name: record.name || file.name || '업로드한 음악',
        mime: record.mime || file.type || '',
        size: record.size || file.size || 0,
        savedAt: record.savedAt || new Date().toISOString(),
      };
      customAudio = [entry, ...customAudio.filter((item) => item.id !== entry.id)];
      saveCustomAudio();
      rebuildMusicOptions();
      musicInput.value = '';
      musicSelect.value = makeAudioValue(entry.id);
      syncMusicLabel();
      renderPreview();
      playPreviewMusic(makeAudioValue(entry.id));
      toast(`배경 음악 ‘${entry.name}’을(를) 추가했습니다.`);
    } catch (error) {
      toast(error && error.message ? error.message : '음악 파일을 업로드하지 못했습니다.', true);
    } finally {
      audioUploadInProgress = false;
      if (musicFileInput) musicFileInput.value = '';
    }
  }

  if (musicUploadBtn) {
    musicUploadBtn.addEventListener('click', () => {
      if (!musicFileInput) return;
      musicFileInput.value = '';
      musicFileInput.click();
    });
  }

  if (musicFileInput) {
    musicFileInput.addEventListener('change', () => {
      const file = musicFileInput.files && musicFileInput.files[0];
      if (file) handleMusicFile(file);
    });
  }

  // 프리셋에서 음악을 고르면 직접 입력한 URL보다 우선 적용하고 미리보기에서 즉시 재생합니다.
  musicSelect.addEventListener('change', () => {
    musicInput.value = '';
    syncMusicLabel();
    playPreviewMusic(musicSelect.value);
  });

  musicInput.addEventListener('change', () => {
    playPreviewMusic(musicInput.value.trim() || musicSelect.value);
  });

  /** 입력한 제목·본문·URL을 모두 비우고 선택 항목들을 기본값으로 되돌립니다. */
  function resetCompose() {
    haltPreviewMusic();
    if (typeof onNewWrite === 'function') onNewWrite();

    titleInput.value = '';
    authorInput.value = loadSavedAuthor();
    if (bodyInput) bodyInput.value = '';
    if (dateInput) dateInput.value = '';
    if (placeInput) placeInput.value = '';
    if (quoteInput) quoteInput.value = '';
    if (keywordsInput) keywordsInput.value = '';
    if (genreCustomInput) genreCustomInput.value = '';
    setGenres([]);
    setGenrePanel(false);
    suggestedTitle = '';

    backgroundInput.value = '';
    musicInput.value = '';
    fontSelect.value = DEFAULT_STYLE.font;
    setAlign(DEFAULT_STYLE.align);
    titleSizeSelect.value = '';
    authorSizeSelect.value = '';
    bodySizeSelect.value = '';
    borderSelect.value = DEFAULT_STYLE.border;
    effectSelect.value = DEFAULT_STYLE.effect;
    autoSetDurationFromBody();
    if (particleSelect) particleSelect.value = DEFAULT_STYLE.particle;
    if (particleCountInput) particleCountInput.value = String(DEFAULT_STYLE.particleCount);
    if (particleDirectionSelect) particleDirectionSelect.value = DEFAULT_STYLE.particleDirection;
    if (particleSpeedInput) particleSpeedInput.value = String(DEFAULT_STYLE.particleSpeed);
    syncParticleLabels();
    musicSelect.value = '';
    syncMusicLabel();
    typeButtons.forEach((button) => {
      button.classList.toggle('is-active', button.dataset.publishType === 'video');
    });

    backgroundSelect.value = DEFAULT_BG_FOLDER_ID;
    delete backgroundOrders[DEFAULT_BG_FOLDER_ID];
    saveBackgroundOrders();
    restoreBackgrounds(DEFAULT_BG_FOLDER_ID, DEFAULT_BG_FOLDER.images.map((image) => image.value));
    const first = backgroundSlots(DEFAULT_BG_FOLDER).find(Boolean);
    selectedThumbValue = first ? first.value : '';

    renderBackgroundThumbs();
    syncBodyStats();
    renderPreview();
  }

  if (newWriteBtn) newWriteBtn.addEventListener('click', () => {
    resetCompose();
    toast('입력한 내용을 지우고 기본 설정으로 되돌렸습니다.');
  });

  authorSaveBtn.addEventListener('click', () => {
    const name = authorInput.value.trim();
    if (!saveAuthor(name)) { toast('작가 이름을 저장할 수 없습니다.', true); return; }
    renderPreview();
    toast(name ? `작가 이름 ‘${name}’을(를) 저장했습니다.` : '기본 작가 이름을 비웠습니다.');
  });

  draftBtn.addEventListener('click', () => {
    if (saveDraft(readForm())) toast('초안을 이 브라우저에 저장했습니다.');
    else toast('초안을 저장할 수 없습니다.', true);
  });

  // 발행 설정이 바뀌면 이미 만든 MP4는 더 이상 발행할 수 없습니다.
  if (body && typeof body.addEventListener === 'function') {
    body.addEventListener('input', () => invalidateGeneratedVideo());
    body.addEventListener('change', () => invalidateGeneratedVideo());
  }

  if (createVideoBtn) createVideoBtn.addEventListener('click', async () => {
    if (makingVideo) return;
    const form = readForm();
    if (!form.body.trim()) { toast('영상을 만들 시를 먼저 입력해 주세요.', true); return; }
    if (!pickMp4Mime()) {
      toast('이 브라우저는 MP4 영상 생성을 지원하지 않습니다. 최신 Chrome 또는 Safari에서 열어 주세요.', true);
      return;
    }

    makingVideo = true;
    invalidateGeneratedVideo();
    setVideoStatus('MP4 영상을 만들고 있습니다… 잠시 기다려 주세요 (0%).');

    try {
      const result = await renderPoemMp4(form, {
        onProgress: (ratio) => setVideoStatus(`MP4 영상을 만들고 있습니다… ${Math.round(ratio * 100)}%`),
      });
      const mediaId = makeItemId();
      const name = `${safeName(form.title) || 'video'}-${mediaId.slice(-6)}.mp4`;
      const shareSrc = `./media/videos/${name}`;
      const file = new File([result.blob], name, { type: 'video/mp4' });
      await saveVideoFile(file, { id: mediaId, name, mime: 'video/mp4' });

      generatedVideo = {
        form,
        file,
        media: {
          id: mediaId,
          src: shareSrc,
          name,
          mime: 'video/mp4',
          size: file.size,
          duration: result.duration,
          width: result.width,
          height: result.height,
          hasAudio: Boolean(result.hasAudio),
          musicEmbedded: Boolean(result.hasAudio),
          thumbnail: result.thumbnail,
          savedAt: new Date().toISOString(),
        },
      };
      // 공유(A): 배포용 MP4를 내려받아 media/videos/에 넣고 poems.json을 함께 배포합니다.
      downloadBlob(file, name);
      makingVideo = false;
      syncVideoGate();
      const audioNote = result.hasAudio ? '배경음악 포함 · ' : '';
      setVideoStatus(`MP4 생성 완료 (${formatBytes(file.size)}). ${name} 파일이 다운로드되었습니다. media/videos/ 폴더에 넣고 poems.json을 함께 배포하면 다른 사용자도 볼 수 있습니다.`);
      toast('MP4 영상을 만들었습니다. 다운로드된 MP4를 media/videos/에 넣고, 발행 후 poems.json을 배포하면 다른 사용자도 볼 수 있습니다.');
    } catch (error) {
      makingVideo = false;
      syncVideoGate();
      setVideoStatus('영상을 만들지 못했습니다. 설정을 확인하고 다시 시도해 주세요.');
      toast(error.message || 'MP4 영상을 만들지 못했습니다.', true);
    }
  });

  publishBtn.addEventListener('click', () => {
    const form = readForm();
    if (!form.body.trim()) { toast('발행할 시를 입력해 주세요.', true); return; }

    // 작품 형태 선택(포트레이트/랜드스케이프)을 먼저 확인해 알맞은 섹션에 발행합니다.
    const isLandscapeVideo = form.type === 'video';
    if (isLandscapeVideo && !generatedVideo) {
      toast('먼저 ‘영상 만들기’로 MP4 영상을 만들어 주세요.', true);
      return;
    }
    const item = {
      ...form,
      id: makeItemId(),
      createdAt: new Date().toISOString(),
      ...(isLandscapeVideo && generatedVideo ? { media: generatedVideo.media } : {}),
    };
    const next = [...getCatalog(), item];
    publishCatalog(next);
    if (item.media && !saveUploads([item, ...loadUploads()])) {
      toast('MP4 영상 목록을 저장하지 못했습니다.', true);
      return;
    }
    onPublished(next);

    const section = document.getElementById(isLandscapeVideo ? 'landscape' : 'gallery');
    if (section) section.scrollIntoView({ behavior: 'smooth', block: 'start' });
    toast(isLandscapeVideo
      ? 'MP4 영상을 발행했습니다. 작품을 열면 공유 · 다운로드할 수 있습니다.'
      : '시 카드 섹션에 포트레이트를 발행했습니다.\n다운로드 버튼으로 poems.json 파일을 내려받을 수 있습니다.');
  });

  if (downloadBtn) downloadBtn.addEventListener('click', () => {
    if (generatedVideo) {
      downloadBlob(generatedVideo.file, generatedVideo.file.name);
      toast('MP4 영상을 다운로드했습니다.');
      return;
    }
    downloadCatalog(getCatalog());
    toast('poems.json을 다운로드했습니다.\n이 파일을 사이트에 넣으면 방문자에게 공개됩니다.');
  });

  if (downloadCatalogBtn) downloadCatalogBtn.addEventListener('click', () => {
    downloadCatalog(getCatalog());
    toast('poems.json을 다운로드했습니다.\n이 파일을 사이트에 넣으면 방문자에게 공개됩니다.');
  });

  if (shareVideoBtn) shareVideoBtn.addEventListener('click', async () => {
    if (!generatedVideo) return;
    try {
      const result = await shareVideo({ title: generatedVideo.form.title, media: generatedVideo.media });
      toast(result === 'shared' ? '공유 창을 열었습니다.' : '파일 공유를 지원하지 않아 MP4를 다운로드했습니다.');
    } catch (error) {
      if (error && error.name === 'AbortError') return;
      toast(error.message || '영상을 공유하지 못했습니다.', true);
    }
  });

  resetBtn.addEventListener('click', () => {
    if (!window.confirm('로컬 발행본을 지우고 샘플 목록으로 되돌릴까요?')) return;
    resetLocalCatalog();
    onReset();
    toast('샘플 목록으로 되돌렸습니다.');
  });

  if (typeof ResizeObserver !== 'undefined') {
    const observer = new ResizeObserver(() => {
      if (!renderedPreviewForm) return;
      const width = Math.round(preview.clientWidth);
      if (!width || width === lastPreviewWidth) return;
      sizePreview(renderedPreviewForm);
    });
    observer.observe(preview);
  }

  // 웹폰트가 늦게 적용되면 줄바꿈 높이가 달라지므로 다시 계산합니다.
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      if (renderedPreviewForm) sizePreview(renderedPreviewForm);
    });
  }

  renderBackgroundThumbs();
  applyForm(loadDraft());
  syncVideoGate();
  syncLock();

  return {
    syncLock,
    schedulePreview,
    suggestTitle,
    syncBody,
    renderPreview,
  };
}
