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

/** 업로드한 동영상 파일을 <video>로 재생합니다. */
function createUploadedVideoPlayer(container, item, options = {}) {
  const media = item.media || {};
  const video = document.createElement('video');
  video.className = 'poem-video';
  video.muted = options.muted !== false;
  video.loop = true;
  video.playsInline = true;
  video.preload = 'metadata';
  video.setAttribute('playsinline', '');
  video.setAttribute('aria-label', `${item.title || '시'} 동영상`);
  if (media.thumbnail) video.poster = media.thumbnail;
  container.appendChild(video);

  let wantsPlay = false;
  let destroyed = false;
  let hasAudio = true;

  function safePlay() {
    const result = video.play();
    if (result && typeof result.catch === 'function') result.catch(() => { /* 자동재생 차단 시 무시 */ });
  }

  function updateAudioFlag() {
    if (typeof video.mozHasAudio === 'boolean') hasAudio = video.mozHasAudio;
    else if (video.audioTracks && typeof video.audioTracks.length === 'number') hasAudio = video.audioTracks.length > 0;
    else if (typeof video.webkitAudioDecodedByteCount === 'number' && video.webkitAudioDecodedByteCount > 0) hasAudio = true;
  }

  video.addEventListener('loadedmetadata', updateAudioFlag);
  video.addEventListener('playing', updateAudioFlag);
  video.addEventListener('canplay', () => { if (wantsPlay && !destroyed) safePlay(); });

  getVideoUrl(media.id).then((url) => {
    if (!url || destroyed) return;
    video.src = url;
    if (wantsPlay) safePlay();
  }).catch(() => { /* 저장된 파일을 읽지 못하면 포스터만 표시합니다. */ });

  return {
    canvas: video,
    play() {
      wantsPlay = true;
      if (video.src) safePlay();
    },
    pause() {
      wantsPlay = false;
      video.pause();
    },
    setMuted(value) {
      video.muted = Boolean(value);
      if (!video.muted && wantsPlay) safePlay();
      return video.muted;
    },
    get muted() { return video.muted; },
    get hasAudio() { return hasAudio; },
    destroy() {
      destroyed = true;
      wantsPlay = false;
      video.pause();
      video.removeAttribute('src');
      try { video.load(); } catch { /* noop */ }
      video.remove();
    },
  };
}

/**
 * @param {HTMLElement} container
 * @param {{title?: string, body?: string, style?: object, media?: object}} item
 * @param {{muted?: boolean}} options
 */
export function createPlayer(container, item, options = {}) {
  if (item.media && item.media.id) return createUploadedVideoPlayer(container, item, options);

  const style = item.style || {};
  const duration = clamp(Number(style.duration) || 12, 4, 60);
  const effect = style.effect || 'fade';
  const fontFamily = FONT_FAMILIES[style.font] || FONT_FAMILIES.serif;
  const lines = String(item.body || '').split('\n').map((line) => line.trim()).filter(Boolean);
  const title = String(item.title || '제목 없는 시');

  const canvas = document.createElement('canvas');
  canvas.className = 'poem-canvas';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', `${title} 시 영상`);
  container.appendChild(canvas);
  const ctx = canvas.getContext('2d');

  let cssWidth = 1;
  let cssHeight = 1;
  let bgImage = null;
  let playing = false;
  let muted = options.muted !== false;
  let elapsed = 0;
  let lastTs = null;
  let raf = 0;
  let ambient = null;
  let audioEl = null;
  let observer = null;
  let resizeHandler = null;

  if (style.background) {
    const image = new Image();
    image.onload = () => { bgImage = image; drawFrame(elapsed); };
    image.onerror = () => { bgImage = null; drawFrame(elapsed); };
    image.src = style.background;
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
    ctx.font = `600 ${Math.max(15, Math.round(w * 0.032))}px ${fontFamily}`;
    ctx.fillStyle = 'rgba(226, 210, 173, 0.92)';
    ctx.fillText(title, w / 2, Math.max(42, h * 0.12), w - 80);

    if (!lines.length) {
      ctx.font = `${Math.max(14, Math.round(w * 0.026))}px ${fontFamily}`;
      ctx.fillStyle = 'rgba(236, 230, 218, 0.75)';
      ctx.fillText('시를 입력해 주세요', w / 2, h / 2);
      return;
    }

    const fontSize = clamp(Math.round(w * 0.033), 15, 30);
    const lineHeight = fontSize * 1.85;
    const perLine = duration / lines.length;
    const startY = h / 2 - (lines.length * lineHeight) / 2 + lineHeight / 2;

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
    if (!playing || muted || !style.music) return;
    if (style.music.startsWith('ambient:')) {
      if (!ambient) ambient = createAmbient(style.music.slice('ambient:'.length));
      return;
    }
    if (!audioEl) {
      audioEl = new Audio(style.music);
      audioEl.loop = true;
      audioEl.volume = 0.35;
    }
    const result = audioEl.play();
    if (result && typeof result.catch === 'function') result.catch(() => { /* 자동재생 차단 시 무시 */ });
  }

  function stopAudio() {
    if (ambient) { ambient.stop(); ambient = null; }
    if (audioEl) audioEl.pause();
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
    stopAudio();
  }

  function setMuted(value) {
    muted = Boolean(value);
    if (muted) stopAudio();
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
    setMuted,
    get muted() { return muted; },
    get hasAudio() { return Boolean(style.music); },
    destroy() {
      pause();
      if (observer) observer.disconnect();
      if (resizeHandler) window.removeEventListener('resize', resizeHandler);
      canvas.remove();
    },
  };
}
