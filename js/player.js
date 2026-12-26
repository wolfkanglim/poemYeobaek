/* 시 영상 플레이어 — 캔버스 2D 시 영상과 업로드한 로컬 동영상을 같은 API로 재생합니다. */

import { resolveVideoSource, resolveBackgroundSource, resolveAudioSource, isCustomAudio, hasVideoSource } from './media.js';
import { drawScreenFx } from './screenfx.js';

const FONT_FAMILIES = {
  serif: '"Noto Serif KR", Georgia, serif',
  sans: '"Noto Sans KR", system-ui, sans-serif',
  batang: '"Gowun Batang", "Noto Serif KR", serif',
  dodum: '"Gowun Dodum", "Noto Sans KR", sans-serif',
  nanumMyeongjo: '"Nanum Myeongjo", "Noto Serif KR", serif',
  nanumGothic: '"Nanum Gothic", "Noto Sans KR", sans-serif',
  songMyung: '"Song Myung", "Noto Serif KR", serif',
  hahmlet: '"Hahmlet", "Noto Serif KR", serif',
  jejuMyeongjo: '"Jeju Myeongjo", "Noto Serif KR", serif',
  jejuHallasan: '"Jeju Hallasan", "Noto Serif KR", serif',
  ibmPlex: '"IBM Plex Sans KR", "Noto Sans KR", sans-serif',
  gothicA1: '"Gothic A1", "Noto Sans KR", sans-serif',
  nanumCoding: '"Nanum Gothic Coding", "Noto Sans KR", monospace',
  nanumPen: '"Nanum Pen Script", "Gowun Dodum", cursive',
  nanumBrush: '"Nanum Brush Script", "Gowun Dodum", cursive',
  gaegu: '"Gaegu", "Gowun Dodum", cursive',
  gamjaFlower: '"Gamja Flower", "Gowun Dodum", cursive',
  hiMelody: '"Hi Melody", "Gowun Dodum", cursive',
  poorStory: '"Poor Story", "Gowun Dodum", cursive',
  cuteFont: '"Cute Font", "Gowun Dodum", cursive',
  dongle: '"Dongle", "Gowun Dodum", sans-serif',
  gugi: '"Gugi", "Gowun Dodum", cursive',
  dokdo: '"Dokdo", "Gowun Dodum", cursive',
  kirangHaerang: '"Kirang Haerang", "Gowun Dodum", cursive',
  singleDay: '"Single Day", "Gowun Dodum", cursive',
  yeonSung: '"Yeon Sung", "Gowun Dodum", cursive',
  stylish: '"Stylish", "Gowun Dodum", sans-serif',
  sunflower: '"Sunflower", "Gowun Dodum", sans-serif',
  blackHanSans: '"Black Han Sans", "Noto Sans KR", sans-serif',
  doHyeon: '"Do Hyeon", "Noto Sans KR", sans-serif',
  jua: '"Jua", "Gowun Dodum", sans-serif',
  diphylleia: '"Diphylleia", "Noto Serif KR", serif',
  moiraiOne: '"Moirai One", "Noto Serif KR", serif',
  gasoekOne: '"Gasoek One", "Noto Sans KR", sans-serif',
  bagelFatOne: '"Bagel Fat One", "Noto Sans KR", sans-serif',
  orbit: '"Orbit", "Noto Sans KR", sans-serif',
};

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

/** 예전 효과 이름은 새 텍스트 효과 목록에 맞춰 자연스럽게 이어 줍니다. */
const EFFECT_ALIASES = { fade: 'fadeUp', parallax: 'wave' };

function normalizeEffect(value) {
  const name = String(value || '').trim();
  if (!name) return 'fadeUp';
  return EFFECT_ALIASES[name] || name;
}

const VALID_ALIGNS = new Set(['left', 'center', 'right', 'justify', 'pre']);

function normalizeAlign(value) {
  const name = String(value || '').trim();
  return VALID_ALIGNS.has(name) ? name : 'center';
}

function resolveFontSize(value, fallback, min = 8, max = 120) {
  const size = Number(value);
  return Number.isFinite(size) && size > 0 ? clamp(size, min, max) : fallback;
}

const SILENT_MUSIC = new Set(['', 'none', 'off', 'silent']);

/** 영상 시작·본문·끝맺음과 페이드 아웃 타이밍(초). 미리보기·MP4 녹화가 같은 값을 씁니다. */
export const PLAYER_TIMING = {
  INTRO_HOLD: 2.0,
  INTRO_MOVE: 0.9,
  BODY_DELAY: 3.0,
  OUTRO_HOLD: 3.0,
  OUTRO_MOVE: 0.9,
  MUSIC_FADEOUT: 3.0,
  VIDEO_FADEOUT: 3.0,
};
/** 종료 순서: 먼저 MUSIC_FADEOUT 동안 음악을 끄고, 그 후 VIDEO_FADEOUT 동안 화면을 검게 하여 종료합니다. */
export const END_FADEOUT = PLAYER_TIMING.MUSIC_FADEOUT + PLAYER_TIMING.VIDEO_FADEOUT;
export const PLAY_FIXED_EXTRA = PLAYER_TIMING.INTRO_HOLD
  + PLAYER_TIMING.INTRO_MOVE
  + PLAYER_TIMING.BODY_DELAY
  + PLAYER_TIMING.OUTRO_HOLD
  + PLAYER_TIMING.OUTRO_MOVE
  + END_FADEOUT;

