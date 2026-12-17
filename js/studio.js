/* 숨김 스튜디오 — 잠금 해제, 발행 설정, 실시간 미리보기, 로컬 발행 */

import { createPlayer } from './player.js';
import { isUnlocked, tryUnlock, lock } from './auth.js';
import {
  publishCatalog, makeItemId, loadDraft, saveDraft, resetLocalCatalog,
  loadSavedAuthor, saveAuthor, DEFAULT_STYLE,
} from './data.js';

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
  makeBackgroundFolder('root', '기본 (images)', '', [
    'wolf-avatar2.jpeg', 'wolf-avatar3.jpeg', 'wondrous.webp',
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
  makeBackgroundFolder('waterfalls', 'waterfalls', 'waterfalls', [
    'falls1.jpg', 'falls2.jpg', 'falls3.jpg',
    'falls4.jpg', 'falls5.jpg', 'falls6.jpg',
  ]),
  {
    id: 'online',
    label: '온라인 프리셋',
    images: [
      { value: 'https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=1400&q=80', label: '별빛 산야' },
      { value: 'https://images.unsplash.com/photo-1470252649378-9c29740c9fa8?auto=format&fit=crop&w=1400&q=80', label: '저녁 노을' },
      { value: 'https://images.unsplash.com/photo-1441974231531-c6227db76b6e?auto=format&fit=crop&w=1400&q=80', label: '숲' },
      { value: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1400&q=80', label: '호수' },
      { value: 'https://images.unsplash.com/photo-1519501025264-65ba15a82390?auto=format&fit=crop&w=1400&q=80', label: '밤 도시' },
    ].map((image) => ({ ...image, thumb: image.value })),
  },
];

const BG_FOLDER_OPTIONS = BG_LIBRARY.map(({ id, label }) => ({ value: id, label }));
const BG_SLOT_COUNT = 12;
const BG_ORDER_KEY = 'yeobaek.studio.bgslots.v1';

const MUSIC_PRESETS = [
  { value: '', label: '음악 없음' },
  { value: 'ambient:night', label: '별빛 (브라우저 합성)' },
  { value: 'ambient:wave', label: '물결 (브라우저 합성)' },
];

function fillSelect(select, presets) {
  select.replaceChildren();
  presets.forEach(({ value, label }) => {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = label;
    select.appendChild(option);
  });
}

export function initStudio({ elements, toast, getCatalog, getBody, onPublished, onReset }) {
  const {
    lockPanel, body, status, unlockForm, passcode, lockBtn,
    titleInput, authorInput, authorSaveBtn,
    backgroundSelect, backgroundInput, backgroundThumbs, musicSelect, musicInput,
    fontSelect, titleSizeSelect, authorSizeSelect, bodySizeSelect,
    borderSelect, effectSelect, durationInput, typeButtons,
    preview, publishMeta, draftBtn, publishBtn, resetBtn,
  } = elements;

  let previewPlayer = null;
  let previewTimer = null;
  let suggestedTitle = '';
  let draggingSlot = null;
  let suppressThumbClick = false;
  let selectedThumbValue = '';
  let backgroundOrders = loadBackgroundOrders();
  let renderedPreviewForm = null;
  let lastPreviewWidth = 0;

  fillSelect(backgroundSelect, BG_FOLDER_OPTIONS);
  fillSelect(musicSelect, MUSIC_PRESETS);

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

  function backgroundSlots(folder) {
    const byValue = new Map(folder.images.map((image) => [image.value, image]));
    const saved = Array.isArray(backgroundOrders[folder.id]) ? backgroundOrders[folder.id] : [];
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
    folder.images.forEach((image) => {
      if (used.has(image.value)) return;
      const emptyIndex = slots.findIndex((slot) => !slot);
      if (emptyIndex !== -1) {
        slots[emptyIndex] = image;
        used.add(image.value);
      }
    });

    return slots;
  }

  function selectedFolder() {
    return BG_LIBRARY.find((folder) => folder.id === backgroundSelect.value) || BG_LIBRARY[0];
  }

  function folderForBackground(value) {
    const target = String(value || '').trim();
    if (!target) return null;
    return BG_LIBRARY.find((folder) => folder.images.some((image) => image.value === target)) || null;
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
  }

  function renderBackgroundThumbs() {
    if (!backgroundThumbs) return;
    const folder = selectedFolder();
    const slots = backgroundSlots(folder);
    backgroundThumbs.replaceChildren();

    slots.forEach((image, index) => {
      const slot = document.createElement(image ? 'button' : 'div');
      slot.className = `compose-bg-thumb${image ? '' : ' compose-bg-thumb--empty'}`;
      slot.dataset.slot = String(index);

      if (image) {
        slot.type = 'button';
        slot.draggable = true;
        slot.dataset.bg = image.value;
        slot.title = image.label;
        slot.setAttribute('aria-label', `배경 그림: ${image.label}`);

        const thumbnail = document.createElement('img');
        thumbnail.src = image.thumb;
        thumbnail.alt = '';
        thumbnail.loading = 'lazy';
        thumbnail.decoding = 'async';
        thumbnail.draggable = false;
        slot.appendChild(thumbnail);

        slot.addEventListener('click', () => {
          if (suppressThumbClick) return;
          selectedThumbValue = image.value;
          backgroundInput.value = '';
          syncBackgroundThumbs();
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
        slot.setAttribute('aria-label', '빈 썸네일');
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
  }

  function syncLock() {
    const unlocked = isUnlocked();
    lockPanel.hidden = unlocked;
    body.hidden = !unlocked;
    status.textContent = unlocked ? '열림' : '잠김';
    status.classList.toggle('is-open', unlocked);
    if (unlocked) {
      renderPreview();
      return;
    }
    // 잠그면 숨은 미리보기 영상이 계속 돌지 않도록 정리합니다.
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

  function readForm() {
    const manualBackground = backgroundInput.value.trim();
    const sequence = orderedBackgrounds();
    const backgrounds = manualBackground ? [manualBackground] : sequence;
    const selectedBackground = manualBackground || selectedThumbValue || backgrounds[0] || '';
    const selectedMusic = musicInput.value.trim() || musicSelect.value;
    const style = {
      font: fontSelect.value || DEFAULT_STYLE.font,
      background: selectedBackground,
      backgrounds,
      music: selectedMusic,
      border: borderSelect.value || DEFAULT_STYLE.border,
      effect: effectSelect.value || DEFAULT_STYLE.effect,
      duration: Math.min(60, Math.max(4, Number(durationInput.value) || 12)),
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
      body: currentBody(),
      type: selectedType(),
      style,
    };
  }

  function applyForm(form) {
    titleInput.value = form.title || '';
    authorInput.value = form.author || loadSavedAuthor();
    const background = form.style?.background || '';
    const savedBackgrounds = Array.isArray(form.style?.backgrounds)
      ? form.style.backgrounds.map(String).filter(Boolean)
      : [];
    const folder = folderForBackground(background) || folderForBackground(savedBackgrounds[0]);
    if (folder && savedBackgrounds.length) {
      const slots = new Array(BG_SLOT_COUNT).fill('');
      let cursor = 0;
      savedBackgrounds.forEach((value) => {
        if (cursor < BG_SLOT_COUNT && folder.images.some((image) => image.value === value)) {
          slots[cursor] = value;
          cursor += 1;
        }
      });
      backgroundOrders[folder.id] = slots;
      saveBackgroundOrders();
    }
    if (folder) {
      backgroundInput.value = '';
      selectedThumbValue = background;
    } else {
      backgroundInput.value = background;
      selectedThumbValue = '';
    }
    backgroundSelect.value = folder ? folder.id : BG_LIBRARY[0].id;
    renderBackgroundThumbs();
    musicSelect.value = MUSIC_PRESETS.some((preset) => preset.value === form.style?.music) ? form.style.music : '';
    musicInput.value = MUSIC_PRESETS.some((preset) => preset.value === form.style?.music) ? '' : (form.style?.music || '');
    fontSelect.value = form.style?.font || DEFAULT_STYLE.font;
    titleSizeSelect.value = form.style?.titleSize ? String(form.style.titleSize) : '';
    authorSizeSelect.value = form.style?.authorSize ? String(form.style.authorSize) : '';
    bodySizeSelect.value = form.style?.bodySize ? String(form.style.bodySize) : '';
    borderSelect.value = form.style?.border || DEFAULT_STYLE.border;
    effectSelect.value = form.style?.effect || DEFAULT_STYLE.effect;
    durationInput.value = form.style?.duration || DEFAULT_STYLE.duration;
    typeButtons.forEach((button) => button.classList.toggle('is-active', button.dataset.publishType === form.type));
    syncBackgroundThumbs();
  }

  function previewFontSize(value, fallback) {
    const size = Number(value);
    return Number.isFinite(size) && size > 0 ? Math.min(120, Math.max(8, size)) : fallback;
  }

  /**
   * 기본 비율(카드 9:16 / 영상 16:9)을 유지하되, 시 본문이 넘칠 때만 세로 길이를 늘립니다.
   * 영상 높이는 player.js가 제목·지은이·본문을 그리는 위치를 그대로 계산해 겹침을 막습니다.
   */
  function sizePreview(form) {
    if (!preview) return;
    const rect = preview.getBoundingClientRect();
    const innerWidth = Math.round(preview.clientWidth || rect.width || 0);
    if (!innerWidth) return;
    lastPreviewWidth = innerWidth;

    const isVideo = form.type === 'video';
    const baseHeight = rect.width * (isVideo ? 9 / 16 : 16 / 9);
    let requiredHeight = 0;

    if (isVideo) {
      const style = form.style || {};
      const titleSize = previewFontSize(style.titleSize, Math.max(15, Math.round(innerWidth * 0.032)));
      const authorSize = previewFontSize(style.authorSize, Math.max(10, Math.round(innerWidth * 0.019)));
      const bodySize = previewFontSize(style.bodySize, clampNumber(Math.round(innerWidth * 0.033), 15, 30));
      const lineHeight = bodySize * 1.85;
      const lines = String(form.body || '').split(/\r?\n/).filter((line) => line.trim()).length;
      const bodyHeight = Math.max(1, lines) * lineHeight;
      const headerBottom = form.author
        ? titleSize * 1.35 + authorSize / 2
        : titleSize / 2;
      const margin = 10;
      // 제목이 화면 높이의 12%에 붙는 경우까지 포함해 본문 첫 줄과 겹치지 않는 높이입니다.
      const titleTopLimit = 42;
      requiredHeight = Math.max(
        bodyHeight + margin * 2,
        bodyHeight + (titleTopLimit + headerBottom + margin) * 2,
        (bodyHeight / 2 + headerBottom + margin) / 0.38,
      ) + 2; // 미리보기 영역의 상하 테두리
    } else {
      const frame = preview.querySelector('.studio-frame');
      if (frame) {
        const children = Array.from(frame.children).filter((child) => child.offsetHeight > 0);
        const contentHeight = children.reduce((sum, child) => sum + child.offsetHeight, 0)
          + Math.max(0, children.length - 1) * 18;
        requiredHeight = contentHeight + 68 + 12;
      }
    }

    preview.style.minHeight = requiredHeight > baseHeight + 0.5 ? `${Math.ceil(requiredHeight)}px` : '';
  }

  function clampNumber(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function renderPreview() {
    if (!isUnlocked()) return;
    const form = readForm();
    if (previewPlayer) { previewPlayer.destroy(); previewPlayer = null; }
    preview.replaceChildren();
    renderedPreviewForm = form;
    preview.classList.toggle('is-portrait', form.type !== 'video');
    preview.classList.toggle('is-landscape', form.type === 'video');
    publishMeta.textContent = form.type === 'video' ? '영상으로 발행' : '카드로 발행';

    if (form.type === 'video') {
      sizePreview(form);
      const frame = document.createElement('div');
      frame.className = 'studio-preview__video';
      preview.appendChild(frame);
      previewPlayer = createPlayer(frame, form, { muted: true, author: form.author });
      previewPlayer.play();
      return;
    }

    const frame = document.createElement('div');
    frame.className = `studio-frame font-${form.style.font} border-${form.style.border}`;
    if (form.style.background) {
      frame.style.setProperty('--frame-bg', `url("${String(form.style.background).replace(/"/g, '%22')}")`);
    }
    if (form.style.titleSize) frame.style.setProperty('--frame-title-size', `${form.style.titleSize}px`);
    if (form.style.authorSize) frame.style.setProperty('--frame-author-size', `${form.style.authorSize}px`);
    if (form.style.bodySize) frame.style.setProperty('--frame-body-size', `${form.style.bodySize}px`);
    const heading = document.createElement('p');
    heading.className = 'studio-frame__title';
    heading.textContent = form.title;
    const poem = document.createElement('p');
    poem.className = 'studio-frame__text';
    poem.textContent = form.body || '시를 입력해 주세요.';
    frame.append(heading);
    if (form.author) {
      const author = document.createElement('p');
      author.className = 'studio-frame__author';
      author.textContent = `지은이 · ${form.author}`;
      frame.appendChild(author);
    }
    frame.appendChild(poem);
    preview.appendChild(frame);
    sizePreview(form);
  }

  function schedulePreview() {
    syncBackgroundThumbs();
    clearTimeout(previewTimer);
    previewTimer = setTimeout(renderPreview, 180);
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

  [
    titleInput, authorInput, fontSelect, titleSizeSelect, authorSizeSelect, bodySizeSelect,
    borderSelect, effectSelect, durationInput,
    backgroundInput, musicSelect, musicInput,
  ].forEach((control) => {
    control.addEventListener('input', schedulePreview);
    control.addEventListener('change', schedulePreview);
  });

  backgroundSelect.addEventListener('change', () => {
    backgroundInput.value = '';
    const first = backgroundSlots(selectedFolder()).find(Boolean);
    selectedThumbValue = first ? first.value : '';
    renderBackgroundThumbs();
    renderPreview();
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

  publishBtn.addEventListener('click', () => {
    const form = readForm();
    if (!form.body.trim()) { toast('발행할 시를 입력해 주세요.', true); return; }

    const item = { ...form, id: makeItemId(), createdAt: new Date().toISOString() };
    const next = [...getCatalog(), item];
    publishCatalog(next);
    onPublished(next);
    toast('poems.json을 다운로드했습니다.\n이 파일을 사이트에 넣으면 방문자에게 공개됩니다.');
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
  syncLock();

  return {
    syncLock,
    schedulePreview,
    suggestTitle,
    renderPreview,
  };
}
