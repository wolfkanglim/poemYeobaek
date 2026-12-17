/* 숨김 스튜디오 — 잠금 해제, 발행 설정, 실시간 미리보기, 로컬 발행 */

import { createPlayer } from './player.js';
import { isUnlocked, tryUnlock, lock } from './auth.js';
import {
  publishCatalog, makeItemId, loadDraft, saveDraft, resetLocalCatalog,
  loadSavedAuthor, saveAuthor, DEFAULT_STYLE,
} from './data.js';

const BG_PRESETS = [
  { value: '', label: '배경 없음 (그라데이션)' },
  { value: 'https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=1400&q=80', label: '별빛 산야' },
  { value: 'https://images.unsplash.com/photo-1470252649378-9c29740c9fa8?auto=format&fit=crop&w=1400&q=80', label: '저녁 노을' },
  { value: 'https://images.unsplash.com/photo-1441974231531-c6227db76b6e?auto=format&fit=crop&w=1400&q=80', label: '숲' },
  { value: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1400&q=80', label: '호수' },
  { value: 'https://images.unsplash.com/photo-1519501025264-65ba15a82390?auto=format&fit=crop&w=1400&q=80', label: '밤 도시' },
];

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
    backgroundSelect, backgroundInput, musicSelect, musicInput,
    fontSelect, titleSizeSelect, authorSizeSelect, bodySizeSelect,
    borderSelect, effectSelect, durationInput, typeButtons,
    preview, publishMeta, draftBtn, publishBtn, resetBtn,
  } = elements;

  let previewPlayer = null;
  let previewTimer = null;
  let suggestedTitle = '';

  fillSelect(backgroundSelect, BG_PRESETS);
  fillSelect(musicSelect, MUSIC_PRESETS);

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
    const selectedBackground = backgroundInput.value.trim() || backgroundSelect.value;
    const selectedMusic = musicInput.value.trim() || musicSelect.value;
    const style = {
      font: fontSelect.value || DEFAULT_STYLE.font,
      background: selectedBackground,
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
    backgroundSelect.value = BG_PRESETS.some((preset) => preset.value === form.style?.background) ? form.style.background : '';
    backgroundInput.value = BG_PRESETS.some((preset) => preset.value === form.style?.background) ? '' : (form.style?.background || '');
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
  }

  function renderPreview() {
    if (!isUnlocked()) return;
    const form = readForm();
    if (previewPlayer) { previewPlayer.destroy(); previewPlayer = null; }
    preview.replaceChildren();
    publishMeta.textContent = form.type === 'video' ? '영상으로 발행' : '카드로 발행';

    if (form.type === 'video') {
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
  }

  function schedulePreview() {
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
    backgroundSelect, backgroundInput, musicSelect, musicInput,
  ].forEach((control) => {
    control.addEventListener('input', schedulePreview);
    control.addEventListener('change', schedulePreview);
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

  applyForm(loadDraft());
  syncLock();

  return {
    syncLock,
    schedulePreview,
    suggestTitle,
    renderPreview,
  };
}
