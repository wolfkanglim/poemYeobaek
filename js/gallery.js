/* 시 카드 갤러리 + 시 전문 확대 뷰어 */

import { createPlayer, renderFullPoemCanvas } from './player.js';
import { countItemComments } from './data.js';
import {
  shareVideo, downloadVideo, videoSummary, shareHint,
  isCustomBackground, resolveBackgroundThumb,
} from './media.js';

const VALID_ALIGNS = new Set(['left', 'center', 'right', 'justify', 'pre']);

function normalizeAlign(value) {
  const name = String(value || '').trim();
  return VALID_ALIGNS.has(name) ? name : 'center';
}

function applyTextAlign(element, value) {
  const align = normalizeAlign(value);
  element.classList.remove('align-left', 'align-center', 'align-right', 'align-justify', 'align-pre');
  element.classList.add(`align-${align}`);
  element.style.textAlign = align === 'pre' ? 'left' : align;
}

function formatDate(value) {
  const text = String(value || '').trim();
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  const date = dateOnly
    ? new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]))
    : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' });
}

/** 사용자가 입력한 날짜가 있으면 그 날짜를, 없으면 발행일을 사용합니다. */
function dateOf(item) {
  return formatDate(item.date) || formatDate(item.createdAt);
}

/** 카드에는 대표 문장을 표시하고, 없으면 시 본문을 그대로 사용합니다. */
function cardExcerptOf(item) {
  const rawQuote = String(item.quote || '').replace(/\r\n?/g, '\n');
  const align = normalizeAlign(item.style && item.style.align);
  const quote = align === 'pre' ? (rawQuote.trim() ? rawQuote : '') : rawQuote.trim();
  if (quote) return quote;
  return String(item.body || '').replace(/\r\n?/g, '\n') || (item.media ? '업로드한 동영상' : '');
}

export function createGallery({ rail, items, onSelect, countElement }) {
  let catalog = Array.isArray(items) ? items.slice() : [];
  const cardPlayers = [];

  function navTarget(playerIndex, step) {
    const uploaded = catalog.filter((entry) => entry && entry.media && entry.media.id);
    if (uploaded.length < 2) return null;
    const current = uploaded.indexOf(playerIndex);
    if (current < 0) return null;
    return uploaded[(current + step + uploaded.length) % uploaded.length];
  }

  function build() {
    cardPlayers.forEach((player) => player.destroy());
    cardPlayers.length = 0;
    rail.replaceChildren();

    if (countElement) countElement.textContent = `시 ${catalog.length}편`;

    if (!catalog.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-state gallery__empty';
      empty.textContent = '발행된 시가 없습니다. 스튜디오에서 첫 시를 카드로 발행해 보세요.';
      rail.appendChild(empty);
      return;
    }

    catalog.forEach((item) => {
      const card = document.createElement('article');
      card.className = 'poem-card';
      card.tabIndex = 0;
      card.setAttribute('role', 'button');
      card.setAttribute('aria-label', `${item.title} 시 전문 보기`);
      const cardBackground = (item.media && item.media.thumbnail) || item.style.background;
      if (cardBackground) {
        if (isCustomBackground(cardBackground)) {
          resolveBackgroundThumb(cardBackground).then((url) => {
            if (url && card.isConnected) {
              card.style.setProperty('--card-bg', `url("${String(url).replace(/"/g, '%22')}")`);
            }
          }).catch(() => { /* 배경을 읽지 못하면 기본 배경을 유지합니다. */ });
        } else {
          card.style.setProperty('--card-bg', `url("${String(cardBackground).replace(/"/g, '%22')}")`);
        }
      }

      const top = document.createElement('div');
      top.className = 'poem-card__top';
      const badge = document.createElement('span');
      badge.className = 'poem-card__badge';
      badge.textContent = item.media ? 'UPLOAD' : (item.type === 'video' ? 'VIDEO' : 'POEM');
      const date = document.createElement('span');
      date.textContent = dateOf(item);
      top.append(badge, date);

      const cardStyle = item.style || {};
      const cardFont = String(cardStyle.font || 'serif');
      const titleSize = Number(cardStyle.titleSize);
      const bodySize = Number(cardStyle.bodySize);
      if (Number.isFinite(titleSize) && titleSize > 0) {
        card.style.setProperty('--card-title-size', `${titleSize}px`);
      }
      if (Number.isFinite(bodySize) && bodySize > 0) {
        card.style.setProperty('--card-body-size', `${bodySize}px`);
      }

      const body = document.createElement('div');
      body.className = 'poem-card__body';
      const title = document.createElement('h3');
      title.className = `poem-card__title font-${cardFont}`;
      title.textContent = item.title;
      const excerpt = document.createElement('p');
      excerpt.className = `poem-card__excerpt font-${cardFont}`;
      applyTextAlign(excerpt, cardStyle.align);
      excerpt.textContent = cardExcerptOf(item);
      body.append(title, excerpt);

      const foot = document.createElement('div');
      foot.className = 'poem-card__foot';
      const count = document.createElement('span');
      count.textContent = `시평 ${countItemComments(item.id)}개`;
      const more = document.createElement('span');
      more.textContent = '시 읽기 →';
      foot.append(count, more);

      const uploaded = Boolean(item.media && (item.media.id || item.media.src || item.media.url));
      let media = null;
      if (uploaded) {
        card.classList.add('poem-card--upload');
        media = document.createElement('div');
        media.className = 'poem-card__media';
        const prevItem = navTarget(item, -1);
        const nextItem = navTarget(item, 1);
        cardPlayers.push(createPlayer(media, item, {
          muted: true,
          alwaysShowControls: true,
          onVideoClick: () => onSelect(item),
          onExpand: () => onSelect(item),
          onPrevious: prevItem ? () => onSelect(prevItem) : undefined,
          onNext: nextItem ? () => onSelect(nextItem) : undefined,
        }));
      }

      card.append(top, ...(media ? [media] : []), body, foot);

      card.addEventListener('click', () => onSelect(item));
      card.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onSelect(item);
        }
      });
      rail.appendChild(card);
    });
  }

  build();

  return {
    setItems(nextItems) {
      catalog = Array.isArray(nextItems) ? nextItems.slice() : [];
      build();
    },
  };
}

