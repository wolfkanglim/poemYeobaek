/* 시 카드 갤러리 + 시 전문 확대 뷰어 */

import { createPlayer } from './player.js';
import { countItemComments } from './data.js';

function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' });
}

function excerptOf(body) {
  return String(body || '').split('\n').map((line) => line.trim()).filter(Boolean).slice(0, 3).join('\n');
}

export function createGallery({ rail, items, onSelect, countElement }) {
  let catalog = Array.isArray(items) ? items.slice() : [];

  function build() {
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
      if (item.style.background) {
        card.style.setProperty('--card-bg', `url("${String(item.style.background).replace(/"/g, '%22')}")`);
      }

      const top = document.createElement('div');
      top.className = 'poem-card__top';
      const badge = document.createElement('span');
      badge.className = 'poem-card__badge';
      badge.textContent = item.type === 'video' ? 'VIDEO' : 'POEM';
      const date = document.createElement('span');
      date.textContent = formatDate(item.createdAt);
      top.append(badge, date);

      const body = document.createElement('div');
      body.className = 'poem-card__body';
      const title = document.createElement('h3');
      title.className = 'poem-card__title';
      title.textContent = item.title;
      const excerpt = document.createElement('p');
      excerpt.className = 'poem-card__excerpt';
      excerpt.textContent = excerptOf(item.body);
      body.append(title, excerpt);

      const foot = document.createElement('div');
      foot.className = 'poem-card__foot';
      const count = document.createElement('span');
      count.textContent = `시평 ${countItemComments(item.id)}개`;
      const more = document.createElement('span');
      more.textContent = '시 읽기 →';
      foot.append(count, more);

      card.append(top, body, foot);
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
export function createViewer({ elements, renderComments, onCommentAdded, toast }) {
  const {
    dialog, close, visual, kicker, title, meta, text, sound,
    commentForm, commentAuthor, commentInput, commentList, commentCount,
  } = elements;

  let currentItem = null;
  let player = null;

  function cleanup() {
    if (player) { player.destroy(); player = null; }
    currentItem = null;
    visual.replaceChildren();
    sound.disabled = true;
    sound.textContent = '소리 켜기';
    sound.setAttribute('aria-pressed', 'false');
  }

  function open(item) {
    if (!item) return;
    cleanup();
    currentItem = item;

    dialog.classList.toggle('is-video', item.type === 'video');
    title.textContent = item.title;
    kicker.textContent = item.type === 'video' ? 'VIDEO POEM' : 'POEM CARD';
    meta.textContent = `${formatDate(item.createdAt)} · 시평 ${countItemComments(item.id)}개`;
    text.textContent = item.body;
    text.className = `poem-modal__text font-${item.style.font}`;

    player = createPlayer(visual, item, { muted: true });
    sound.disabled = !player.hasAudio;
    sound.textContent = '소리 켜기';
    sound.setAttribute('aria-pressed', 'false');

    commentAuthor.value = '';
    commentInput.value = '';
    renderComments(commentList, item.id, {
      countElement: commentCount,
      onCount: (total) => { meta.textContent = `${formatDate(item.createdAt)} · 시평 ${total}개`; },
      toast,
    });

    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    close.focus();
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
    const turnOn = player.muted;
    player.setMuted(!turnOn);
    const on = !player.muted;
    sound.textContent = on ? '소리 끄기' : '소리 켜기';
    sound.setAttribute('aria-pressed', String(on));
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
      onCount: (total) => { meta.textContent = `${formatDate(currentItem.createdAt)} · 시평 ${total}개`; },
      toast,
    });
    toast('시평을 남겼습니다.');
  });

  return { open, close: closeViewer };
}