const CONTROLLER_ICONS = {
  previous: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 6h2.2v12H6zM18 6v12L9.2 12z" fill="currentColor"/></svg>',
  next: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M15.8 6H18v12h-2.2zM6 6v12l8.8-6z" fill="currentColor"/></svg>',
  play: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7 5h4v14H7zM13 5h4v14h-4z" fill="currentColor"/></svg>',
  soundOn: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M3 9v6h4l5 4V5L7 9H3z" fill="currentColor"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  soundOff: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M3 9v6h4l5 4V5L7 9H3z" fill="currentColor"/><path d="m16 9 5 6M21 9l-5 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  loop: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M17 2l4 4-4 4M7 22l-4-4 4-4" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/><path d="M3 11V9a4 4 0 0 1 4-4h14M21 13v2a4 4 0 0 1-4 4H3" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>',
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

export function createAmbient(kind) {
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
    stop(seconds = 0.08) {
      const fade = Math.max(0.05, Number(seconds) || 0.08);
      try {
        master.gain.cancelScheduledValues(ctx.currentTime);
        master.gain.setValueAtTime(master.gain.value, ctx.currentTime);
        master.gain.linearRampToValueAtTime(0, ctx.currentTime + fade);
        setTimeout(() => {
          nodes.forEach((node) => { try { node.stop(); } catch { /* noop */ } });
          try { ctx.close(); } catch { /* noop */ }
        }, Math.max(150, fade * 1000 + 70));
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
  let resolvedUrl = '';
  let resolving = false;
  let wantsPlay = false;

  let fadeTimer = 0;
  function clearFade() { if (fadeTimer) { clearInterval(fadeTimer); fadeTimer = 0; } }
  /** 영상 재생 중에만 반복 재생하고, 멈출 때는 루프까지 해제해 완전히 종료합니다. */
  function haltAudio(el) {
    el.loop = false;
    try {
      el.pause();
      el.currentTime = 0;
    } catch { /* noop */ }
    el.volume = volume;
  }
  function playAudio() {
    if (!resolvedUrl) return;
    if (!audioEl) {
      audioEl = new Audio(resolvedUrl);
      audioEl.volume = 0;
    }
    audioEl.loop = true;
    const result = audioEl.play();
    if (result && typeof result.catch === 'function') result.catch(() => { /* autoplay blocked */ });
  }
  function rampAudio(target, seconds, onDone) {
    if (!audioEl) { if (onDone) onDone(); return; }
    clearFade();
    const sec = Math.max(0.1, Number(seconds) || 1);
    const startVol = Math.max(0, Math.min(1, audioEl.volume));
    const endVol = Math.max(0, Math.min(1, target));
    const steps = Math.max(10, Math.round(sec * 30));
    let i = 0;
    fadeTimer = setInterval(() => {
      i += 1;
      const t = Math.min(1, i / steps);
      audioEl.volume = startVol + (endVol - startVol) * t;
      if (t >= 1) {
        clearFade();
        if (onDone) onDone();
      }
    }, (sec * 1000) / steps);
  }

  return {
    hasMusic: Boolean(music),
    start() {
      if (!music) return;
      wantsPlay = true;
      if (music.startsWith('ambient:')) {
        if (!ambient) ambient = createAmbient(music.slice('ambient:'.length));
        return;
      }
      if (resolvedUrl) {
        const wasPaused = !audioEl || audioEl.paused;
        playAudio();
        if (wasPaused) { audioEl.volume = 0; rampAudio(volume, 2.0); }
        else { clearFade(); audioEl.volume = volume; }
        return;
      }
      if (resolving) return;
      if (!isCustomAudio(music)) {
        resolvedUrl = music;
        playAudio();
        audioEl.volume = 0;
        rampAudio(volume, 2.0);
        return;
      }
      resolving = true;
      resolveAudioSource(music).then((url) => {
        resolving = false;
        if (!url) return;
        resolvedUrl = url;
        if (wantsPlay) {
          playAudio();
          if (audioEl) { audioEl.volume = 0; rampAudio(volume, 2.0); }
        }
      }).catch(() => { resolving = false; });
    },
    fadeOut(seconds = 2) {
      wantsPlay = false;
      const sec = Math.max(0.2, Number(seconds) || 2);
      if (ambient) { ambient.stop(); ambient = null; }
      if (audioEl) {
        const el = audioEl;
        rampAudio(0, sec, () => { haltAudio(el); });
      }
    },
    stop() {
      wantsPlay = false;
      clearFade();
      if (ambient) { ambient.stop(); ambient = null; }
      if (audioEl) haltAudio(audioEl);
    },
  };
}

function drawCover(ctx, media, width, height, offsetX) {
  const mediaWidth = media.videoWidth || media.naturalWidth || media.width || 1;
  const mediaHeight = media.videoHeight || media.naturalHeight || media.height || 1;
  const scale = Math.max(width / mediaWidth, height / mediaHeight) * 1.04;
  const drawWidth = mediaWidth * scale;
  const drawHeight = mediaHeight * scale;
  const x = (width - drawWidth) / 2 + offsetX;
  const y = (height - drawHeight) / 2;
  ctx.drawImage(media, x, y, drawWidth, drawHeight);
}

// 연이 바뀔 때 이전 배경이 사라지고 다음 배경이 나타나는 페이드 시간(초)
const BACKGROUND_FADE_SECONDS = 0.7;

function isBackgroundReady(media) {
  return Boolean(media && (media.tagName !== 'VIDEO' || media.readyState >= 2));
}

function drawBackgroundLayer(ctx, media, width, height, opacity, offsetX) {
  if (!media || opacity <= 0) return;
  if (media.tagName === 'VIDEO' && media.readyState < 2) return;
  ctx.save();
  ctx.globalAlpha = clamp(opacity, 0, 1);
  drawCover(ctx, media, width, height, offsetX);
  ctx.restore();
}

// 영상 속 제목·지은이·본문 뒤에 깔리는 검은색 그라디언트 배경의 가운데 불투명도
const TEXT_BACKDROP_OPACITY = 0.52;

/**
 * 글자 뒤에 가장자리로 갈수록 투명해지는 검은색 그라디언트 배경을 그립니다.
 * 글자 영역은 중간 정도의 불투명도로 채워지고 바깥은 부드럽게 퍼집니다.
 */
function drawTextBackdrop(ctx, centerX, centerY, textWidth, textHeight) {
  const padX = Math.max(12, textHeight * 1.1);
  const padY = Math.max(6, textHeight * 0.3);
  const plateau = 0.56;
  const radiusX = Math.max(1, (textWidth / 2 + padX) / plateau);
  const radiusY = Math.max(1, (textHeight / 2 + padY) / plateau);

  ctx.save();
  ctx.translate(centerX, centerY);
  ctx.scale(radiusX, radiusY);
  const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  gradient.addColorStop(0, `rgba(0, 0, 0, ${TEXT_BACKDROP_OPACITY})`);
  gradient.addColorStop(plateau, `rgba(0, 0, 0, ${TEXT_BACKDROP_OPACITY * 0.94})`);
  gradient.addColorStop(0.78, `rgba(0, 0, 0, ${TEXT_BACKDROP_OPACITY * 0.42})`);
  gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** 글자에 드리우는 그림자. */
function applyTextShadow(ctx, fontSize) {
  ctx.shadowColor = 'rgba(0, 0, 0, 0.82)';
  ctx.shadowBlur = Math.max(6, fontSize * 0.45);
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = Math.max(1, fontSize * 0.1);
}

function clearTextShadow(ctx) {
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;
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

function fillPill(ctx, x, y, width, height, color) {
  if (width <= 0 || height <= 0) return;
  const radius = Math.min(height / 2, width / 2);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x + radius, y + radius, radius, Math.PI, Math.PI * 1.5);
  ctx.arc(x + width - radius, y + radius, radius, Math.PI * 1.5, Math.PI * 2);
  ctx.arc(x + width - radius, y + height - radius, radius, 0, Math.PI * 0.5);
  ctx.arc(x + radius, y + height - radius, radius, Math.PI * 0.5, Math.PI);
  ctx.closePath();
  ctx.fill();
}

/** 포트레이트 영상 하단에 재생 시간에 맞춰 실시간으로 채워지는 시간 진행 바를 그립니다. */
function drawTimeProgressBar(ctx, width, height, current, duration) {
  if (!duration || duration <= 0) return;
  const ratio = clamp(current / duration, 0, 1);
  const padX = width * 0.07;
  const barWidth = Math.max(60, width - padX * 2);
  const barHeight = Math.max(3, Math.round(width * 0.007));
  const barY = height - Math.max(34, Math.round(height * 0.045)) - barHeight;
  const timeSize = Math.max(11, Math.round(width * 0.022));
  const labelY = barY - timeSize * 0.8 - 8;

  ctx.save();
  fillPill(ctx, padX, barY, barWidth, barHeight, 'rgba(255, 255, 255, 0.24)');
  fillPill(ctx, padX, barY, barWidth * ratio, barHeight, '#c9ad72');

  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.font = `500 ${timeSize}px "Noto Sans KR", "Apple SD Gothic Neo", sans-serif`;
  ctx.fillStyle = 'rgba(236, 230, 218, 0.92)';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
  ctx.shadowBlur = 4;
  ctx.fillText(`${formatClock(current)} / ${formatClock(duration)}`, padX + barWidth, labelY);
  ctx.restore();
}

/**
 * 영상/캔버스 바로 아래에 표시되는 공통 플레이어 컨트롤러를 생성·부착합니다.
 */
function attachVideoController(container, options = {}, adapter = {}) {
  const alwaysShowControls = Boolean(options.alwaysShowControls);
  const controller = document.createElement('div');
  controller.className = 'video-controller';
  controller.setAttribute('role', 'group');
  controller.setAttribute('aria-label', '동영상 컨트롤러');

  const progressWrap = document.createElement('div');
  progressWrap.className = 'video-controller__progress';

  const row = document.createElement('div');
  row.className = 'video-controller__row';

  function controllerButton(action, icon, label) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'video-controller__btn';
    button.dataset.action = action;
    button.innerHTML = icon;
    button.setAttribute('aria-label', label);
    button.title = label;
    return button;
  }

  const prevBtn = controllerButton('previous', CONTROLLER_ICONS.previous, '이전 영상');
  const playBtn = controllerButton('play', CONTROLLER_ICONS.play, '재생');
  const nextBtn = controllerButton('next', CONTROLLER_ICONS.next, '다음 영상');
  const muteBtn = controllerButton('mute', CONTROLLER_ICONS.soundOn, '소리 끄기');
  const loopBtn = controllerButton('loop', CONTROLLER_ICONS.loop, '반복 재생');
  prevBtn.disabled = typeof options.onPrevious !== 'function';
  nextBtn.disabled = typeof options.onNext !== 'function';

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

  const expandBtn = typeof options.onExpand === 'function'
    ? controllerButton('expand', CONTROLLER_ICONS.expand, '시 전문 보기')
    : null;

  progressWrap.append(seek, timeEl);
  row.append(prevBtn, playBtn, nextBtn, muteBtn, loopBtn);
  if (expandBtn) row.appendChild(expandBtn);
  controller.append(progressWrap, row);
  container.appendChild(controller);
  container.classList.add('has-video-controller');

  let controlsVisible = alwaysShowControls;
  let seeking = false;
  let hideTimer = null;
  let destroyed = false;

  function clearHideTimer() {
    if (hideTimer) {
      clearTimeout(hideTimer);
      hideTimer = null;
    }
  }

  function armHideTimer() {
    clearHideTimer();
    if (alwaysShowControls || !controlsVisible || destroyed || !adapter.isPlaying()) return;
    hideTimer = setTimeout(() => {
      hideTimer = null;
      if (controller.matches(':hover') || controller.contains(document.activeElement)) return;
      setControlsVisible(false);
    }, 2800);
  }

  function setControlsVisible(next) {
    controlsVisible = alwaysShowControls ? true : Boolean(next);
    controller.classList.toggle('is-visible', controlsVisible);
    container.classList.toggle('is-controls-visible', controlsVisible);
    if (controlsVisible) armHideTimer();
    else clearHideTimer();
  }

  function updatePlayButton() {
    const playing = Boolean(adapter.isPlaying());
    playBtn.innerHTML = playing ? CONTROLLER_ICONS.pause : CONTROLLER_ICONS.play;
    playBtn.setAttribute('aria-label', playing ? '일시정지' : '재생');
    playBtn.title = playing ? '일시정지' : '재생';
  }

  function updateMuteButton() {
    const isMuted = Boolean(adapter.isMuted());
    muteBtn.innerHTML = isMuted ? CONTROLLER_ICONS.soundOff : CONTROLLER_ICONS.soundOn;
    muteBtn.classList.toggle('is-off', isMuted);
    muteBtn.setAttribute('aria-pressed', String(!isMuted));
    muteBtn.setAttribute('aria-label', isMuted ? '소리 켜기' : '소리 끄기');
    muteBtn.title = isMuted ? '소리 켜기' : '소리 끄기';
  }

  function updateLoopButton() {
    const isLoop = Boolean(adapter.isLoop());
    const label = isLoop ? '반복 재생 끄기' : '반복 재생 켜기';
    loopBtn.classList.toggle('is-active', isLoop);
    loopBtn.setAttribute('aria-pressed', String(isLoop));
    loopBtn.setAttribute('aria-label', label);
    loopBtn.title = label;
  }

  function updateTimeline() {
    const rawDuration = Number(adapter.getDuration());
    const duration = Number.isFinite(rawDuration) && rawDuration > 0 ? rawDuration : 0;
    const rawTime = Number(adapter.getTime());
    const current = Number.isFinite(rawTime) && rawTime > 0 ? rawTime : 0;
    const progress = duration ? clamp((current / duration) * 100, 0, 100) : 0;
    if (!seeking) seek.value = String(progress);
    seek.style.setProperty('--seek-progress', `${progress.toFixed(2)}%`);
    seek.disabled = !duration;
    timeEl.textContent = `${formatClock(current)} / ${formatClock(duration)}`;
  }

  // 컨트롤러 조작은 영상 클릭과 캐러셀 키보드 이동으로 번지지 않게 막습니다.
  ['click', 'dblclick', 'pointerdown', 'keydown'].forEach((type) => {
    controller.addEventListener(type, (event) => event.stopPropagation());
  });

  playBtn.addEventListener('click', () => {
    adapter.onTogglePlay();
    updatePlayButton();
    armHideTimer();
  });

  prevBtn.addEventListener('click', () => {
    if (typeof options.onPrevious === 'function') options.onPrevious();
  });

  nextBtn.addEventListener('click', () => {
    if (typeof options.onNext === 'function') options.onNext();
  });

  muteBtn.addEventListener('click', () => {
    adapter.onToggleMute();
    updateMuteButton();
  });

  loopBtn.addEventListener('click', () => {
    adapter.onToggleLoop();
    updateLoopButton();
  });

  seek.addEventListener('input', () => {
    const rawDuration = Number(adapter.getDuration());
    const duration = Number.isFinite(rawDuration) && rawDuration > 0 ? rawDuration : 0;
    if (!duration) return;
    adapter.onSeek((Number(seek.value) / 100) * duration);
    updateTimeline();
  });
  seek.addEventListener('pointerdown', () => { seeking = true; });
  ['pointerup', 'pointercancel', 'change'].forEach((type) => {
    seek.addEventListener(type, () => { seeking = false; });
  });

  if (expandBtn) {
    expandBtn.addEventListener('click', () => {
      if (!alwaysShowControls) setControlsVisible(false);
      options.onExpand();
    });
  }

  const onPointerMove = () => { if (controlsVisible) armHideTimer(); };
  container.addEventListener('pointermove', onPointerMove);

  controller.addEventListener('pointerenter', clearHideTimer);
  controller.addEventListener('pointerleave', armHideTimer);
  controller.addEventListener('focusin', clearHideTimer);
  controller.addEventListener('focusout', (event) => {
    if (!controller.contains(event.relatedTarget)) armHideTimer();
  });

  updatePlayButton();
  updateMuteButton();
  updateLoopButton();
  updateTimeline();
  setControlsVisible(controlsVisible);

  return {
    element: controller,
    get visible() { return controlsVisible; },
    show() { setControlsVisible(true); },
    hide() { setControlsVisible(false); },
    armHideTimer,
    clearHideTimer,
    updatePlayButton,
    updateMuteButton,
    updateLoopButton,
    updateTimeline,
    destroy() {
      destroyed = true;
      clearHideTimer();
      container.removeEventListener('pointermove', onPointerMove);
      controller.remove();
      container.classList.remove('has-video-controller', 'is-controls-visible');
    },
  };
}

/**
 * 업로드한 동영상 파일을 <video>로 재생하고, 시 배경 음악을 함께 흘려보냅니다.
 * 영상 바로 아래 컨트롤러에서 이전/다음·재생·소리·반복·진행/시간·확대를 제어합니다.
 */
function createUploadedVideoPlayer(container, item, options = {}) {
  const media = item.media || {};
  const style = item.style || {};
  const stage = document.createElement('div');
  stage.className = 'poem-player-stage';
  const video = document.createElement('video');
  video.className = 'poem-video';
  let loopEnabled = options.loop === true;
  video.loop = loopEnabled;
  video.playsInline = true;
  video.preload = 'metadata';
  video.setAttribute('playsinline', '');
  video.setAttribute('aria-label', `${item.title || '시'} 업로드 동영상`);
  if (media.thumbnail) video.poster = media.thumbnail;
  stage.appendChild(video);
  container.appendChild(stage);

  // 업로드 시 확인한 오디오 트랙 정보를 우선 사용하고, 영상 소리가 있으면 음악을 살짝 낮춥니다.
  // 스튜디오에서 만든 MP4는 배경음악이 파일 안에 이미 들어 있으므로 별도로 겹쳐 재생하지 않습니다.
  let videoHasAudio = media.hasAudio !== false;
  let muted = options.muted === true;
  video.muted = muted;
  const music = createMusic(media.musicEmbedded ? {} : style, { volume: videoHasAudio ? 0.24 : 0.35 });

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

  const alwaysShowControls = Boolean(options.alwaysShowControls);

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
    controller.updateMuteButton();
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
  }

  const controller = attachVideoController(container, options, {
    isPlaying: () => !video.paused && !video.ended,
    isMuted: () => muted,
    isLoop: () => loopEnabled,
    getTime: () => video.currentTime,
    getDuration: () => video.duration,
    onTogglePlay: togglePlayback,
    onToggleMute: () => applyMuted(!muted),
    onToggleLoop: () => {
      loopEnabled = !loopEnabled;
      video.loop = loopEnabled;
    },
    onSeek: (time) => { video.currentTime = time; },
  });

  video.addEventListener('click', (event) => {
    event.stopPropagation();
    // 캐러셀처럼 클릭 시 큰 화면 팝업으로 여는 경우를 지원합니다.
    if (typeof options.onVideoClick === 'function') {
      if (!alwaysShowControls) controller.hide();
      options.onVideoClick();
      return;
    }
    // 컨트롤러가 항상 보이는 경우에는 YouTube처럼 화면 클릭으로 재생/일시정지를 전환합니다.
    if (alwaysShowControls) {
      togglePlayback();
      return;
    }
    if (controller.visible) controller.hide();
    else controller.show();
  });

  // timeupdate만 사용하면 약 250ms 간격으로 끊기므로 재생 중에는 매 프레임 진행 바를 맞춥니다.
  let timelineRaf = 0;
  function stopTimelineSync() {
    if (timelineRaf) {
      cancelAnimationFrame(timelineRaf);
      timelineRaf = 0;
    }
  }
  function syncTimeline() {
    timelineRaf = 0;
    if (destroyed || video.paused || video.ended) return;
    controller.updateTimeline();
    timelineRaf = requestAnimationFrame(syncTimeline);
  }
  function startTimelineSync() {
    stopTimelineSync();
    if (!destroyed) timelineRaf = requestAnimationFrame(syncTimeline);
  }

  video.addEventListener('loadedmetadata', () => { updateAudioFlag(); controller.updateTimeline(); });
  video.addEventListener('durationchange', controller.updateTimeline);
  video.addEventListener('timeupdate', controller.updateTimeline);
  video.addEventListener('playing', updateAudioFlag);
  video.addEventListener('play', () => { controller.updatePlayButton(); controller.armHideTimer(); startTimelineSync(); });
  video.addEventListener('pause', () => { controller.updatePlayButton(); controller.clearHideTimer(); stopTimelineSync(); });
  video.addEventListener('ended', () => {
    // 영상이 끝나면 별도 배경음악의 루프 재생도 함께 멈춥니다.
    wantsPlay = false;
    music.stop();
    controller.updatePlayButton();
    controller.clearHideTimer();
    stopTimelineSync();
    controller.updateTimeline();
  });
  video.addEventListener('volumechange', controller.updateMuteButton);
  video.addEventListener('canplay', () => { if (wantsPlay && !destroyed) safePlay(); });

  resolveVideoSource(media).then((url) => {
    if (!url || destroyed) return;
    video.src = url;
    if (wantsPlay) safePlay();
    controller.updateTimeline();
  }).catch(() => { /* 저장된 파일이 없거나 읽지 못하면 컨트롤만 남습니다. */ });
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
    showControls() { controller.show(); },
    hideControls() { controller.hide(); },
    get muted() { return muted; },
    get hasAudio() { return music.hasMusic || videoHasAudio; },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      wantsPlay = false;
      stopTimelineSync();
      video.pause();
      music.stop();
      video.removeAttribute('src');
      try { video.load(); } catch { /* noop */ }
      controller.destroy();
      video.remove();
      stage.remove();
    },
  };
}

