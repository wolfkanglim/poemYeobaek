/* 가로 영상 그리드 — 제목·지은이·핵심 구절을 담은 5초 무음 썸네일 (반복 없음) */

import { createPlayer } from './player.js';

const PREVIEW_SECONDS = 5;
const PHRASE_WRAP = 18;
const START_AT = 1.1;

/** 업로드 영상은 가로 영상만, 캔버스 시 영상은 16:9로 그려지므로 모두 가로로 봅니다. */
export function isLandscape(item) {
  if (!item || item.type !== 'video') return false;
  const media = item.media;
  if (media && media.width && media.height) return media.width >= media.height;
  return true;
}

function wrapLine(line) {
  const words = String(line).split(/\s+/).filter(Boolean);
  if (!words.length) return [];

  const rows = [];
  let current = '';
  words.forEach((word) => {
    if (!current) { current = word; return; }
    if (current.length + 1 + word.length <= PHRASE_WRAP) current += ` ${word}`;
    else { rows.push(current); current = word; }
  });
  if (current) rows.push(current);
  if (rows.length <= 2) return rows;

  // 두 줄을 넘으면 마지막 줄만 남기고 앞줄을 합쳐 한 줄로 줄입니다.
  return [rows.slice(0, -1).join(' '), rows[rows.length - 1]];
}

/** 시 본문에서 가장 길게 남는 한 줄을 핵심 구절로 골라 두 줄 이내로 다듬습니다. */
export function keyPhraseOf(body) {
  const lines = String(body || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  if (!lines.length) return '';

  let bestIndex = 0;
  let bestLength = -1;
  lines.forEach((line, index) => {
    const length = line.replace(/\s+/g, '').length;
    if (length > bestLength) {
      bestLength = length;
      bestIndex = index;
    }
  });

  const wrapped = wrapLine(lines[bestIndex]);
  if (wrapped.join('').replace(/\s/g, '').length < 6) {
    const neighbor = lines[bestIndex + 1] || lines[bestIndex - 1];
    if (neighbor) return [lines[bestIndex], neighbor].join('\n');
  }
  return wrapped.join('\n');
}

function authorOf(item) {
  return String((item && item.author) || '').trim() || '여백';
}

export function createLandscapeGrid({ root, countElement, items, onSelect }) {
  let catalog = Array.isArray(items) ? items.slice() : [];
  let paused = false;
  const records = new Map();
  const players = [];
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hasObserver = typeof IntersectionObserver !== 'undefined';

  function resumeRecord(record) {
    if (!record || !record.visible || paused || document.hidden || reduced) return;
    record.player.play();
  }

  const observer = hasObserver
    ? new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        const record = records.get(entry.target);
        if (!record) return;
        record.visible = entry.isIntersecting;
        if (record.visible) resumeRecord(record);
        else record.player.pause();
      });
    }, { rootMargin: '160px 0px', threshold: 0.12 })
    : null;

  function onVisibilityChange() {
    if (document.hidden) {
      records.forEach((record) => record.player.pause());
      return;
    }
    records.forEach(resumeRecord);
  }
  document.addEventListener('visibilitychange', onVisibilityChange);

  function build() {
    if (observer) observer.disconnect();
    players.forEach((player) => player.destroy());
    players.length = 0;
    records.clear();
    root.replaceChildren();

    const landscapeItems = catalog.filter(isLandscape);
    if (countElement) countElement.textContent = `가로 영상 ${landscapeItems.length}편`;

    if (!landscapeItems.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-state landscape__empty';
      empty.textContent = '가로 영상이 없습니다. 동영상을 업로드하거나 가로 영상을 발행해 보세요.';
      root.appendChild(empty);
      return;
    }

    landscapeItems.forEach((item) => {
      const phrase = keyPhraseOf(item.body);
      const author = authorOf(item);
      const style = item.style || {};

      const card = document.createElement('article');
      card.className = 'landscape-card';
      card.tabIndex = 0;
      card.setAttribute('role', 'button');
      card.setAttribute('aria-label', `${item.title} — 지은이 ${author}${phrase ? `, ${phrase.replace(/\n/g, ' ')}` : ''}. 전체 영상 보기`);

      const stage = document.createElement('div');
      stage.className = 'landscape-card__stage';

      // 업로드 영상은 영상에서 뽑은 썸네일을 배경으로 사용해 5초 썸네일을 그립니다.
      const thumbnailItem = {
        id: item.id,
        title: item.title,
        author,
        body: phrase,
        style: {
          ...style,
          duration: PREVIEW_SECONDS,
          music: '',
          background: style.background || (item.media && item.media.thumbnail) || '',
        },
      };

      const player = createPlayer(stage, thumbnailItem, {
        muted: true,
        loop: false,
        author,
        emptyMessage: '',
        singleLine: false,
      });
      players.push(player);
      player.canvas.setAttribute('aria-hidden', 'true');
      player.canvas.style.pointerEvents = 'none';
      player.seek(START_AT);

      const veil = document.createElement('span');
      veil.className = 'landscape-card__play';
      veil.setAttribute('aria-hidden', 'true');
      const icon = document.createElement('span');
      icon.textContent = '▶';
      veil.appendChild(icon);

      const foot = document.createElement('div');
      foot.className = 'landscape-card__foot';
      const tag = document.createElement('span');
      tag.className = 'landscape-card__tag';
      tag.textContent = '무음 · 5초 미리보기';
      const go = document.createElement('span');
      go.className = 'landscape-card__go';
      go.textContent = '전체 영상 →';
      foot.append(tag, go);

      stage.appendChild(veil);

      card.append(stage, foot);

      const open = () => { if (typeof onSelect === 'function') onSelect(item); };
      card.addEventListener('click', open);
      card.addEventListener('keydown', (event) => {
        if (event.target !== card) return;
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        open();
      });

      root.appendChild(card);

      const record = { card, player, visible: !hasObserver };
      records.set(card, record);
      if (observer) observer.observe(card);
      else resumeRecord(record);
    });
  }

  build();

  return {
    setItems(nextItems) {
      catalog = Array.isArray(nextItems) ? nextItems.slice() : [];
      build();
    },
    pauseAll() {
      paused = true;
      records.forEach((record) => record.player.pause());
    },
    resume() {
      paused = false;
      records.forEach(resumeRecord);
    },
    destroy() {
      if (observer) observer.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      players.forEach((player) => player.destroy());
    },
  };
}
