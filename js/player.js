/* 시 영상 플레이어 — 캔버스 2D 시 영상과 업로드한 로컬 동영상을 같은 API로 재생합니다. */

import { getVideoUrl } from './media.js';

const FONT_FAMILIES = {
  serif: '"Noto Serif KR", Georgia, serif',
  sans: '"Noto Sans KR", system-ui, sans-serif',
  batang: '"Gowun Batang", "Noto Serif KR", serif',
  dodum: '"Gowun Dodum", "Noto Sans KR", sans-serif',
};

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function resolveFontSize(value, fallback, min = 8, max = 120) {
  const size = Number(value);
  return Number.isFinite(size) && size > 0 ? clamp(size, min, max) : fallback;
}

const SILENT_MUSIC = new Set(['', 'none', 'off', 'silent']);

const CONTROLLER_ICONS = {
  play: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7 5h4v14H7zM13 5h4v14h-4z" fill="currentColor"/></svg>',
  soundOn: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M3 9v6h4l5 4V5L7 9H3z" fill="currentColor"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  soundOff: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M3 9v6h4l5 4V5L7 9H3z" fill="currentColor"/><path d="m16 9 5 6M21 9l-5 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  expand: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};

function formatClock(value) {
  const total = Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

/** 업로드 영상 메타데이터의 'none' 표기를 포함해 실제로 재생할 음악인지 판별합니다. */
function normalizeMusic(value) {
  const music = String(value || '').trim();
  return SILENT_MUSIC.has(music.toLowerCase()) ? '' : music;
}

function createAmbient(kind) {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;

  let ctx;
  try { ctx = new Ctx(); } catch { return null; }

  const master = ctx.createGain();
  master.gain.value = 0;
  master.connect(ctx.destination);

  const notes = kind === 'wave' ? [130.8, 196, 261.6, 392] : [146.8, 220, 293.7, 440];
  const nodes = [];

  notes.forEach((freq, index) => {
    const osc = ctx.createOscillator();
    osc.type = index % 2 ? 'sine' : 'triangle';
    osc.frequency.value = freq;

    const gain = ctx.createGain();
    gain.gain.value = 0.016;

    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.04 + index * 0.017;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.011;

    lfo.connect(lfoGain).connect(gain.gain);
    osc.connect(gain).connect(master);
    osc.start();
    lfo.start();
    nodes.push(osc, lfo);
  });

  try { master.gain.linearRampToValueAtTime(0.8, ctx.currentTime + 1.2); } catch { /* noop */ }

  return {
    stop() {
      try {
        master.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.35);
        setTimeout(() => {
          nodes.forEach((node) => { try { node.stop(); } catch { /* noop */ } });
          try { ctx.close(); } catch { /* noop */ }
        }, 450);
      } catch { /* noop */ }
    },
  };
}

/**
 * 배경 음악 재생기 — 프리셋(ambient:*)은 브라우저에서 합성하고, URL은 오디오 파일로 재생합니다.
 * 캔버스 시 영상과 업로드 동영상이 같은 음악 설정을 공유합니다.
 */
function createMusic(style, options = {}) {
  const music = normalizeMusic(style && style.music);
  const volume = clamp(Number(options.volume) || 0.35, 0.05, 1);
  let ambient = null;
  let audioEl = null;

  return {
    hasMusic: Boolean(music),
    start() {
      if (!music) return;
      if (music.startsWith('ambient:')) {
        if (!ambient) ambient = createAmbient(music.slice('ambient:'.length));
        return;
      }
      if (!audioEl) {
        audioEl = new Audio(music);
        audioEl.loop = true;
        audioEl.volume = volume;
      }
      const result = audioEl.play();
      if (result && typeof result.catch === 'function') result.catch(() => { /* 자동재생 차단 시 무시 */ });
    },
    stop() {
      if (ambient) { ambient.stop(); ambient = null; }
      if (audioEl) audioEl.pause();
    },
  };
}

function drawCover(ctx, image, width, height, offsetX) {
  const scale = Math.max(width / image.width, height / image.height) * 1.04;
  const drawWidth = image.width * scale;
  const drawHeight = image.height * scale;
  const x = (width - drawWidth) / 2 + offsetX;
  const y = (height - drawHeight) / 2;
  ctx.drawImage(image, x, y, drawWidth, drawHeight);
}

function drawBorder(ctx, kind, width, height) {
  if (!kind || kind === 'none') return;
  ctx.save();

  if (kind === 'thin') {
    ctx.strokeStyle = 'rgba(226, 210, 173, 0.55)';
    ctx.lineWidth = 1;
    ctx.strokeRect(18, 18, width - 36, height - 36);
  } else if (kind === 'gold') {
    ctx.strokeStyle = 'rgba(226, 210, 173, 0.85)';
    ctx.lineWidth = 2;
    ctx.strokeRect(14, 14, width - 28, height - 28);
    ctx.strokeStyle = 'rgba(226, 210, 173, 0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(22, 22, width - 44, height - 44);
  } else if (kind === 'frame') {
    ctx.strokeStyle = 'rgba(12, 10, 8, 0.7)';
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, width - 20, height - 20);
    ctx.strokeStyle = 'rgba(226, 210, 173, 0.75)';
    ctx.lineWidth = 1;
    ctx.strokeRect(20, 20, width - 40, height - 40);
  } else if (kind === 'ornate') {
    ctx.strokeStyle = 'rgba(226, 210, 173, 0.8)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(16, 16, width - 32, height - 32);
    const size = 34;
    [
      [16, 16, 1, 1], [width - 16, 16, -1, 1],
      [16, height - 16, 1, -1], [width - 16, height - 16, -1, -1],
    ].forEach(([x, y, sx, sy]) => {
      ctx.strokeRect(x + sx * 7, y + sy * 7, sx * size, sy * size);
      ctx.beginPath();
      ctx.arc(x + sx * 7, y + sy * 7, 4, 0, Math.PI * 2);
      ctx.stroke();
    });
  }

  ctx.restore();
}