/**
 * @param {HTMLElement} container
 * @param {{title?: string, body?: string, style?: object, media?: object}} item
 * @param {{muted?: boolean, author?: string, emptyMessage?: string}} options
 */
export function createPlayer(container, item, options = {}) {
  if (item.media && hasVideoSource(item.media)) return createUploadedVideoPlayer(container, item, options);

  const style = item.style || {};
  const showTimeBar = options.showTimeBar === true
    || (options.showTimeBar !== false && item.type === 'card');

  const { INTRO_HOLD, INTRO_MOVE, BODY_DELAY, OUTRO_HOLD, OUTRO_MOVE, MUSIC_FADEOUT } = PLAYER_TIMING;
  const effect = normalizeEffect(style.effect);
  const screenFxState = { particles: null, type: '', count: 0, w: 0, h: 0 };
  const textAlign = normalizeAlign(style.align);
  const fontFamily = FONT_FAMILIES[style.font] || FONT_FAMILIES.serif;
  let title = String(item.title || '제목 없는 시');
  let author = String(options.author || '');

  // 빈 줄(한 줄 이상)을 기준으로 연(stanza)을 나누고, 연이 바뀔 때 다음 배경으로 순환합니다.
  // 빈 줄은 화면 배치에서도 한 줄 높이의 여백으로 유지합니다.
  let lines = [];
  let lineStanzas = [];
  let layoutRows = [];
  let lineSchedule = []; // {start, enter, hold, exit, end, stanza, chars}
  function buildLineSchedule() {
    lineSchedule = [];
    const enter = 0.45;
    const exit = 0.8;
    const gapBetweenStanzas = 1.0;
    let t = 0;
    for (let i = 0; i < lines.length; i += 1) {
      if (i > 0 && (lineStanzas[i] || 0) !== (lineStanzas[i - 1] || 0)) t += gapBetweenStanzas;
      const chars = Array.from(String(lines[i] || '').replace(/\s+/g, '')).length;
      const hold = Math.max(0.6, chars * 0.45);
      const start = t;
      const end = start + enter + hold + exit;
      lineSchedule.push({ start, enter, hold, exit, end, stanza: lineStanzas[i] || 0, chars });
      t = end;
    }
  }
  function scheduledBodyDuration() {
    if (!lineSchedule.length) return 4;
    return Math.max(4, lineSchedule[lineSchedule.length - 1].end);
  }
  function setBodyText(body) {
    lines = [];
    lineStanzas = [];
    layoutRows = [];
    const preserveWhitespace = textAlign === 'pre';
    let stanza = 0;
    let pendingStanzaBreak = false;
    String(body || '').split(/\r?\n/).forEach((raw) => {
      const normalized = preserveWhitespace ? raw.replace(/\t/g, '    ') : raw.trim();
      if (!normalized.trim()) {
        if (lines.length) pendingStanzaBreak = true;
        return;
      }
      if (pendingStanzaBreak && lines.length) {
        stanza += 1;
        pendingStanzaBreak = false;
      }
      lines.push(normalized);
      lineStanzas.push(stanza);
    });
    layoutRows = lines.map((line, index) => ({ text: line, visibleIndex: index }));
    buildLineSchedule();
  }
  setBodyText(item.body);
  const isSingleLinePlayback = options.singleLine !== false && effect !== 'marquee' && textAlign !== 'pre';
  const baseBodyDuration = scheduledBodyDuration();
  const bodyDuration = isSingleLinePlayback
    ? clamp(Number(style.duration) || baseBodyDuration, 4, 120)
    : clamp(Number(style.duration) || 12, 4, 120);
  const scheduleScale = (isSingleLinePlayback && baseBodyDuration > 0) ? (bodyDuration / baseBodyDuration) : 1;
  function schedAt(i) {
    const s = lineSchedule[i];
    if (!s) return null;
    if (scheduleScale === 1) return s;
    return { ...s, start: s.start * scheduleScale, enter: s.enter * scheduleScale, hold: s.hold * scheduleScale, exit: s.exit * scheduleScale, end: s.end * scheduleScale };
  }
  const duration = INTRO_HOLD + INTRO_MOVE + BODY_DELAY + bodyDuration + OUTRO_HOLD + OUTRO_MOVE + MUSIC_FADEOUT;


  const backgroundSources = (Array.isArray(style.backgrounds) ? style.backgrounds : [])
    .map((source) => String(source || '').trim())
    .filter(Boolean);
  const fallbackBackground = String(style.background || '').trim();
  if (!backgroundSources.length && fallbackBackground) backgroundSources.push(fallbackBackground);

  const showControls = Boolean(options.showControls);
  const stage = showControls ? document.createElement('div') : null;
  if (stage) {
    stage.className = 'poem-player-stage';
    container.appendChild(stage);
  }
  const canvasHost = stage || container;

  const canvas = document.createElement('canvas');
  canvas.className = 'poem-canvas';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', `${title} 시 영상`);
  canvasHost.appendChild(canvas);
  const ctx = canvas.getContext('2d');

  let cssWidth = 1;
  let cssHeight = 1;
  let playing = false;
  let muted = options.muted === true;
  let loopEnabled = options.loop === true;
  let elapsed = 0;
  let lastTs = null;
  let raf = 0;
  const music = createMusic(style);
  let musicStarted = false;
  let musicFadingOut = false;
  let observer = null;
  let resizeHandler = null;
  let destroyed = false;
  let controller = null;

  const backgroundMedia = new Array(backgroundSources.length).fill(null);
  const backgroundVideos = new Map();
  let activeBackgroundIndex = -1;
  let wrapFadeActive = false;

  function playBackgroundVideo(video) {
    try {
      const result = video.play();
      if (result && typeof result.catch === 'function') result.catch(() => { /* 자동재생 차단 시 무시 */ });
    } catch { /* 재생할 수 없는 상태는 무시 */ }
  }

  function pauseBackgroundVideos() {
    backgroundVideos.forEach((video) => {
      try { video.pause(); } catch { /* noop */ }
    });
  }

  /** 현재 시간이 속한 연과 그 연의 첫 줄 위치를 찾습니다. */
  function stanzaAt(time) {
    const total = Math.max(bodyDuration, 0.0001);
    const clampedTime = clamp(time, 0, Math.max(0, total - 0.0001));
    if (isSingleLinePlayback && lineSchedule.length) {
      let lineIndex = lineSchedule.length - 1;
      for (let i = 0; i < lineSchedule.length; i += 1) {
        const s = schedAt(i);
        if (clampedTime < s.end || i === lineSchedule.length - 1) { lineIndex = i; break; }
      }
      const stanzaIndex = lineStanzas[lineIndex] || 0;
      let startLine = lineIndex;
      while (startLine > 0 && (lineStanzas[startLine - 1] || 0) === stanzaIndex) startLine -= 1;
      let endLine = lineIndex;
      while (endLine + 1 < lines.length && (lineStanzas[endLine + 1] || 0) === stanzaIndex) endLine += 1;
      const stanzaStart = schedAt(startLine)?.start ?? 0;
      const stanzaEnd = schedAt(endLine)?.end ?? (stanzaStart + 1);
      const perLine = Math.max(0.001, (stanzaEnd - stanzaStart) / Math.max(1, (endLine - startLine + 1)));
      return { clampedTime, perLine, lineIndex, stanzaIndex, startLine, stanzaStart, stanzaEnd };
    }
    const count = Math.max(lines.length, 1);
    const perLine = total / count;
    const lineIndex = clamp(Math.floor(clampedTime / perLine), 0, Math.max(lines.length - 1, 0));
    const stanzaIndex = lineStanzas[lineIndex] || 0;
    let startLine = lineIndex;
    while (startLine > 0 && (lineStanzas[startLine - 1] || 0) === stanzaIndex) startLine -= 1;
    const stanzaStart = startLine * perLine;
    return { clampedTime, perLine, lineIndex, stanzaIndex, startLine, stanzaStart, stanzaEnd: stanzaStart + perLine };
  }
  /**
   * 현재 그려야 할 배경과 페이드 전환 정보를 돌려줍니다.
   * 빈 줄로 연이 바뀌면 이전 배경에서 다음 배경으로 크로스페이드하고,
   * 다음 배경이 없으면 나머지 연산으로 첫 번째 배경으로 돌아갑니다.
   */
  function backgroundFrameAt(time) {
    const count = backgroundSources.length;
    if (!count) return { index: -1, previousIndex: -1, progress: 1 };
    if (!lines.length) return { index: 0, previousIndex: -1, progress: 1 };

    const bodyTime = clamp(time - (INTRO_HOLD + INTRO_MOVE + BODY_DELAY), 0, bodyDuration);
    const st = stanzaAt(bodyTime);
    const { clampedTime, perLine, stanzaIndex, startLine } = st;
    const stanzaStart = Number.isFinite(st.stanzaStart) ? st.stanzaStart : (startLine * perLine);
    const index = stanzaIndex % count;
    const fadeDuration = Math.min(BACKGROUND_FADE_SECONDS, perLine * 0.5, 1.2);

    if (startLine > 0) {
      const sinceStanzaStart = clampedTime - stanzaStart;
      if (sinceStanzaStart < fadeDuration) {
        const previousIndex = (lineStanzas[startLine - 1] || 0) % count;
        if (previousIndex !== index) {
          return {
            index,
            previousIndex,
            progress: clamp(sinceStanzaStart / Math.max(0.001, fadeDuration), 0, 1),
          };
        }
      }
    } else if (wrapFadeActive && clampedTime < fadeDuration) {
      const previousIndex = (lineStanzas[lines.length - 1] || 0) % count;
      if (previousIndex !== index) {
        return {
          index,
          previousIndex,
          progress: clamp(clampedTime / Math.max(0.001, fadeDuration), 0, 1),
        };
      }
    }

    if (clampedTime >= fadeDuration) wrapFadeActive = false;
    return { index, previousIndex: -1, progress: 1 };
  }

  /** 페이드 중에는 이전·다음 배경의 동영상을 함께 재생하고, 끝나면 이전 동영상을 멈춰 처음으로 되돌립니다. */
  function syncBackgroundVideos(frame, options = {}) {
    const visible = new Set();
    if (frame.index >= 0) visible.add(frame.index);
    if (frame.previousIndex >= 0) visible.add(frame.previousIndex);
    const currentChanged = frame.index !== activeBackgroundIndex;
    activeBackgroundIndex = frame.index;

    backgroundVideos.forEach((video, videoIndex) => {
      if (!visible.has(videoIndex)) {
        try { video.pause(); } catch { /* noop */ }
        try {
          if (video.readyState >= 1 && video.currentTime > 0.01) video.currentTime = 0;
        } catch { /* noop */ }
        return;
      }
      if (videoIndex === frame.index && currentChanged) {
        try {
          if (video.currentTime > 0.01) video.currentTime = 0;
        } catch { /* 메타데이터 로드 전에는 무시 */ }
      }
      if (playing && (options.force || currentChanged)) playBackgroundVideo(video);
    });
  }

  // 배경 값은 일반 URL · 업로드한 이미지(bg:...) · 업로드한 동영상(bg:...)을 모두 지원합니다.
  backgroundSources.forEach((source, index) => {
    resolveBackgroundSource(source).then((resolved) => {
      if (!resolved || destroyed) return;
      if (resolved.kind === 'video') {
        const video = document.createElement('video');
        video.className = 'poem-bg-video';
        video.muted = true;
        video.loop = true;
        video.playsInline = true;
        video.preload = 'auto';
        if (options.crossOrigin) video.crossOrigin = options.crossOrigin;
        video.setAttribute('playsinline', '');
        video.setAttribute('aria-hidden', 'true');
        video.addEventListener('loadeddata', () => {
          if (destroyed) return;
          backgroundMedia[index] = video;
          // 현재 연의 배경으로 쓰이는 동영상이면 준비되는 즉시 재생합니다.
          const frame = backgroundFrameAt(elapsed);
          if (index === frame.index) activeBackgroundIndex = -1;
          drawFrame(elapsed);
          if (playing && index === frame.previousIndex) playBackgroundVideo(video);
        });
        video.addEventListener('error', () => {
          if (backgroundMedia[index] === video) backgroundMedia[index] = null;
        });
        video.src = resolved.url;
        canvasHost.appendChild(video);
        backgroundVideos.set(index, video);
      } else {
        const image = new Image();
        if (options.crossOrigin) image.crossOrigin = options.crossOrigin;
        image.onload = () => {
          if (destroyed) return;
          backgroundMedia[index] = image;
          drawFrame(elapsed);
        };
        image.onerror = () => { backgroundMedia[index] = null; };
        image.src = resolved.url;
      }
    }).catch(() => { /* 배경을 읽지 못하면 기본 그라디언트를 유지합니다. */ });
  });

  function resize() {
    if (!ctx) return;
    // 회전 변환의 영향을 받지 않는 레이아웃 크기를 사용합니다.
    cssWidth = Math.max(1, Math.round(canvasHost.clientWidth));
    cssHeight = Math.max(1, Math.round(canvasHost.clientHeight));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(cssWidth * dpr);
    canvas.height = Math.round(cssHeight * dpr);
    canvas.style.width = `${cssWidth}px`;
    canvas.style.height = `${cssHeight}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawFrame(elapsed);
  }

  function drawFrame(rawTime) {
    let time = rawTime;
    if (!ctx) return;
    const w = cssWidth;
    const h = cssHeight;
    ctx.clearRect(0, 0, w, h);

    const bgFrame = backgroundFrameAt(time);
    syncBackgroundVideos(bgFrame);

    const gradient = ctx.createLinearGradient(0, 0, w, h);
    gradient.addColorStop(0, '#141c2b');
    gradient.addColorStop(0.55, '#0d1220');
    gradient.addColorStop(1, '#1a1710');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);

    const drift = effect === 'breeze' ? Math.sin(time * 0.3) * 6 : 0;
    if (bgFrame.previousIndex >= 0) {
      const fade = clamp(bgFrame.progress, 0, 1);
      const previousMedia = backgroundMedia[bgFrame.previousIndex];
      const currentMedia = bgFrame.index >= 0 ? backgroundMedia[bgFrame.index] : null;
      if (isBackgroundReady(currentMedia)) {
        // 이전 배경은 유지한 채 다음 배경을 겹쳐 그려 자연스럽게 크로스페이드합니다.
        drawBackgroundLayer(ctx, previousMedia, w, h, 1, drift);
        drawBackgroundLayer(ctx, currentMedia, w, h, fade, drift);
      } else {
        drawBackgroundLayer(ctx, previousMedia, w, h, 1 - fade, drift);
      }
    } else if (bgFrame.index >= 0) {
      drawBackgroundLayer(ctx, backgroundMedia[bgFrame.index], w, h, 1, drift);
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
    const authorSize = resolveFontSize(style.authorSize, Math.max(10, Math.round(w * 0.019)));
    const topTitleY = Math.max(42, h * 0.12);
    const groupGap = titleSize * 1.35;
    const groupHeight = author ? (groupGap + authorSize * 0.5) : (titleSize * 0.5);
    const centerTitleY = (h / 2) - (groupHeight / 2);

    const introP = clamp((time - INTRO_HOLD) / Math.max(INTRO_MOVE, 0.0001), 0, 1);
    const outroStart = INTRO_HOLD + INTRO_MOVE + BODY_DELAY + bodyDuration + OUTRO_HOLD;
    const outroP = clamp((time - outroStart) / Math.max(OUTRO_MOVE, 0.0001), 0, 1);
    const titleMix = clamp(Math.max(1 - easeOutCubic(introP), easeOutCubic(outroP)), 0, 1); // 1=center, 0=top
    const titleY = topTitleY + (centerTitleY - topTitleY) * titleMix;

    const headerMaxWidth = w - 80;
    ctx.font = `600 ${titleSize}px ${fontFamily}`;
    const titleWidth = Math.min(ctx.measureText(title).width, headerMaxWidth);
    drawTextBackdrop(ctx, w / 2, titleY, titleWidth, titleSize);
    applyTextShadow(ctx, titleSize);
    ctx.fillStyle = 'rgba(226, 210, 173, 0.92)';
    ctx.fillText(title, w / 2, titleY, headerMaxWidth);
    clearTextShadow(ctx);

    const authorY = titleY + groupGap;
    const headerBottom = author
      ? authorY + authorSize / 2
      : titleY + titleSize / 2;

    // 썸네일처럼 지은이를 함께 보여줄 때만 제목 아래에 조용히 덧붙입니다.
    if (author) {
      const authorLabel = `지은이 · ${author}`;
      ctx.font = `400 ${authorSize}px ${fontFamily}`;
      const authorWidth = Math.min(ctx.measureText(authorLabel).width, headerMaxWidth);
      drawTextBackdrop(ctx, w / 2, authorY, authorWidth, authorSize);
      applyTextShadow(ctx, authorSize);
      ctx.fillStyle = 'rgba(226, 210, 173, 0.62)';
      ctx.fillText(authorLabel, w / 2, authorY, headerMaxWidth);
      clearTextShadow(ctx);
    }

    if (!lines.length) {
      const emptyMessage = options.emptyMessage === undefined ? '시를 입력해 주세요' : options.emptyMessage;
      if (emptyMessage) {
        const emptySize = Math.max(14, Math.round(w * 0.026));
        ctx.font = `${emptySize}px ${fontFamily}`;
        const emptyWidth = Math.min(ctx.measureText(emptyMessage).width, w - 80);
        drawTextBackdrop(ctx, w / 2, h / 2, emptyWidth, emptySize);
        applyTextShadow(ctx, emptySize);
        ctx.fillStyle = 'rgba(236, 230, 218, 0.75)';
        ctx.fillText(emptyMessage, w / 2, h / 2);
        clearTextShadow(ctx);
      }
      return;
    }

    const bodyTime = rawTime - (INTRO_HOLD + INTRO_MOVE + BODY_DELAY);
    const bodyVisible = bodyTime >= 0 && bodyTime < (bodyDuration + OUTRO_HOLD);
    if (bodyVisible) {
    time = clamp(bodyTime, 0, Math.max(0, bodyDuration - 0.0001));
    const isMarquee = effect === 'marquee';
    const isSingleLine = options.singleLine !== false
      && !isMarquee
      && textAlign !== 'pre';

    const customBodySize = Number(style.bodySize);
    const hasCustomBodySize = Number.isFinite(customBodySize) && customBodySize > 0;
    const requestedFontSize = resolveFontSize(
      style.bodySize,
      clamp(Math.round(w * (isSingleLine ? 0.042 : 0.033)), isSingleLine ? 18 : 15, isSingleLine ? 40 : 30),
    );
    const requestedLineHeight = requestedFontSize * 1.85;
    const margin = 16;
    const bodyAreaTop = headerBottom + margin;
    const bodyBottomLimit = h - margin;
    const availableHeight = Math.max(1, bodyBottomLimit - bodyAreaTop);
    const rowCount = layoutRows.length || lines.length;
    const naturalHeight = rowCount * requestedLineHeight;
    const naturalTop = h / 2 - naturalHeight / 2;
    const needsFit = !isSingleLine && (naturalTop < bodyAreaTop || naturalTop + naturalHeight > bodyBottomLimit);

    let fontSize = requestedFontSize;
    let lineHeight = requestedLineHeight;
    let bodyTop = isSingleLine ? bodyAreaTop : naturalTop;

    // 한 줄씩 중앙 표시(랜드스케이프)가 아닐 때만 전체 줄 높이를 화면에 맞춥니다.
    // 사용자가 고른 본문 글자 크기는 유지하고, 고른 크기가 없을 때만 비율에 맞춰 줄입니다.
    if (needsFit) {
      if (hasCustomBodySize && textAlign !== 'pre') {
        bodyTop = Math.max(bodyAreaTop, naturalTop);
      } else {
        const scale = naturalHeight > availableHeight ? availableHeight / naturalHeight : 1;
        fontSize = Math.max(4, requestedFontSize * scale);
        lineHeight = requestedLineHeight * scale;
        const fittedHeight = rowCount * lineHeight;
        bodyTop = bodyAreaTop + Math.max(0, (availableHeight - fittedHeight) / 2);
      }
    }

    const perLine = duration / lines.length;
    const startY = bodyTop + lineHeight / 2;
    let fontSpec = `500 ${fontSize}px ${fontFamily}`;
    ctx.font = fontSpec;

    const lineMaxWidth = Math.max(1, w - 200);
    const totalBodyHeight = rowCount * lineHeight;
    const marqueeOffset = isMarquee
      ? (1 - clamp(time / duration, 0, 1)) * (bodyBottomLimit + lineHeight * 0.6 - bodyTop)
        + clamp(time / duration, 0, 1) * (bodyAreaTop - totalBodyHeight - lineHeight * 0.6 - bodyTop)
      : 0;

    /** 양쪽 정렬용 단어별 가로 위치를 계산합니다. 단어가 하나뿐이거나 이미 넘치면 null을 돌려줍니다. */
    function getJustifyLayout(lineText, boxWidth) {
      const trimmed = lineText.trim();
      const leadingOffset = lineText.length - lineText.trimStart().length;
      const words = [];
      const matcher = /\S+/g;
      let match;
      while ((match = matcher.exec(trimmed)) !== null) {
        words.push({
          word: match[0],
          start: leadingOffset + Array.from(trimmed.slice(0, match.index)).length,
          width: ctx.measureText(match[0]).width,
        });
      }
      if (words.length < 2) return null;
      const totalWordsWidth = words.reduce((sum, entry) => sum + entry.width, 0);
      const spaceWidth = ctx.measureText(' ').width;
      if (totalWordsWidth + spaceWidth * (words.length - 1) >= boxWidth) return null;
      const gap = (boxWidth - totalWordsWidth) / (words.length - 1);
      let cursor = -boxWidth / 2;
      words.forEach((entry) => {
        entry.x = cursor;
        cursor += entry.width + gap;
      });
      return { words, boxWidth };
    }

    /** 한 줄을 테두리·그림자·빛 번짐·반짝임과 함께 그립니다. */
    function paintLine(text, x, y, alpha, opts = {}) {
      if (alpha <= 0 || !text) return;
      const {
        blurPx = 0,
        scale = 1,
        scaleX = 1,
        rot = 0,
        glowBlur = 0,
        glowAlpha = 0,
        haloBlur = 0,
        haloColor = '',
        haloAlpha = 0,
        shimmer = null,
        justifyLayout = null,
        visibleChars = null,
      } = opts;
      let justifyWords = null;
      if (justifyLayout) {
        if (visibleChars == null) {
          justifyWords = justifyLayout.words.map((entry) => ({ text: entry.word, x: entry.x }));
        } else {
          justifyWords = justifyLayout.words
            .map((entry) => {
              const chars = Array.from(entry.word);
              const shown = clamp(visibleChars - entry.start, 0, chars.length);
              return shown > 0 ? { text: chars.slice(0, shown).join(''), x: entry.x } : null;
            })
            .filter(Boolean);
        }
        if (!justifyWords.length) return;
      }

      ctx.save();
      ctx.translate(x, y);
      if (rot) ctx.rotate(rot);
      if (scale !== 1 || scaleX !== 1) ctx.scale(scale * scaleX, scale);
      if (blurPx > 0) ctx.filter = `blur(${blurPx.toFixed(2)}px)`;
      ctx.font = fontSpec;
      ctx.textAlign = justifyWords ? 'left' : 'center';
      ctx.textBaseline = 'middle';

      const drawText = (method) => {
        if (justifyWords) {
          justifyWords.forEach((entry) => ctx[method](entry.text, entry.x, 0));
        } else {
          ctx[method](text, 0, 0);
        }
      };

      // 밝은 배경에서도 본문이 읽히도록 얇은 어두운 테두리를 먼저 그립니다.
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.lineJoin = 'round';
      ctx.lineWidth = Math.max(3, Math.round(fontSize * 0.1));
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.78)';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
      ctx.shadowBlur = Math.max(6, fontSize * 0.28);
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;
      drawText('strokeText');
      ctx.restore();

      // 글로우 펄스·네온 점등용 은은한 빛무리
      if (glowBlur > 0 && glowAlpha > 0) {
        ctx.save();
        ctx.globalAlpha = alpha * glowAlpha;
        ctx.fillStyle = 'rgba(246, 234, 204, 1)';
        ctx.shadowColor = 'rgba(244, 222, 170, 1)';
        ctx.shadowBlur = glowBlur;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0;
        drawText('fillText');
        ctx.restore();
      }

      // 수묵 번짐용 은은한 번짐(halo)
      if (haloBlur > 0 && haloColor) {
        ctx.save();
        ctx.globalAlpha = alpha * haloAlpha;
        ctx.fillStyle = haloColor;
        ctx.shadowColor = haloColor;
        ctx.shadowBlur = haloBlur;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0;
        drawText('fillText');
        ctx.restore();
      }

      // 본문
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = 'rgba(244, 238, 226, 0.97)';
      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;
      drawText('fillText');
      ctx.restore();

      // 빛의 흐름: 글자 위를 지나가는 밝은 띠
      if (shimmer != null) {
        const bandPos = shimmer;
        if (bandPos > -0.15 && bandPos < 1.15) {
          const textW = Math.max(
            1,
            justifyLayout ? justifyLayout.boxWidth : (opts.textWidth || ctx.measureText(text).width),
          );
          const p = clamp(bandPos, 0, 1);
          const startX = -textW / 2;
          const g = ctx.createLinearGradient(startX, 0, startX + textW, 0);
          g.addColorStop(0, 'rgba(255, 255, 255, 0)');
          if (p - 0.09 > 0.001) g.addColorStop(p - 0.09, 'rgba(255, 255, 255, 0)');
          g.addColorStop(p, 'rgba(255, 255, 255, 1)');
          if (p + 0.09 < 0.999) g.addColorStop(p + 0.09, 'rgba(255, 255, 255, 0)');
          g.addColorStop(1, 'rgba(255, 255, 255, 0)');
          ctx.save();
          ctx.globalAlpha = alpha * 0.85;
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = g;
          drawText('fillText');
          ctx.restore();
        }
      }

      ctx.restore();
    }

    /** 글자마다 위치·투명도·번짐을 다르게 그리는 효과용 헬퍼입니다. */
    function paintLineByChars(text, x, y, alpha, opts = {}) {
      const chars = Array.from(text);
      if (!chars.length) return;
      const charGap = opts.charGap || 0;
      const perChar = opts.perChar;
      const justifyLayout = opts.justifyLayout || null;
      ctx.font = fontSpec;

      if (justifyLayout) {
        ctx.save();
        ctx.translate(x, y);
        justifyLayout.words.forEach((entry) => {
          const wordChars = Array.from(entry.word);
          let cursor = entry.x;
          wordChars.forEach((ch, offset) => {
            const cw = ctx.measureText(ch).width;
            const style = perChar ? (perChar(ch, entry.start + offset, cw) || {}) : {};
            paintLine(
              ch,
              cursor + cw / 2 + (style.dx || 0),
              style.dy || 0,
              alpha * (style.alpha == null ? 1 : style.alpha),
              {
                blurPx: style.blurPx || 0,
                scale: style.scale || 1,
                rot: style.rot || 0,
                glowBlur: style.glowBlur || 0,
                glowAlpha: style.glowAlpha || 0,
                haloBlur: style.haloBlur || 0,
                haloColor: style.haloColor || '',
                haloAlpha: style.haloAlpha || 0,
                textWidth: cw,
              }
            );
            cursor += cw + charGap;
          });
        });
        ctx.restore();
        return;
      }

      const charWidths = chars.map((ch) => ctx.measureText(ch).width);
      const rawWidth = charWidths.reduce((sum, cw) => sum + cw, 0)
        + charGap * Math.max(0, chars.length - 1);
      const fit = rawWidth > lineMaxWidth ? lineMaxWidth / rawWidth : 1;

      ctx.save();
      ctx.translate(x, y);
      ctx.scale(fit, 1);
      let cursor = -Math.max(rawWidth, 0) / 2;
      chars.forEach((ch, j) => {
        const cw = charWidths[j];
        const style = perChar ? (perChar(ch, j, cw) || {}) : {};
        paintLine(
          ch,
          cursor + cw / 2 + (style.dx || 0),
          style.dy || 0,
          alpha * (style.alpha == null ? 1 : style.alpha),
          {
            blurPx: style.blurPx || 0,
            scale: style.scale || 1,
            rot: style.rot || 0,
            glowBlur: style.glowBlur || 0,
            glowAlpha: style.glowAlpha || 0,
            haloBlur: style.haloBlur || 0,
            haloColor: style.haloColor || '',
            haloAlpha: style.haloAlpha || 0,
            textWidth: cw,
          }
        );
        cursor += cw + charGap;
      });
      ctx.restore();
    }

    if (isMarquee) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, bodyAreaTop, w, Math.max(1, bodyBottomLimit - bodyAreaTop));
      ctx.clip();
    }

    let activeLineIndex = -1;
    if (isSingleLine) {
      if (isSingleLinePlayback && lineSchedule.length) {
        activeLineIndex = lineSchedule.findIndex((_, i) => { const s = schedAt(i); return time < s.end || i === lineSchedule.length - 1; });
        if (activeLineIndex < 0) activeLineIndex = lineSchedule.length - 1;
      } else {
        activeLineIndex = clamp(Math.floor(clamp(time, 0, Math.max(0, duration - 0.0001)) / perLine), 0, lines.length - 1);
      }
    }

    layoutRows.forEach((row, rowIndex) => {
      if (row.visibleIndex < 0 || !row.text) return;
      const line = row.text;
      const index = row.visibleIndex;
      if (isSingleLine && index !== activeLineIndex) return;
      const sched = (isSingleLinePlayback && lineSchedule[index]) ? schedAt(index) : null;
      const lineStart = sched ? sched.start : (index * perLine);
      const lineEnd = sched ? sched.end : (lineStart + perLine);
      const t = time - lineStart;
      if (!isMarquee && t < 0) return;
      if (!isMarquee && !isSingleLine && t > perLine) return;
      if (isSingleLine && sched && time > lineEnd + 0.001) return;

      const baseY = isSingleLine
        ? bodyAreaTop + availableHeight / 2
        : startY + rowIndex * lineHeight + marqueeOffset;
      const animDuration = sched ? sched.enter : (isSingleLine ? Math.min(perLine * 0.15, 0.6) : perLine);
      const progress = (factor) => clamp(t / Math.max(0.001, animDuration * factor), 0, 1);
      const e = easeOutCubic(progress(isSingleLine ? 1 : 0.72));
      const lineRatio = clamp(t / Math.max(0.001, (sched ? (sched.enter + sched.hold + sched.exit) : perLine)), 0, 1);
      // appear -> hold(chars*0.25) -> fade out upward
      const singleExitSec = isSingleLine ? (sched ? sched.exit : Math.min(2, perLine * 0.5)) : 0;
      const singleHoldSec = isSingleLine ? (sched ? (sched.enter + sched.hold) : Math.max(0, perLine - singleExitSec)) : 0;
      const singleExitProgress = isSingleLine
        ? clamp((t - singleHoldSec) / Math.max(0.001, singleExitSec), 0, 1)
        : 0;
      const singleExitEase = singleExitProgress * singleExitProgress * (3 - 2 * singleExitProgress);
      const fadeOutAlpha = isSingleLine ? (1 - singleExitEase) : 1;
      const charCount = Math.max(1, Array.from(line).length);

      let rawLineWidth = ctx.measureText(line).width;
      if (isSingleLine && rawLineWidth > lineMaxWidth) {
        fontSize = Math.max(12, requestedFontSize * (lineMaxWidth / rawLineWidth));
        lineHeight = fontSize * 1.85;
        fontSpec = `500 ${fontSize}px ${fontFamily}`;
        ctx.font = fontSpec;
        rawLineWidth = ctx.measureText(line).width;
      }
      const lineWidth = rawLineWidth;
      const justifyLayout = textAlign === 'justify' ? getJustifyLayout(line, lineMaxWidth) : null;
      const alignX = textAlign === 'left' || textAlign === 'pre' || (textAlign === 'justify' && !justifyLayout)
        ? 100 + lineWidth / 2
        : (textAlign === 'right' ? w - 100 - lineWidth / 2 : w / 2);

      let x = alignX;
      let y = baseY;
      let a = 1;
      let blurPx = 0;
      let scale = 1;
      let scaleX = 1;
      let rot = 0;
      let glowBlur = 0;
      let glowAlpha = 0;
      let haloBlur = 0;
      let haloColor = '';
      let haloAlpha = 0;
      let shimmer = null;
      let textToDraw = line;
      let visibleChars = null;
      let charOpts = null;
      let clipMist = null;

      switch (effect) {
        case 'typewriter': {
          const p = progress(isSingleLine ? 0.95 : 0.72);
          const chars = Array.from(line);
          const count = Math.floor(chars.length * p);
          if (count <= 0) return;
          textToDraw = chars.slice(0, count).join('');
          visibleChars = count;
          a = 0.95;
          break;
        }
        case 'blurIn': {
          blurPx = (1 - e) * 16;
          y = baseY + (1 - e) * 6;
          a = 0.2 + e * 0.8;
          break;
        }
        case 'zoomIn': {
          scale = 0.82 + e * 0.18;
          a = 0.15 + e * 0.85;
          break;
        }
        case 'slideLeft': {
          x = alignX + (1 - e) * w * 0.12;
          a = 0.2 + e * 0.8;
          break;
        }
        case 'slideRight': {
          x = alignX - (1 - e) * w * 0.12;
          a = 0.2 + e * 0.8;
          break;
        }
        case 'wave': {
          y = baseY + Math.sin(time * 2.4 + index * 0.8) * 5 * (0.4 + e * 0.6);
          x = alignX + Math.sin(time * 1.6 + index * 0.6) * 3;
          a = 0.35 + e * 0.65;
          break;
        }
        case 'glowPulse': {
          const pulse = (Math.sin(time * 2.2 + index * 0.5) + 1) / 2;
          glowBlur = 14 + pulse * 24;
          glowAlpha = 0.3 + pulse * 0.4;
          a = 0.55 + e * 0.45;
          break;
        }
        case 'shakeIn': {
          const shake = (1 - e) * 6;
          x = alignX + Math.sin(time * 28 + index * 1.7) * shake;
          y = baseY + Math.cos(time * 24 + index * 1.3) * shake * 0.4;
          a = 0.25 + e * 0.75;
          break;
        }
        case 'rotateIn': {
          rot = (1 - e) * (-0.12 + index * 0.01);
          scale = 0.9 + e * 0.1;
          y = baseY + (1 - e) * 14;
          a = 0.2 + e * 0.8;
          break;
        }
        case 'marquee': {
          y = baseY;
          a = 1;
          break;
        }
        case 'letterBloom': {
          const charDelay = Math.min(0.03, (animDuration * 0.35) / charCount);
          const cd = Math.max(0.08, animDuration * (isSingleLine ? 0.55 : 0.45));
          charOpts = {
            perChar: (ch, j) => {
              const cr = clamp((t - j * charDelay) / cd, 0, 1);
              const ce = easeOutCubic(cr);
              return {
                dy: (1 - ce) * 12,
                scale: 0.92 + ce * 0.08,
                alpha: 0.12 + ce * 0.88,
              };
            },
          };
          a = 1;
          break;
        }
        case 'tracking': {
          const te = easeOutCubic(progress(0.9));
          charOpts = {
            charGap: -fontSize * 0.28 * (1 - te),
            perChar: () => ({ alpha: 0.12 + te * 0.88 }),
          };
          a = 1;
          break;
        }
        case 'twinkle': {
          const te = easeOutCubic(progress(0.65));
          glowBlur = 12;
          glowAlpha = 0.22 * te;
          charOpts = {
            perChar: (ch, j) => {
              const pulse = (Math.sin(time * 3 + j * 0.7 + index * 0.5) + 1) / 2;
              return {
                dy: (1 - te) * 8,
                alpha: (0.2 + te * 0.8) * (0.7 + pulse * 0.3),
              };
            },
          };
          a = 1;
          break;
        }
        case 'mistReveal': {
          const me = easeOutCubic(progress(0.82));
          blurPx = (1 - me) * 6;
          clipMist = { me, clipH: lineHeight * 1.25 };
          a = 1;
          break;
        }
        case 'focusIn': {
          const fe = easeOutCubic(progress(0.85));
          scale = 1.12 - 0.12 * fe;
          blurPx = (1 - fe) * 14;
          a = 0.08 + fe * 0.92;
          break;
        }
        case 'shimmer': {
          const travel = (time * 0.28 + index * 0.12) % 1;
          shimmer = -0.15 + travel * 1.3;
          a = 0.25 + e * 0.75;
          break;
        }
        case 'inkWash': {
          const ie = easeOutCubic(progress(1));
          scale = 0.9 + 0.1 * ie;
          blurPx = (1 - ie) * 16;
          haloBlur = (1 - ie) * 40;
          haloColor = 'rgba(226, 210, 173, 0.8)';
          haloAlpha = (1 - ie) * 0.65;
          a = 0.12 + ie * 0.88;
          break;
        }
        case 'breeze': {
          const be = easeOutCubic(progress(0.65));
          x = alignX + Math.sin(time * 1.1 + index * 0.7) * 10 * be;
          y = baseY + Math.sin(time * 0.8 + index * 0.45) * 4 * be;
          rot = Math.sin(time * 0.9 + index * 0.5) * 0.008 * be;
          a = 0.3 + be * 0.7;
          break;
        }
        case 'flicker': {
          const fe = easeOutCubic(progress(0.7));
          const settle = clamp((t - perLine * 0.34) / Math.max(0.001, perLine * 0.2), 0, 1);
          let flick = 1;
          if (settle < 1) {
            const n = Math.sin(time * 41 + index * 2.1) * Math.sin(time * 19 + index * 1.3);
            flick = 0.25 + 0.75 * (n * 0.5 + 0.5);
          }
          const pulse = (Math.sin(time * 2.4 + index * 0.6) + 1) / 2;
          glowBlur = 12 + pulse * 16;
          glowAlpha = 0.2 + pulse * 0.24;
          a = (0.2 + fe * 0.8) * flick;
          break;
        }
        case 'dropIn': {
          const de = easeOutBack(progress(0.72));
          y = baseY - (1 - de) * h * 0.14;
          a = 0.15 + clamp(de, 0, 1) * 0.85;
          break;
        }
        case 'curtain': {
          const ce = easeOutCubic(progress(0.72));
          scaleX = 0.05 + ce * 0.95;
          a = 0.2 + ce * 0.8;
          break;
        }
        case 'fadeUp':
        default: {
          y = baseY + (1 - e) * 12;
          a = 0.25 + e * 0.75;
          break;
        }
      }

      if (isSingleLine) {
        a *= fadeOutAlpha;
        y -= singleExitEase * Math.max(40, h * 0.06);
      }
      if (a <= 0) return;

      const leadingSpaces = textAlign === 'pre' ? (line.match(/^ +/)?.[0] || '') : '';
      const leadingWidth = leadingSpaces ? ctx.measureText(leadingSpaces).width : 0;
      const trimmedWidth = leadingSpaces ? ctx.measureText(line.slice(leadingSpaces.length)).width : lineWidth;
      const backdropX = leadingSpaces ? (x - lineWidth / 2 + leadingWidth + trimmedWidth / 2) : x;
      const visibleWidth = justifyLayout
        ? lineMaxWidth
        : Math.min(leadingSpaces ? trimmedWidth : lineWidth, lineMaxWidth);

      if (clipMist) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, baseY - clipMist.clipH / 2 + (1 - clipMist.me) * clipMist.clipH, w, Math.max(0.01, clipMist.clipH * clipMist.me));
        ctx.clip();
      }

      ctx.save();
      ctx.globalAlpha = clamp(a, 0, 1);
      drawTextBackdrop(ctx, backdropX, y, visibleWidth, fontSize);
      ctx.restore();

      if (charOpts) {
        paintLineByChars(line, x, y, a, { ...charOpts, justifyLayout });
      } else {
        paintLine(textToDraw, x, y, a, {
          blurPx,
          scale,
          scaleX,
          rot,
          glowBlur,
          glowAlpha,
          haloBlur,
          haloColor,
          haloAlpha,
          shimmer,
          justifyLayout,
          visibleChars,
        });
      }

      if (clipMist) ctx.restore();
    });

    if (isMarquee) ctx.restore();
    }

    // 화면 입자 효과(스크린 FX)
    drawScreenFx(ctx, w, h, rawTime * 1000, style, screenFxState);

    if (showTimeBar) drawTimeProgressBar(ctx, w, h, rawTime, duration);
  }

  function startAudio() {
    if (!playing || muted || musicStarted) return;
    if (elapsed < INTRO_HOLD) return;
    musicStarted = true;
    music.start();
  }

  function tick(timestamp) {
    if (!playing) return;
    if (lastTs === null) lastTs = timestamp;
    const delta = Math.min(0.1, (timestamp - lastTs) / 1000);
    lastTs = timestamp;
    const nextElapsed = elapsed + delta;
    if (nextElapsed >= duration) {
      if (loopEnabled) {
        wrapFadeActive = true;
        elapsed = nextElapsed % duration;
        if (musicFadingOut) { music.stop(); musicStarted = false; musicFadingOut = false; }
        // music restarts on intro hold timing
      } else {
        elapsed = Math.max(0, duration - 0.0001);
        drawFrame(elapsed);
        playing = false;
        cancelAnimationFrame(raf);
        pauseBackgroundVideos();
        // 페이드 아웃은 종료 직전에 끝나지만, 타이머 지연 등으로 남은 음악이 있어도 영상 종료와 함께 확실히 멈춥니다.
        music.stop();
        musicStarted = false;
        musicFadingOut = false;
        if (controller) {
          controller.updatePlayButton();
          controller.updateTimeline();
          controller.clearHideTimer();
        }
        return;
      }
    } else {
      elapsed = nextElapsed;
    }
    if (!musicStarted && elapsed >= INTRO_HOLD && playing && !muted) startAudio();
    const fadeStart = INTRO_HOLD + INTRO_MOVE + BODY_DELAY + bodyDuration + OUTRO_HOLD + OUTRO_MOVE;
    if (!musicFadingOut && musicStarted && elapsed >= fadeStart) {
      musicFadingOut = true;
      music.fadeOut(MUSIC_FADEOUT);
    }
    drawFrame(elapsed);
    if (controller) controller.updateTimeline();
    raf = requestAnimationFrame(tick);
  }

  function play() {
    if (playing) return;
    if (elapsed >= duration - 0.01) {
      elapsed = 0;
      wrapFadeActive = false;
      musicStarted = false;
      musicFadingOut = false;
    }
    if (elapsed < INTRO_HOLD) {
      musicStarted = false;
      musicFadingOut = false;
    }
    playing = true;
    lastTs = null;
    raf = requestAnimationFrame(tick);
    startAudio();
    syncBackgroundVideos(backgroundFrameAt(elapsed), { force: true });
    if (controller) {
      controller.updatePlayButton();
      controller.armHideTimer();
    }
  }

  function pause() {
    playing = false;
    cancelAnimationFrame(raf);
    music.stop();
    musicStarted = false;
    musicFadingOut = false;
    pauseBackgroundVideos();
    if (controller) {
      controller.updatePlayButton();
      controller.updateTimeline();
      controller.clearHideTimer();
    }
  }

  function seekTo(time) {
    wrapFadeActive = false;
    elapsed = clamp(Number(time) || 0, 0, Math.max(0, duration - 0.01));
    const fadeStart = INTRO_HOLD + INTRO_MOVE + BODY_DELAY + bodyDuration + OUTRO_HOLD + OUTRO_MOVE;
    if (elapsed < INTRO_HOLD) {
      musicStarted = false;
      musicFadingOut = false;
    } else if (elapsed < fadeStart) {
      if (musicFadingOut) {
        music.stop();
        musicStarted = false;
      }
      musicFadingOut = false;
    }
    drawFrame(elapsed);
    if (controller) controller.updateTimeline();
  }

  function setMuted(value) {
    const next = Boolean(value);
    const changed = next !== muted;
    muted = next;
    if (muted) {
      music.stop();
      musicStarted = false;
    } else {
      startAudio();
    }
    if (controller) controller.updateMuteButton();
    if (changed && typeof options.onMuteChange === 'function') options.onMuteChange(muted);
    return muted;
  }

  if (showControls) {
    controller = attachVideoController(container, options, {
      isPlaying: () => playing,
      isMuted: () => muted,
      isLoop: () => loopEnabled,
      getTime: () => elapsed,
      getDuration: () => duration,
      onTogglePlay: () => {
        if (playing) pause();
        else play();
      },
      onToggleMute: () => setMuted(!muted),
      onToggleLoop: () => { loopEnabled = !loopEnabled; },
      onSeek: seekTo,
    });
    canvas.addEventListener('click', (event) => {
      if (typeof options.onVideoClick === 'function') {
        event.stopPropagation();
        if (!options.alwaysShowControls) controller.hide();
        options.onVideoClick();
        return;
      }
      if (options.alwaysShowControls) {
        if (playing) pause();
        else play();
      }
    });
  }

  /** 제목·지은이·본문을 재생을 끊지 않고 즉시 다시 그립니다. */
  function setContent(next = {}) {
    if (next.title !== undefined) title = String(next.title || '제목 없는 시');
    if (next.author !== undefined) author = String(next.author || '');
    if (next.body !== undefined) setBodyText(next.body);
    drawFrame(elapsed);
  }

  // 캔버스 글꼴은 DOM에서 쓰이지 않으면 늦게 불러오므로, 선택한 글꼴을 미리 불러온 뒤 다시 그립니다.
  if (document.fonts && typeof document.fonts.load === 'function') {
    const primaryFamily = fontFamily.split(',')[0].trim().replace(/^["']|["']$/g, '');
    Promise.allSettled(
      [400, 500, 600].map((weight) => document.fonts.load(`${weight} 24px "${primaryFamily}"`)),
    ).then(() => {
      if (!destroyed) drawFrame(elapsed);
    });
  }

  resize();
  if (typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(resize);
    observer.observe(canvasHost);
  } else {
    resizeHandler = () => resize();
    window.addEventListener('resize', resizeHandler);
  }

  return {
    canvas,
    play,
    pause,
    seek: seekTo,
    setContent,
    setMuted,
    setLoop(value) {
      loopEnabled = Boolean(value);
      if (controller) controller.updateLoopButton();
      return loopEnabled;
    },
    showControls() { if (controller) controller.show(); },
    hideControls() { if (controller) controller.hide(); },
    get muted() { return muted; },
    get hasAudio() { return music.hasMusic; },
    get duration() { return duration; },
    get currentTime() { return elapsed; },
    get playing() { return playing; },
    get loop() { return loopEnabled; },
    get destroyed() { return destroyed; },
    destroy() {
      destroyed = true;
      pause();
      if (observer) observer.disconnect();
      if (resizeHandler) window.removeEventListener('resize', resizeHandler);
      backgroundVideos.forEach((video) => {
        try { video.pause(); } catch { /* noop */ }
        video.removeAttribute('src');
        try { video.load(); } catch { /* noop */ }
        video.remove();
      });
      backgroundVideos.clear();
      if (controller) controller.destroy();
      canvas.remove();
      if (stage) stage.remove();
    },
  };
}

/**
 * Render the full poem text onto a static poem-canvas.
 * Keeps the selected body font size and extends canvas height to fit all text.
 */
export function renderFullPoemCanvas(container, item, options = {}) {
  const style = (item && item.style) || {};
  const textAlign = normalizeAlign(style.align);
  const fontFamily = FONT_FAMILIES[style.font] || FONT_FAMILIES.serif;
  const title = String((item && item.title) || '제목 없는 시');
  const author = String(options.author || (item && item.author) || '').trim();
  const rawBody = String((item && (item.body ?? item.quote ?? item.text)) || '').replace(/\r\n?/g, '\n');
  const rawLines = rawBody.split('\n');
  // Trim trailing empty lines but keep intentional blank lines inside.
  let end = rawLines.length;
  while (end > 0 && rawLines[end - 1].trim() === '') end -= 1;
  const lines = rawLines.slice(0, end);
  const bodyLines = lines.length ? lines : [''];

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cssWidth = Math.max(1, Math.round(container.clientWidth || 800));
  const margin = Math.max(28, Math.round(cssWidth * 0.07));
  const contentWidth = Math.max(120, cssWidth - margin * 2);

  const titleSize = resolveFontSize(style.titleSize, Math.max(20, Math.round(cssWidth * 0.038)));
  const authorSize = resolveFontSize(style.authorSize, Math.max(12, Math.round(cssWidth * 0.02)));
  const bodySize = resolveFontSize(style.bodySize, Math.max(16, Math.round(cssWidth * 0.028)));
  const lineHeight = Math.round(bodySize * 1.9);
  const titleLineHeight = Math.round(titleSize * 1.35);
  const authorLineHeight = Math.round(authorSize * 1.6);

  // Measure and wrap body lines.
  const measure = document.createElement('canvas').getContext('2d');
  measure.font = `400 ${bodySize}px ${fontFamily}`;
  const wrapLine = (text) => {
    if (text === '') return [''];
    if (textAlign === 'pre') return [text];
    const chars = Array.from(text);
    const out = [];
    let current = '';
    chars.forEach((ch) => {
      const test = current + ch;
      if (current && measure.measureText(test).width > contentWidth) {
        out.push(current);
        current = ch;
      } else {
        current = test;
      }
    });
    if (current) out.push(current);
    return out.length ? out : [''];
  };

  const bodyRows = [];
  bodyLines.forEach((line) => { wrapLine(line).forEach((row) => bodyRows.push(row)); });
  if (!bodyRows.length) bodyRows.push('');

  let cursorY = margin;
  cursorY += titleLineHeight; // title
  if (author) cursorY += Math.round(authorSize * 0.8) + authorLineHeight;
  cursorY += Math.round(bodySize * 1.2); // gap before body
  const bodyTop = cursorY;
  const bodyHeight = bodyRows.length * lineHeight;
  const minHeight = Math.round(cssWidth * 1.2);
  const cssHeight = Math.max(minHeight, Math.ceil(bodyTop + bodyHeight + margin));

  const canvas = document.createElement('canvas');
  canvas.className = 'poem-canvas';
  canvas.width = Math.round(cssWidth * dpr);
  canvas.height = Math.round(cssHeight * dpr);
  canvas.style.width = `${cssWidth}px`;
  canvas.style.height = `${cssHeight}px`;
  canvas.style.display = 'block';
  container.replaceChildren(canvas);

  const ctx = canvas.getContext('2d');
  if (!ctx) return { canvas, destroy() { canvas.remove(); } };
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  function drawBackground() {
    const gradient = ctx.createLinearGradient(0, 0, cssWidth, cssHeight);
    gradient.addColorStop(0, '#141c2b');
    gradient.addColorStop(0.55, '#0d1220');
    gradient.addColorStop(1, '#1a1710');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, cssWidth, cssHeight);

    const vignette = ctx.createRadialGradient(
      cssWidth * 0.5, cssHeight * 0.35, cssWidth * 0.1,
      cssWidth * 0.5, cssHeight * 0.5, Math.max(cssWidth, cssHeight) * 0.75,
    );
    vignette.addColorStop(0, 'rgba(255,248,235,0.06)');
    vignette.addColorStop(1, 'rgba(0,0,0,0.28)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, cssWidth, cssHeight);
  }

  function drawText() {
    ctx.save();
    ctx.textBaseline = 'middle';

    // Title
    ctx.font = `600 ${titleSize}px ${fontFamily}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#f3ede2';
    ctx.fillText(title, margin, margin + titleLineHeight / 2, contentWidth);

    // Author
    let afterTitleY = margin + titleLineHeight;
    if (author) {
      ctx.font = `400 ${authorSize}px ${fontFamily}`;
      ctx.fillStyle = 'rgba(243, 237, 226, 0.72)';
      ctx.fillText(author, margin, afterTitleY + Math.round(authorSize * 0.8) + authorLineHeight / 2, contentWidth);
      afterTitleY += Math.round(authorSize * 0.8) + authorLineHeight;
    }

    // Divider
    const dividerY = afterTitleY + Math.round(bodySize * 0.55);
    ctx.strokeStyle = 'rgba(226, 210, 173, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(margin, dividerY);
    ctx.lineTo(margin + Math.min(160, contentWidth * 0.3), dividerY);
    ctx.stroke();

    // Body
    ctx.font = `400 ${bodySize}px ${fontFamily}`;
    ctx.fillStyle = '#f3ede2';
    const align = (textAlign === 'left' || textAlign === 'justify' || textAlign === 'pre')
      ? 'left'
      : (textAlign === 'right' ? 'right' : 'center');
    ctx.textAlign = align;
    const x = align === 'left' ? margin : (align === 'right' ? (cssWidth - margin) : (cssWidth / 2));
    bodyRows.forEach((row, i) => {
      const yy = bodyTop + i * lineHeight + lineHeight / 2;
      ctx.fillText(row, x, yy, contentWidth);
    });

    ctx.restore();
  }

  drawBackground();

  // Optional background image (same source as the player uses).
  const bg = resolveBackgroundSource(style.bg || 'paper');
  if (bg && bg.url) {
    const image = new Image();
    if (bg.crossOrigin) image.crossOrigin = bg.crossOrigin;
    image.onload = () => {
      try {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, cssWidth, cssHeight);
        const scale = Math.max(cssWidth / image.naturalWidth, cssHeight / image.naturalHeight);
        const dw = image.naturalWidth * scale;
        const dh = image.naturalHeight * scale;
        ctx.globalAlpha = 0.92;
        ctx.drawImage(image, (cssWidth - dw) / 2, (cssHeight - dh) / 2, dw, dh);
        ctx.globalAlpha = 1;
        ctx.fillStyle = 'rgba(10, 12, 18, 0.38)';
        ctx.fillRect(0, 0, cssWidth, cssHeight);
        drawText();
      } catch {
        /* ignore background draw errors */
      }
    };
    image.src = bg.url;
  }

  drawText();

  return {
    canvas,
    destroy() { canvas.remove(); },
  };
}