/**
 * 모달 뷰어. renderComments(listEl, poemId, countEl)는 main에서 주입합니다.
 */
export function createViewer({ elements, renderComments, onCommentAdded, onDelete, toast, getItems }) {
  const {
    dialog, close, visual, kicker, title, meta, info, date, place, genres, quote, keywords, sound,
    share, download, youtube, deleteBtn, mediaNote,
    commentForm, commentAuthor, commentInput, commentList, commentCount,
    fullViewBtn,
  } = elements;

  let currentItem = null;
  let player = null;

  function metaText(item, total) {
    const parts = [];
    if (item.media) {
      const summary = videoSummary(item.media);
      if (summary) parts.push(summary);
    }
    parts.push(`시평 ${total}개`);
    return parts.filter(Boolean).join(' · ');
  }

  function genreList(item) {
    const list = Array.isArray(item.genres) ? item.genres : (item.genres ? [item.genres] : []);
    return list.map((genre) => String(genre || '').trim()).filter(Boolean);
  }

  function setGenreChips(element, values) {
    if (!element) return false;
    element.replaceChildren();
    values.forEach((value) => {
      const chip = document.createElement('span');
      chip.className = 'poem-modal__genre';
      chip.textContent = value;
      element.appendChild(chip);
    });
    element.hidden = !values.length;
    return values.length > 0;
  }

  function setInfoText(element, value) {
    if (!element) return false;
    const text = String(value || '').trim();
    element.textContent = text;
    element.hidden = !text;
    return Boolean(text);
  }

  function toggleUploadActions(item) {
    const uploaded = Boolean(item && item.media && (item.media.id || item.media.src || item.media.url));
    [share, download, youtube].forEach((button) => { if (button) button.hidden = !uploaded; });
    // 삭제는 업로드 영상뿐 아니라 모든 작품에 제공합니다.
    if (deleteBtn) deleteBtn.hidden = !item;
    if (mediaNote) {
      mediaNote.hidden = !uploaded;
      const shared = Boolean(item && item.media && (item.media.src || item.media.url) && !item.media.id);
      mediaNote.textContent = uploaded
        ? (shared
          ? `${shareHint(item.media)} 공유 경로에 배포된 영상입니다.`
          : `${shareHint(item.media)} 원본은 이 브라우저에 저장되며, 공유 경로(media.src)와 poems.json을 함께 배포하면 다른 사용자도 볼 수 있습니다.`)
        : '';
    }
  }

  let fullView = false;
  let fullViewCanvasHandle = null;

  function canFullView(item) {
    // 업로드 영상(파일 미디어)은 제외하고, 본문/인용 텍스트가 있는 시 카드·영상시는 전체보기 가능.
    return Boolean(item && !item.media && fullViewBtn && (item.body || item.quote || item.text));
  }

  function syncFullViewButton() {
    if (!fullViewBtn) return;
    const enabled = canFullView(currentItem);
    fullViewBtn.hidden = !enabled;
    fullViewBtn.disabled = !enabled;
    fullViewBtn.textContent = fullView ? '전체보기 닫기' : '전체보기';
    fullViewBtn.setAttribute('aria-pressed', String(fullView));
  }

  function destroyFullViewCanvas() {
    if (fullViewCanvasHandle) {
      try { fullViewCanvasHandle.destroy(); } catch { /* noop */ }
      fullViewCanvasHandle = null;
    }
  }

  function closeFullView(opts = {}) {
    if (!fullView) {
      syncFullViewButton();
      return;
    }
    const item = currentItem;
    fullView = false;
    destroyFullViewCanvas();
    dialog.classList.remove('is-fullview');
    visual.classList.remove('is-fullview');
    syncFullViewButton();
    if (opts.restore && item) {
      // Re-open to restore the normal player (including nav handlers).
      open(item);
    }
  }

  function openFullView() {
    if (!canFullView(currentItem)) return;
    if (player) {
      try { player.pause(); } catch { /* noop */ }
      try { player.destroy(); } catch { /* noop */ }
      player = null;
    }
    visual.replaceChildren();
    destroyFullViewCanvas();
    fullViewCanvasHandle = renderFullPoemCanvas(visual, currentItem, { author: currentItem.author || '' });
    fullView = true;
    dialog.classList.add('is-fullview');
    visual.classList.add('is-fullview');
    sound.disabled = true;
    sound.textContent = '소리 켜기';
    sound.setAttribute('aria-pressed', 'false');
    syncFullViewButton();
    // Scroll the visual so the top of the canvas is visible.
    visual.scrollTop = 0;
  }

  function toggleFullView() {
    if (!currentItem) return;
    if (fullView) closeFullView({ restore: true });
    else openFullView();
  }

  function cleanup() {
    fullView = false;
    destroyFullViewCanvas();
    if (player) { player.destroy(); player = null; }
    currentItem = null;
    visual.replaceChildren();
    visual.classList.remove('is-fullview');
    dialog.classList.remove('is-video', 'is-landscape-video', 'is-portrait-video', 'is-fullview');
    sound.disabled = true;
    sound.textContent = '소리 켜기';
    sound.setAttribute('aria-pressed', 'false');
    toggleUploadActions(null);
    syncFullViewButton();
  }

  function open(item) {
    if (!item) return;
    const wasOpen = Boolean(dialog.open);
    cleanup();
    currentItem = item;

    const uploaded = Boolean(item.media && (item.media.id || item.media.src || item.media.url));
    const media = item.media || {};
    const portraitVideo = uploaded
      && Number(media.width) > 0 && Number(media.height) > 0
      && Number(media.width) < Number(media.height);
    dialog.classList.toggle('is-video', item.type === 'video');
    dialog.classList.toggle('is-landscape-video', item.type === 'video' && !portraitVideo);
    dialog.classList.toggle('is-portrait-video', item.type === 'video' && portraitVideo);
    title.textContent = item.title;
    kicker.textContent = item.media ? 'UPLOADED VIDEO' : (item.type === 'video' ? 'VIDEO POEM' : 'POEM CARD');
    meta.textContent = metaText(item, countItemComments(item.id));
    const hasDate = setInfoText(date, dateOf(item));
    const hasPlace = setInfoText(place, item.place);
    const hasGenres = setGenreChips(genres, genreList(item));
    if (info) info.hidden = !(hasDate || hasPlace || hasGenres);
    const itemAlign = normalizeAlign(item.style && item.style.align);
    const rawQuote = String(item.quote || '').replace(/\r\n?/g, '\n');
    const quoteText = itemAlign === 'pre' ? (rawQuote.trim() ? rawQuote : '') : rawQuote.trim();
    quote.textContent = quoteText;
    quote.hidden = !quoteText;
    quote.className = `poem-modal__quote font-${item.style.font}`;
    applyTextAlign(quote, itemAlign);
    const quoteSize = Number(item.style && item.style.bodySize);
    quote.style.fontSize = Number.isFinite(quoteSize) && quoteSize > 0 ? `${quoteSize}px` : '';
    const keywordsText = String(item.keywords || '').replace(/\r\n?/g, '\n').trim();
    if (keywords) {
      keywords.textContent = keywordsText;
      keywords.hidden = !keywordsText;
    }

    // 이전/다음 버튼은 같은 형태(영상 또는 포트레이트 카드) 목록을 순환합니다.
    const allItems = typeof getItems === 'function' ? getItems() : [];
    const navItems = (Array.isArray(allItems) ? allItems : [])
      .filter((entry) => entry && (item.type === 'video' ? entry.type === 'video' : entry.type !== 'video'));
    const navIndex = navItems.findIndex((entry) => entry.id === item.id);
    const hasNav = navItems.length > 1 && navIndex >= 0;
    const prevItem = hasNav ? navItems[(navIndex - 1 + navItems.length) % navItems.length] : null;
    const nextItem = hasNav ? navItems[(navIndex + 1) % navItems.length] : null;

    player = createPlayer(visual, item, {
      muted: false,
      loop: false,
      showControls: true,
      alwaysShowControls: true,
      onMuteChange: (isMuted) => {
        sound.textContent = isMuted ? '소리 켜기' : '소리 끄기';
        sound.setAttribute('aria-pressed', String(!isMuted));
      },
      onPrevious: prevItem ? () => open(prevItem) : undefined,
      onNext: nextItem ? () => open(nextItem) : undefined,
    });
    player.play();
    if (!player.hasAudio && !player.muted) player.setMuted(true);
    const isMuted = player.muted;
    sound.disabled = !player.hasAudio;
    sound.textContent = isMuted ? '소리 켜기' : '소리 끄기';
    sound.setAttribute('aria-pressed', String(!isMuted));
    toggleUploadActions(item);
    syncFullViewButton();

    commentAuthor.value = '';
    commentInput.value = '';
    renderComments(commentList, item.id, {
      countElement: commentCount,
      onCount: (total) => { meta.textContent = metaText(item, total); },
      toast,
    });

    if (!wasOpen) {
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
      close.focus();
    }
  }

  function closeViewer() {
    if (typeof dialog.close === 'function') dialog.close();
    else dialog.removeAttribute('open');
  }

  close.addEventListener('click', closeViewer);
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) closeViewer();
  });
  dialog.addEventListener('close', cleanup);

  sound.addEventListener('click', () => {
    if (!player || !player.hasAudio) return;
    player.setMuted(!player.muted);
  });

  if (fullViewBtn) {
    fullViewBtn.addEventListener('click', () => {
      toggleFullView();
    });
  }

  share.addEventListener('click', async () => {
    if (!currentItem || !currentItem.media) return;
    try {
      const result = await shareVideo(currentItem);
      toast(result === 'shared'
        ? '공유 창을 열었습니다.'
        : '이 브라우저는 파일 공유를 지원하지 않아 동영상을 저장했습니다. SNS에 첨부해 주세요.');
    } catch (error) {
      if (error && error.name === 'AbortError') return;
      toast(error.message || '동영상을 공유하지 못했습니다.', true);
    }
  });

  download.addEventListener('click', async () => {
    if (!currentItem || !currentItem.media) return;
    try {
      await downloadVideo(currentItem);
      toast('동영상 파일을 저장했습니다.');
    } catch (error) {
      toast(error.message || '동영상을 저장하지 못했습니다.', true);
    }
  });

  youtube.addEventListener('click', async () => {
    if (!currentItem || !currentItem.media) return;
    window.open('https://www.youtube.com/upload', '_blank', 'noopener');
    try {
      await downloadVideo(currentItem);
      toast('동영상을 저장했습니다. YouTube 업로드 화면에서 파일을 선택하세요.');
    } catch (error) {
      toast(error.message || 'YouTube 업로드용 파일을 준비하지 못했습니다.', true);
    }
  });

  deleteBtn.addEventListener('click', async () => {
    if (!currentItem || typeof onDelete !== 'function') return;
    const target = currentItem;
    if (await onDelete(target)) closeViewer();
  });

  commentForm.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!currentItem) return;
    const added = onCommentAdded(currentItem.id, {
      author: commentAuthor.value,
      text: commentInput.value,
    });
    if (!added) { toast('시평을 적어 주세요.', true); return; }
    commentInput.value = '';
    renderComments(commentList, currentItem.id, {
      countElement: commentCount,
      onCount: (total) => { meta.textContent = metaText(currentItem, total); },
      toast,
    });
    toast('시평을 남겼습니다.');
  });

  return { open, close: closeViewer };
}