/**
 * 업로드한 동영상 파일을 <video>로 재생하고, 시 배경 음악을 함께 흘려보냅니다.
 * 동영상을 클릭하면 재생/일시정지 · 소리 on/off · 재생 위치를 담은 컨트롤러가 나타납니다.
 */
function createUploadedVideoPlayer(container, item, options = {}) {
  const media = item.media || {};
  const style = item.style || {};
  const video = document.createElement('video');
  video.className = 'poem-video';
  video.loop = true;
  video.playsInline = true;
  video.preload = 'metadata';
  video.setAttribute('playsinline', '');
  video.setAttribute('aria-label', `${item.title || '시'} 동영상 — 클릭하면 컨트롤러가 나타납니다`);
  if (media.thumbnail) video.poster = media.thumbnail;
  container.appendChild(video);

  // 업로드 시 확인한 오디오 트랙 정보를 우선 사용하고, 영상 소리가 있으면 음악을 살짝 낮춥니다.
  let videoHasAudio = media.hasAudio !== false;
  let muted = options.muted !== false;
  video.muted = muted;
  const music = createMusic(style, { volume: videoHasAudio ? 0.24 : 0.35 });

  let wantsPlay = false;
  let destroyed = false;

  function safePlay() {
    try {
      const result = video.play();
      if (result && typeof result.catch === 'function') result.catch(() => { /* 자동재생 차단 시 무시 */ });
    } catch { /* 재생할 수 없는 상태는 무시 */ }
  }

  function startMusic() {
    if (!muted && music.hasMusic) music.start();
  }

  function updateAudioFlag() {
    if (typeof video.mozHasAudio === 'boolean') videoHasAudio = video.mozHasAudio;
    else if (video.audioTracks && typeof video.audioTracks.length === 'number') videoHasAudio = video.audioTracks.length > 0;
    else if (typeof video.webkitAudioDecodedByteCount === 'number' && video.webkitAudioDecodedByteCount > 0) videoHasAudio = true;
  }

  // ---- 화면 위 컨트롤러 ----------------------------------------------------
  const controller = document.createElement('div');
  controller.className = 'video-controller';
  controller.setAttribute('role', 'group');
  controller.setAttribute('aria-label', '동영상 컨트롤러');

  const playBtn = document.createElement('button');
  playBtn.type = 'button';
  playBtn.className = 'video-controller__btn';
  playBtn.dataset.action = 'play';

  const muteBtn = document.createElement('button');
  muteBtn.type = 'button';
  muteBtn.className = 'video-controller__btn';
  muteBtn.dataset.action = 'mute';

  const timeEl = document.createElement('span');
  timeEl.className = 'video-controller__time';
  timeEl.textContent = '0:00 / 0:00';

  const seek = document.createElement('input');
  seek.type = 'range';
  seek.className = 'video-controller__seek';
  seek.min = '0';
  seek.max = '100';
  seek.step = '0.1';
  seek.value = '0';
  seek.disabled = true;
  seek.setAttribute('aria-label', '재생 위치');

  const expandBtn = typeof options.onExpand === 'function' ? document.createElement('button') : null;
  if (expandBtn) {
    expandBtn.type = 'button';
    expandBtn.className = 'video-controller__btn';
    expandBtn.dataset.action = 'expand';
    expandBtn.innerHTML = CONTROLLER_ICONS.expand;
    expandBtn.setAttribute('aria-label', '시 전문 보기');
    expandBtn.title = '시 전문 보기';
  }

  controller.append(playBtn, muteBtn, timeEl, seek);
  if (expandBtn) controller.appendChild(expandBtn);
  container.appendChild(controller);
  container.classList.add('has-video-controller');

  let controlsVisible = false;
  let seeking = false;
  let hideTimer = null;

  function clearHideTimer() {
    if (hideTimer) {
      clearTimeout(hideTimer);
      hideTimer = null;
    }
  }

  function armHideTimer() {
    clearHideTimer();
    if (!controlsVisible || destroyed || video.paused) return;
    hideTimer = setTimeout(() => {
      hideTimer = null;
      if (controller.matches(':hover') || controller.contains(document.activeElement)) return;
      setControlsVisible(false);
    }, 2800);
  }

  function setControlsVisible(next) {
    controlsVisible = Boolean(next);
    controller.classList.toggle('is-visible', controlsVisible);
    container.classList.toggle('is-controls-visible', controlsVisible);
    if (controlsVisible) armHideTimer();
    else clearHideTimer();
  }

  function updatePlayButton() {
    const playing = !video.paused && !video.ended;
    playBtn.innerHTML = playing ? CONTROLLER_ICONS.pause : CONTROLLER_ICONS.play;
    playBtn.setAttribute('aria-label', playing ? '일시정지' : '재생');
    playBtn.title = playing ? '일시정지' : '재생';
  }

  function updateMuteButton() {
    muteBtn.innerHTML = muted ? CONTROLLER_ICONS.soundOff : CONTROLLER_ICONS.soundOn;
    muteBtn.classList.toggle('is-off', muted);
    muteBtn.setAttribute('aria-pressed', String(!muted));
    muteBtn.setAttribute('aria-label', muted ? '소리 켜기' : '소리 끄기');
    muteBtn.title = muted ? '소리 켜기' : '소리 끄기';
  }

  function updateTimeline() {
    const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
    const progress = duration ? clamp((video.currentTime / duration) * 100, 0, 100) : 0;
    if (!seeking) seek.value = String(progress);
    seek.style.setProperty('--seek-progress', `${progress.toFixed(2)}%`);
    seek.disabled = !duration;
    timeEl.textContent = `${formatClock(video.currentTime)} / ${formatClock(duration)}`;
  }

  function applyMuted(value, notify = true) {
    const next = Boolean(value);
    const changed = next !== muted;
    muted = next;
    video.muted = muted;
    if (muted) music.stop();
    else {
      startMusic();
      if (wantsPlay) safePlay();
    }
    updateMuteButton();
    if (changed && notify && typeof options.onMuteChange === 'function') options.onMuteChange(muted);
    return muted;
  }

  function togglePlayback() {
    if (video.paused || video.ended) {
      wantsPlay = true;
      if (video.src) safePlay();
      startMusic();
    } else {
      wantsPlay = false;
      video.pause();
      music.stop();
    }
    armHideTimer();
  }

  // 컨트롤러 조작은 동영상 클릭(컨트롤러 토글)과 캐러셀 키보드 이동으로 번지지 않게 막습니다.
  ['click', 'dblclick', 'pointerdown', 'keydown'].forEach((type) => {
    controller.addEventListener(type, (event) => event.stopPropagation());
  });

  playBtn.addEventListener('click', togglePlayback);

  muteBtn.addEventListener('click', () => applyMuted(!muted));

  seek.addEventListener('input', () => {
    const duration = Number.isFinite(video.duration) ? video.duration : 0;
    if (!duration) return;
    video.currentTime = (Number(seek.value) / 100) * duration;
    updateTimeline();
  });
  seek.addEventListener('pointerdown', () => { seeking = true; });
  ['pointerup', 'pointercancel', 'change'].forEach((type) => {
    seek.addEventListener(type, () => { seeking = false; });
  });

  if (expandBtn) {
    expandBtn.addEventListener('click', () => {
      setControlsVisible(false);
      options.onExpand();
    });
  }

  video.addEventListener('click', (event) => {
    event.stopPropagation();
    setControlsVisible(!controlsVisible);
  });

  const onPointerMove = () => { if (controlsVisible) armHideTimer(); };
  container.addEventListener('pointermove', onPointerMove);

  controller.addEventListener('pointerenter', clearHideTimer);
  controller.addEventListener('pointerleave', armHideTimer);
  controller.addEventListener('focusin', clearHideTimer);
  controller.addEventListener('focusout', (event) => {
    if (!controller.contains(event.relatedTarget)) armHideTimer();
  });

  video.addEventListener('loadedmetadata', () => { updateAudioFlag(); updateTimeline(); });
  video.addEventListener('durationchange', updateTimeline);
  video.addEventListener('timeupdate', updateTimeline);
  video.addEventListener('playing', updateAudioFlag);
  video.addEventListener('play', () => { updatePlayButton(); armHideTimer(); });
  video.addEventListener('pause', () => { updatePlayButton(); clearHideTimer(); });
  video.addEventListener('volumechange', updateMuteButton);
  video.addEventListener('canplay', () => { if (wantsPlay && !destroyed) safePlay(); });

  getVideoUrl(media.id).then((url) => {
    if (!url || destroyed) return;
    video.src = url;
    if (wantsPlay) safePlay();
    updateTimeline();
  }).catch(() => { /* 저장된 파일을 읽지 못하면 포스터만 표시합니다. */ });

  updatePlayButton();
  updateMuteButton();
  updateTimeline();

  return {
    canvas: video,
    play() {
      wantsPlay = true;
      if (video.src) safePlay();
      startMusic();
    },
    pause() {
      wantsPlay = false;
      video.pause();
      music.stop();
    },
    setMuted(value) { return applyMuted(value); },
    showControls() { setControlsVisible(true); },
    hideControls() { setControlsVisible(false); },
    get muted() { return muted; },
    get hasAudio() { return music.hasMusic || videoHasAudio; },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      wantsPlay = false;
      clearHideTimer();
      container.removeEventListener('pointermove', onPointerMove);
      video.pause();
      music.stop();
      video.removeAttribute('src');
      try { video.load(); } catch { /* noop */ }
      controller.remove();
      video.remove();
      container.classList.remove('has-video-controller', 'is-controls-visible');
    },
  };
}

