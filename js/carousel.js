/* 영상 캐러셀 — 3D 회전 + 자동 재생 + 선택 */

import { createPlayer } from './player.js';

const AUTO_MS = 5200;
const SLIDE_GAP = 40;

export function createCarousel({ root, dots, prevBtn, nextBtn, toggleBtn, soundBtn, items, onSelect }) {
  let catalog = Array.isArray(items) ? items.slice() : [];
  let current = 0;
  let paused = false;
  let timer = null;
  let slides = [];
  const players = [];
  const dotButtons = [];
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function stopTimer() {
    if (timer) clearInterval(timer);
    timer = null;
  }

  function startTimer() {
    stopTimer();
    if (paused || reduced || document.hidden || slides.length < 2) return;
    timer = setInterval(() => go(1), AUTO_MS);
  }

  function buildDots() {
    dots.replaceChildren();
    dotButtons.length = 0;
    if (!catalog.length) return;

    catalog.forEach((item, index) => {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'carousel__dot';
      dot.setAttribute('aria-label', `${index + 1}번 영상: ${item.title}`);
      dot.addEventListener('click', () => { current = index; applyTransforms(); updateActive(); startTimer(); });
      dots.appendChild(dot);
      dotButtons.push(dot);
    });
  }

  function applyTransforms() {
    const total = slides.length;
    if (!total) return;

    // 원통형 링: 슬라이드 폭 + 간격을 기준으로 반지름을 계산해 영상 사이가 붙지 않게 합니다.
    const slideWidth = slides[0].clientWidth || 600;
    const stepAngle = total > 2 ? 360 / total : 55;
    const radius = total > 2
      ? (slideWidth + SLIDE_GAP) / (2 * Math.sin(Math.PI / total))
      : 160 + SLIDE_GAP;

    // 3D 원근 확대로 활성 슬라이드가 무대 위로 튀어나오므로, 컨트롤이 가려지지 않도록 여백을 맞춥니다.
    const stage = root.closest('.showcase__stage');
    const showcase = root.closest('.showcase');
    if (stage && showcase) {
      const perspective = Number.parseFloat(getComputedStyle(stage).perspective);
      const scale = Number.isFinite(perspective) && perspective > radius
        ? perspective / (perspective - radius)
        : 1;
      const overhang = Math.max(0, stage.clientHeight * (scale - 1) / 2);
      showcase.style.setProperty('--carousel-overhang', `${Math.ceil(overhang)}px`);
    }

    slides.forEach((slide, index) => {
      let diff = index - current;
      if (total > 2 && diff > total / 2) diff -= total;
      if (total > 2 && diff < -total / 2) diff += total;
      const distance = Math.abs(diff);
      const angle = diff * stepAngle;
      const scale = 1 - Math.min(distance, 4) * 0.045;

      slide.style.transform = `translateY(-50%) rotateY(${angle}deg) translateZ(${radius}px) scale(${scale})`;
      slide.style.opacity = String(Math.max(0.14, 1 - distance * 0.24));
      slide.style.zIndex = String(100 - distance);
      slide.classList.toggle('is-active', diff === 0);
      slide.setAttribute('aria-hidden', diff === 0 ? 'false' : 'true');
      slide.tabIndex = diff === 0 ? 0 : -1;
      const caption = slide.querySelector('.carousel__caption');
      if (caption) caption.tabIndex = diff === 0 ? 0 : -1;
    });
  }

  function syncSoundButton() {
    const activePlayer = players[current];
    const hasAudio = Boolean(activePlayer && activePlayer.hasAudio);
    const on = hasAudio && !activePlayer.muted;
    soundBtn.disabled = !hasAudio || reduced;
    soundBtn.textContent = on ? '소리 끄기' : '소리 켜기';
    soundBtn.setAttribute('aria-pressed', String(on));
  }

  function updateActive() {
    players.forEach((player, index) => {
      if (index === current && !reduced) player.play();
      else player.pause();
    });

    dotButtons.forEach((dot, index) => {
      const active = index === current;
      dot.classList.toggle('is-active', active);
      if (active) dot.setAttribute('aria-current', 'true');
      else dot.removeAttribute('aria-current');
    });

    syncSoundButton();
  }

  function go(step) {
    if (slides.length < 2) return;
    current = (current + step + slides.length) % slides.length;
    applyTransforms();
    updateActive();
    startTimer();
  }

  function build() {
    stopTimer();
    players.forEach((player) => player.destroy());
    players.length = 0;
    slides = [];
    root.replaceChildren();

    if (!catalog.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-state carousel__empty';
      empty.textContent = '등록된 영상이 없습니다. “동영상 업로드” 버튼으로 첫 영상을 올려 보세요.';
      root.appendChild(empty);
      dots.replaceChildren();
      [prevBtn, nextBtn, toggleBtn, soundBtn].forEach((button) => { button.disabled = true; });
      return;
    }

    if (current >= catalog.length) current = 0;

    catalog.forEach((item, index) => {
      const slide = document.createElement('article');
      slide.className = 'carousel__slide';
      slide.setAttribute('role', 'group');
      slide.setAttribute('aria-roledescription', 'slide');
      slide.setAttribute('aria-label', `${index + 1} / ${catalog.length} · ${item.title}`);

      const frame = document.createElement('div');
      frame.className = 'carousel__frame';
      const uploaded = Boolean(item.media && (item.media.id || item.media.src || item.media.url));
      frame.addEventListener('click', () => {
        // 업로드 영상도 클릭하면 큰 화면(전체 화면 크기) 팝업 뷰어로 엽니다.
        if (!slide.classList.contains('is-active')) return;
        onSelect(item);
      });
      const player = createPlayer(frame, item, {
        muted: true,
        loop: false,
        showControls: true,
        alwaysShowControls: true,
        onMuteChange: syncSoundButton,
        onExpand: () => onSelect(item),
        onVideoClick: uploaded ? () => onSelect(item) : undefined,
        onPrevious: catalog.length > 1 ? () => go(-1) : undefined,
        onNext: catalog.length > 1 ? () => go(1) : undefined,
      });
      slide.classList.add('has-controller');
      players.push(player);

      const caption = document.createElement('button');
      caption.type = 'button';
      caption.className = 'carousel__caption';
      caption.addEventListener('click', () => onSelect(item));

      const badge = document.createElement('span');
      badge.className = 'carousel__badge';
      badge.textContent = item.media ? 'UPLOAD' : 'VIDEO';

      const title = document.createElement('strong');
      title.textContent = item.title;

      const hint = document.createElement('span');
      hint.className = 'carousel__hint';
      hint.textContent = '시 전문 보기 →';

      caption.append(badge, title, hint);

      slide.append(frame, caption);
      root.appendChild(slide);
      slides.push(slide);
    });

    [prevBtn, nextBtn, toggleBtn].forEach((button) => { button.disabled = false; });
    buildDots();
    applyTransforms();
    updateActive();
    startTimer();
  }

  prevBtn.addEventListener('click', () => go(-1));
  nextBtn.addEventListener('click', () => go(1));

  toggleBtn.addEventListener('click', () => {
    paused = !paused;
    toggleBtn.textContent = paused ? '자동 회전 시작' : '자동 회전 멈춤';
    toggleBtn.setAttribute('aria-pressed', String(paused));
    if (paused) stopTimer(); else startTimer();
  });

  soundBtn.addEventListener('click', () => {
    const player = players[current];
    if (!player || !player.hasAudio) return;
    const turnOn = player.muted;
    players.forEach((other) => other.setMuted(true));
    player.setMuted(!turnOn);
    syncSoundButton();
  });

  root.addEventListener('mouseenter', stopTimer);
  root.addEventListener('mouseleave', startTimer);
  root.addEventListener('focusin', stopTimer);
  root.addEventListener('focusout', (event) => {
    if (!root.contains(event.relatedTarget)) startTimer();
  });
  root.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft') { event.preventDefault(); go(-1); }
    if (event.key === 'ArrowRight') { event.preventDefault(); go(1); }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopTimer(); else startTimer();
  });
  window.addEventListener('resize', applyTransforms);

  build();

  return {
    setItems(nextItems) {
      catalog = Array.isArray(nextItems) ? nextItems.slice() : [];
      current = 0;
      build();
    },
    destroy() {
      stopTimer();
      window.removeEventListener('resize', applyTransforms);
      players.forEach((player) => player.destroy());
    },
  };
}
