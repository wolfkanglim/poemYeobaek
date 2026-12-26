/* 스튜디오 미리보기 캔버스를 배경음악과 함께 MP4 영상 파일로 녹화합니다. */

import { createPlayer, PLAYER_TIMING } from './player.js';
import { resolveAudioSource } from './media.js';

const MP4_MIME_CANDIDATES = [
  'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
  'video/mp4;codecs=avc1,mp4a.40.2',
  'video/mp4;codecs=avc1.42E01E',
  'video/mp4;codecs=avc1',
  'video/mp4',
];

const VIDEO_BITS_PER_SECOND = 4_000_000;
const AUDIO_BITS_PER_SECOND = 128_000;
const MUSIC_VOLUME = 0.42;
const AMBIENT_VOLUME = 0.8;
const MUSIC_FADE_IN = 0.6;
const SILENT_MUSIC = new Set(['', 'none', 'off', 'silent']);

/** 이 브라우저가 MediaRecorder로 MP4를 만들 수 있는지 확인하고 MIME을 돌려줍니다. */
export function pickMp4Mime() {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') return '';
  return MP4_MIME_CANDIDATES.find((type) => {
    try { return MediaRecorder.isTypeSupported(type); } catch { return false; }
  }) || '';
}

function normalizeMusic(value) {
  const music = String(value || '').trim();
  return SILENT_MUSIC.has(music.toLowerCase()) ? '' : music;
}

/** 브라우저 합성 음악(ambient:*)을 녹화용 오디오 그래프에 연결합니다. */
function scheduleAmbient(ctx, master, kind, startAt, endAt) {
  const notes = kind === 'wave' ? [130.8, 196, 261.6, 392] : [146.8, 220, 293.7, 440];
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
    osc.start(startAt);
    lfo.start(startAt);
    osc.stop(endAt);
    lfo.stop(endAt);
  });
}

/**
 * 선택한 배경 음악을 영상 길이만큼 재생하는 오디오 트랙을 준비합니다.
 * 파일 음악은 Web Audio로 디코딩해 루프 재생하고, 합성 음악은 같은 파형을 생성합니다.
 * 재생 시간이 끝나기 전 MUSIC_FADEOUT 동안 페이드 아웃해 영상과 동시에 종료합니다.
 * 녹화 시작 직후 start()를 호출해 영상과 음악의 시작을 맞춥니다.
 */