/**
 * @param {HTMLElement} container
 * @param {{title?: string, body?: string, style?: object, media?: object}} item
 * @param {{muted?: boolean, author?: string, emptyMessage?: string}} options
 */
export function createPlayer(container, item, options = {}) {
  if (item.media && item.media.id) return createUploadedVideoPlayer(container, item, options);

  const style = item.style || {};
  const duration = clamp(Number(style.duration) || 12, 4, 60);
  const effect = style.effect || 'fade';
  const fontFamily = FONT_FAMILIES[style.font] || FONT_FAMILIES.serif;
  const title = String(item.title || '제목 없는 시');

  // 빈 줄이 하나 지날 때마다 다음 연(stanza)으로 보고 배경 이미지를 순환시킵니다.
  const lines = [];
  const lineStanzas = [];
  let stanza = 0;
  String(item.body || '').split(/\r?\n/).forEach((raw) => {
    const text = raw.trim();
    if (!text) {
      if (lines.length) stanza += 1;
      return;
    }
    lines.push(text);
    lineStanzas.push(stanza);
  });

  const backgroundSources = (Array.isArray(style.backgrounds) ? style.backgrounds : [])
    .map((source) => String(source || '').trim())
    .filter(Boolean);
  const fallbackBackground = String(style.background || '').trim();
  if (!backgroundSources.length && fallbackBackground) backgroundSources.push(fallbackBackground);

  const canvas = document.createElement('canvas');
  canvas.className = 'poem-canvas';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', `${title} 시 영상`);
  container.appendChild(canvas);
  const ctx = canvas.getContext('2d');

  let cssWidth = 1;
  let cssHeight = 1;
  let playing = false;
  let muted = options.muted !== false;
  let elapsed = 0;
  let lastTs = null;
  let raf = 0;
  const music = createMusic(style);
  let observer = null;
  let resizeHandler = null;

  const backgroundImages = new Array(backgroundSources.length).fill(null);
  backgroundSources.forEach((source, index) => {
    const image = new Image();
    image.onload = () => { backgroundImages[index] = image; drawFrame(elapsed); };
    image.onerror = () => { backgroundImages[index] = null; };
    image.src = source;
  });

  function backgroundImageAt(time) {
    if (!backgroundImages.length) return null;
    if (!lines.length) return backgroundImages[0];
    const perLine = duration / lines.length;
    const lineIndex = clamp(Math.floor(time / perLine), 0, lines.length - 1);
    const stanzaIndex = lineStanzas[lineIndex] || 0;
    return backgroundImages[stanzaIndex % backgroundImages.length];
  }

  function resize() {
    if (!ctx) return;
    // 회전 변환의 영향을 받지 않는 레이아웃 크기를 사용합니다.
    cssWidth = Math.max(1, Math.round(container.clientWidth));
    cssHeight = Math.max(1, Math.round(container.clientHeight));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(cssWidth * dpr);
    canvas.height = Math.round(cssHeight * dpr);
    canvas.style.width = `${cssWidth}px`;
    canvas.style.height = `${cssHeight}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawFrame(elapsed);
  }

  function drawFrame(time) {
    if (!ctx) return;
    const w = cssWidth;
    const h = cssHeight;
    ctx.clearRect(0, 0, w, h);

    const bgImage = backgroundImageAt(time);
    if (bgImage) {
      const drift = effect === 'parallax' ? Math.sin(time * 0.35) * 12 : 0;
      drawCover(ctx, bgImage, w, h, drift);
    } else {
      const gradient = ctx.createLinearGradient(0, 0, w, h);
      gradient.addColorStop(0, '#141c2b');
      gradient.addColorStop(0.55, '#0d1220');
      gradient.addColorStop(1, '#1a1710');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, w, h);
    }

    const shade = ctx.createLinearGradient(0, 0, 0, h);
    shade.addColorStop(0, 'rgba(7, 10, 17, 0.18)');
    shade.addColorStop(0.5, 'rgba(7, 10, 17, 0.52)');
    shade.addColorStop(1, 'rgba(7, 10, 17, 0.72)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, w, h);

    drawBorder(ctx, style.border, w, h);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const titleSize = resolveFontSize(style.titleSize, Math.max(15, Math.round(w * 0.032)));
    const titleY = Math.max(42, h * 0.12);
    ctx.font = `600 ${titleSize}px ${fontFamily}`;
    ctx.fillStyle = 'rgba(226, 210, 173, 0.92)';
    ctx.fillText(title, w / 2, titleY, w - 80);

    const authorSize = resolveFontSize(style.authorSize, Math.max(10, Math.round(w * 0.019)));
    const headerBottom = options.author
      ? titleY + titleSize * 1.35 + authorSize / 2
      : titleY + titleSize / 2;

    // 썸네일처럼 지은이를 함께 보여줄 때만 제목 아래에 조용히 덧붙입니다.
    if (options.author) {
      ctx.font = `400 ${authorSize}px ${fontFamily}`;
      ctx.fillStyle = 'rgba(226, 210, 173, 0.62)';
      ctx.fillText(`지은이 · ${options.author}`, w / 2, titleY + titleSize * 1.35, w - 80);
    }

    if (!lines.length) {
      const emptyMessage = options.emptyMessage === undefined ? '시를 입력해 주세요' : options.emptyMessage;
      if (emptyMessage) {
        ctx.font = `${Math.max(14, Math.round(w * 0.026))}px ${fontFamily}`;
        ctx.fillStyle = 'rgba(236, 230, 218, 0.75)';
        ctx.fillText(emptyMessage, w / 2, h / 2);
      }
      return;
    }

    const requestedFontSize = resolveFontSize(style.bodySize, clamp(Math.round(w * 0.033), 15, 30));
    const requestedLineHeight = requestedFontSize * 1.85;
    const margin = 16;
    const bodyAreaTop = headerBottom + margin;
    const bodyBottomLimit = h - margin;
    const availableHeight = Math.max(1, bodyBottomLimit - bodyAreaTop);
    const naturalHeight = lines.length * requestedLineHeight;
    const naturalTop = h / 2 - naturalHeight / 2;
    const needsFit = naturalTop < bodyAreaTop || naturalTop + naturalHeight > bodyBottomLimit;

    let fontSize = requestedFontSize;
    let lineHeight = requestedLineHeight;
    let bodyTop = naturalTop;

    // 고정 비율 화면에서 본문이 제목 영역이나 아래쪽으로 넘치면 비율을 깨지 않고 글자 크기를 줄여 맞춥니다.
    if (needsFit) {
      const scale = naturalHeight > availableHeight ? availableHeight / naturalHeight : 1;
      fontSize = Math.max(4, requestedFontSize * scale);
      lineHeight = requestedLineHeight * scale;
      const fittedHeight = lines.length * lineHeight;
      bodyTop = bodyAreaTop + Math.max(0, (availableHeight - fittedHeight) / 2);
    }

    const perLine = duration / lines.length;
    const startY = bodyTop + lineHeight / 2;

    ctx.font = `500 ${fontSize}px ${fontFamily}`;

    lines.forEach((line, index) => {
      const start = index * perLine;
      const t = (time - start) / perLine;
      let alpha = 1;
      let reveal = line.length;
      let dy = 0;

      if (effect === 'fade') {
        if (t < 0) alpha = 0;
        else if (t > 0.78) alpha = Math.max(0, 1 - (t - 0.78) / 0.22);
      } else if (effect === 'typewriter') {
        if (t < 0) alpha = 0;
        else reveal = Math.floor(clamp(t / 0.72, 0, 1) * line.length);
      } else if (effect === 'parallax') {
        dy = Math.sin(time * 0.7 + index * 0.55) * 5;
      }

      if (alpha <= 0 || reveal <= 0) return;

      if (effect === 'shimmer') {
        const pos = ((time % 4) / 4) * w * 1.8 - w * 0.4;
        const sheen = ctx.createLinearGradient(pos - 140, 0, pos + 140, 0);
        sheen.addColorStop(0, 'rgba(236, 230, 218, 0.42)');
        sheen.addColorStop(0.5, '#fff7e3');
        sheen.addColorStop(1, 'rgba(236, 230, 218, 0.42)');
        ctx.fillStyle = sheen;
      } else {
        ctx.fillStyle = 'rgba(244, 238, 226, 0.96)';
      }

      ctx.globalAlpha = alpha;
      ctx.fillText(line.slice(0, reveal), w / 2, startY + index * lineHeight + dy, w - 100);
      ctx.globalAlpha = 1;
    });
  }

  function startAudio() {
    if (!playing || muted) return;
    music.start();
  }

  function tick(timestamp) {
    if (!playing) return;
    if (lastTs === null) lastTs = timestamp;
    const delta = Math.min(0.1, (timestamp - lastTs) / 1000);
    lastTs = timestamp;
    elapsed = (elapsed + delta) % duration;
    drawFrame(elapsed);
    raf = requestAnimationFrame(tick);
  }

  function play() {
    if (playing) return;
    playing = true;
    lastTs = null;
    raf = requestAnimationFrame(tick);
    startAudio();
  }

  function pause() {
    playing = false;
    cancelAnimationFrame(raf);
    music.stop();
  }

  function setMuted(value) {
    muted = Boolean(value);
    if (muted) music.stop();
    else startAudio();
    return muted;
  }

  resize();
  if (typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(resize);
    observer.observe(container);
  } else {
    resizeHandler = () => resize();
    window.addEventListener('resize', resizeHandler);
  }

  return {
    canvas,
    play,
    pause,
    seek(time) {
      elapsed = clamp(Number(time) || 0, 0, Math.max(0, duration - 0.01));
      drawFrame(elapsed);
    },
    setMuted,
    get muted() { return muted; },
    get hasAudio() { return music.hasMusic; },
    destroy() {
      pause();
      if (observer) observer.disconnect();
      if (resizeHandler) window.removeEventListener('resize', resizeHandler);
      canvas.remove();
    },
  };
}
