/* 스튜디오 미리보기 캔버스를 MP4 영상 파일로 녹화합니다. */

import { createPlayer } from './player.js';

const MP4_MIME_CANDIDATES = [
  'video/mp4;codecs=avc1.42E01E',
  'video/mp4;codecs=avc1',
  'video/mp4',
];

const VIDEO_BITS_PER_SECOND = 4_000_000;

/** 이 브라우저가 MediaRecorder로 MP4를 만들 수 있는지 확인하고 MIME을 돌려줍니다. */
export function pickMp4Mime() {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') return '';
  return MP4_MIME_CANDIDATES.find((type) => {
    try { return MediaRecorder.isTypeSupported(type); } catch { return false; }
  }) || '';
}

/**
 * 발행 설정(form)대로 시 영상을 렌더링해 MP4 Blob을 만듭니다.
 * 재생 시간만큼 실시간으로 녹화하며, 진행률은 onProgress(0~1)로 알립니다.
 */
export async function renderPoemMp4(form, { onProgress } = {}) {
  const mimeType = pickMp4Mime();
  if (!mimeType) {
    throw new Error('이 브라우저는 MP4 영상 생성을 지원하지 않습니다. 최신 Chrome 또는 Safari에서 다시 시도해 주세요.');
  }
  if (typeof HTMLCanvasElement.prototype.captureStream !== 'function') {
    throw new Error('이 브라우저는 캔버스 영상 녹화를 지원하지 않습니다.');
  }
  if (!form || !String(form.body || '').trim()) {
    throw new Error('영상을 만들 시를 먼저 입력해 주세요.');
  }

  const width = form.type === 'card' ? 720 : 1280;
  const height = form.type === 'card' ? 1280 : 720;

  // 실제 미리보기와 같은 플레이어로 그리되, 화면 밖에 숨겨 방해하지 않습니다.
  const host = document.createElement('div');
  host.style.cssText = `position:fixed;left:-20000px;top:0;width:${width}px;height:${height}px;opacity:0;pointer-events:none;`;
  document.body.appendChild(host);

  const output = document.createElement('canvas');
  output.width = width;
  output.height = height;
  const outCtx = output.getContext('2d');

  let player = null;
  let stream = null;
  let track = null;
  let recorder = null;
  let raf = 0;
  let finishTimer = 0;
  let watchdog = 0;
  let aborted = false;
  let thumbnail = '';
  let thumbUpdated = false;

  const cleanup = () => {
    cancelAnimationFrame(raf);
    clearTimeout(finishTimer);
    clearTimeout(watchdog);
    if (player) { player.destroy(); player = null; }
    if (stream) { stream.getTracks().forEach((track) => track.stop()); stream = null; }
    host.remove();
  };

  try {
    // 교차 출처 배경이 캔버스를 오염시키면 녹화 프레임이 생성되지 않으므로 CORS로 불러옵니다.
    player = createPlayer(host, form, {
      muted: true,
      showControls: false,
      author: form.author,
      crossOrigin: 'anonymous',
    });
    player.setLoop(false);
    player.seek(0);

    // 한 프레임 기다려 폰트·배경 로딩이 시작되도록 합니다.
    await new Promise((resolve) => requestAnimationFrame(resolve));
    outCtx.drawImage(player.canvas, 0, 0, width, height);
    try { thumbnail = output.toDataURL('image/jpeg', 0.74); } catch { /* 교차 출처 배경이면 나중에 다시 시도합니다. */ }

    // 프레임을 직접 요청해 다른 애니메이션이 많아도 녹화 프레임이 빠지지 않게 합니다.
    stream = output.captureStream(0);
    track = stream.getVideoTracks()[0];
    try {
      recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: VIDEO_BITS_PER_SECOND });
    } catch {
      throw new Error('MP4 녹화기를 시작할 수 없습니다. 다른 브라우저에서 다시 시도해 주세요.');
    }

    const chunks = [];
    const stopped = new Promise((resolve, reject) => {
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size) chunks.push(event.data);
      };
      recorder.onerror = () => reject(new Error('영상을 인코딩하는 중 오류가 발생했습니다.'));
      recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
    });

    const duration = Math.max(1, Number(player.duration) || 12);
    watchdog = setTimeout(() => {
      aborted = true;
      try { if (recorder.state !== 'inactive') recorder.stop(); } catch { /* noop */ }
    }, duration * 1000 + 15000);

    recorder.start(250);
    player.play();

    await new Promise((resolve) => {
      const pump = () => {
        if (aborted || !player || player.destroyed) { resolve(); return; }
        outCtx.drawImage(player.canvas, 0, 0, width, height);
        if (track && typeof track.requestFrame === 'function') track.requestFrame();
        const elapsed = Number(player.currentTime) || 0;
        if (!thumbUpdated && elapsed >= Math.min(2.5, duration * 0.2)) {
          thumbUpdated = true;
          try { thumbnail = output.toDataURL('image/jpeg', 0.74); } catch { /* 교차 출처 배경이면 기존 썸네일을 유지합니다. */ }
        }
        if (onProgress) onProgress(Math.min(1, elapsed / duration));
        if (!player.playing) {
          outCtx.drawImage(player.canvas, 0, 0, width, height);
          if (track && typeof track.requestFrame === 'function') track.requestFrame();
          if (!thumbnail) {
            try { thumbnail = output.toDataURL('image/jpeg', 0.74); } catch { /* noop */ }
          }
          // 마지막 프레임이 인코더에 반영되도록 잠시 기다린 뒤 종료합니다.
          finishTimer = setTimeout(resolve, 150);
          return;
        }
        raf = requestAnimationFrame(pump);
      };
      raf = requestAnimationFrame(pump);
    });

    if (recorder.state !== 'inactive') recorder.stop();
    const blob = await stopped;
    cleanup();

    if (aborted || !blob.size || blob.size < 8192) {
      throw new Error('영상을 끝까지 만들지 못했습니다. 직접 입력한 배경 주소가 CORS를 허용하지 않으면 배경을 비우고 다시 시도해 주세요.');
    }
    if (onProgress) onProgress(1);

    return {
      blob,
      mime: 'video/mp4',
      width,
      height,
      duration,
      thumbnail,
    };
  } catch (error) {
    if (recorder && recorder.state !== 'inactive') {
      try { recorder.stop(); } catch { /* noop */ }
    }
    cleanup();
    throw error;
  }
}