async function createExportAudio(music, duration) {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) {
    throw new Error('이 브라우저는 배경음악을 영상에 삽입할 수 없습니다.');
  }

  const ctx = new Ctx();
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    const track = destination && destination.stream.getAudioTracks()[0];
    if (track) { try { track.stop(); } catch { /* noop */ } }
    try { ctx.close(); } catch { /* noop */ }
  };
  let destination = null;

  try {
    if (ctx.state === 'suspended') await ctx.resume();
    destination = ctx.createMediaStreamDestination();
    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(destination);

    let buffer = null;
    if (!music.startsWith('ambient:')) {
      const url = await resolveAudioSource(music);
      if (!url) {
        throw new Error('선택한 배경음악 파일을 읽을 수 없습니다. 프리셋 음악을 고르거나 파일을 다시 업로드해 주세요.');
      }
      let response;
      try { response = await fetch(url); } catch { response = null; }
      if (!response || !response.ok) {
        throw new Error('선택한 배경음악을 불러오지 못했습니다. 직접 입력한 주소는 CORS를 허용해야 합니다.');
      }
      try {
        buffer = await ctx.decodeAudioData(await response.arrayBuffer());
      } catch {
        throw new Error('선택한 배경음악을 해석할 수 없습니다. mp3·wav·m4a 파일을 사용해 주세요.');
      }
    }

    const peak = music.startsWith('ambient:') ? AMBIENT_VOLUME : MUSIC_VOLUME;
    const musicStart = Math.min(PLAYER_TIMING.INTRO_HOLD, Math.max(0, duration - 1));
    const fadeIn = Math.min(MUSIC_FADE_IN, Math.max(0.1, (duration - musicStart) * 0.3));
    const fadeOut = Math.min(PLAYER_TIMING.MUSIC_FADEOUT, duration * 0.4);

    return {
      track: destination.stream.getAudioTracks()[0],
      start() {
        if (closed) return;
        const startAt = ctx.currentTime + 0.03;
        const audioStart = startAt + musicStart;
        // 선택된 재생 시간(duration)의 끝에 맞춰 배경음악을 페이드 아웃하고 영상과 함께 종료합니다.
        const endAt = startAt + duration;
        const fadeStart = Math.max(audioStart + fadeIn, endAt - fadeOut);
        master.gain.setValueAtTime(0, startAt);
        master.gain.setValueAtTime(0, audioStart);
        master.gain.linearRampToValueAtTime(peak, audioStart + fadeIn);
        master.gain.setValueAtTime(peak, fadeStart);
        master.gain.linearRampToValueAtTime(0, endAt);

        if (buffer) {
          const source = ctx.createBufferSource();
          source.buffer = buffer;
          source.loop = true;
          source.connect(master);
          source.start(audioStart);
          source.stop(endAt);
        } else {
          scheduleAmbient(ctx, master, music.slice('ambient:'.length), audioStart, endAt);
        }
      },
      close,
    };
  } catch (error) {
    close();
    throw error;
  }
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
  let exportAudio = null;

  const cleanup = () => {
    cancelAnimationFrame(raf);
    clearTimeout(finishTimer);
    clearTimeout(watchdog);
    if (player) { player.destroy(); player = null; }
    if (stream) { stream.getTracks().forEach((track) => track.stop()); stream = null; }
    if (exportAudio) { exportAudio.close(); exportAudio = null; }
    host.remove();
  };

  try {
    // 교차 출처 배경이 캔버스를 오염시키면 녹화 프레임이 생성되지 않으므로 CORS로 불러옵니다.
    player = createPlayer(host, form, {
      muted: true,
      showControls: false,
      showTimeBar: form.type === 'card',
      author: form.author,
      crossOrigin: 'anonymous',
    });
    player.setLoop(false);
    player.seek(0);
    const duration = Math.max(1, Number(player.duration) || 12);

    // 선택한 배경 음악을 먼저 디코딩해 영상과 같은 녹화 스트림에 실어 보냅니다.
    const music = normalizeMusic(form.style && form.style.music);
    if (music) exportAudio = await createExportAudio(music, duration);

    // 한 프레임 기다려 폰트·배경 로딩이 시작되도록 합니다.
    await new Promise((resolve) => requestAnimationFrame(resolve));
    outCtx.drawImage(player.canvas, 0, 0, width, height);
    try { thumbnail = output.toDataURL('image/jpeg', 0.74); } catch { /* 교차 출처 배경이면 나중에 다시 시도합니다. */ }

    // 프레임을 직접 요청해 다른 애니메이션이 많아도 녹화 프레임이 빠지지 않게 합니다.
    stream = output.captureStream(0);
    track = stream.getVideoTracks()[0];
    if (exportAudio && exportAudio.track) stream.addTrack(exportAudio.track);
    try {
      recorder = new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond: VIDEO_BITS_PER_SECOND,
        audioBitsPerSecond: AUDIO_BITS_PER_SECOND,
      });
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

    watchdog = setTimeout(() => {
      aborted = true;
      try { if (recorder.state !== 'inactive') recorder.stop(); } catch { /* noop */ }
    }, duration * 1000 + 15000);

    recorder.start(250);
    if (exportAudio) exportAudio.start();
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
      hasAudio: Boolean(exportAudio),
    };
  } catch (error) {
    if (recorder && recorder.state !== 'inactive') {
      try { recorder.stop(); } catch { /* noop */ }
    }
    cleanup();
    throw error;
  }
}
