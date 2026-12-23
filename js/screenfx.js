/* 화면 입자 효과(스크린 FX) — 캔버스 오버레이 */
const TYPES = new Set(['none', 'stars', 'snow', 'rain', 'fireflies', 'dust', 'petals', 'leaves', 'falling', 'hearts', 'bubbles']);
const DIRS = new Set(['down', 'up', 'left', 'right', 'drift']);

export function normalizeScreenFx(style = {}) {
  const particle = TYPES.has(String(style.particle || '')) ? String(style.particle) : 'none';
  const count = clampNum(style.particleCount, 40, 5, 120);
  const speed = clampNum(style.particleSpeed, 1, 0.2, 3);
  const direction = DIRS.has(String(style.particleDirection || '')) ? String(style.particleDirection) : 'down';
  return { particle, count, speed, direction };
}

function clampNum(value, fallback, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function rand(min, max) { return min + Math.random() * (max - min); }

function makeParticle(type, w, h, randomY = true) {
  const p = {
    x: Math.random() * w,
    y: randomY ? Math.random() * h : -20,
    r: rand(1, 3),
    vx: 0,
    vy: 0,
    a: rand(0.35, 0.85),
    phase: Math.random() * Math.PI * 2,
    spin: rand(-1, 1),
    rot: rand(0, Math.PI * 2),
    swayAmp: rand(0.3, 1),
    baseX: Math.random() * w,
    baseY: Math.random() * h,
  };
  switch (type) {
    case 'snow':
      // 실제 눈처럼 느리고 부드럽게
      p.r = rand(1.8, 4.6); p.vy = rand(0.12, 0.35); p.vx = rand(-0.12, 0.12); p.a = rand(0.35, 0.8); p.swayAmp = rand(0.4, 1.1); break;
    case 'rain':
      // 중력감 있는 낙하
      p.r = rand(10, 20); p.vy = rand(6.5, 10.5); p.vx = rand(-0.15, 0.15); p.a = rand(0.16, 0.32); p.w = rand(0.7, 1.2); break;
    case 'fireflies':
      p.r = rand(2.2, 3.8); p.vx = rand(-0.18, 0.18); p.vy = rand(-0.14, 0.14); p.a = rand(0.25, 0.85); p.swayAmp = rand(18, 42); break;
    case 'dust':
      p.r = rand(0.8, 2.2); p.vy = rand(-0.08, -0.22); p.vx = rand(-0.1, 0.1); p.a = rand(0.1, 0.28); break;
    case 'petals':
      // 바람에 흩날리는 꽃잎
      p.r = rand(4.5, 8.5); p.vy = rand(0.25, 0.55); p.vx = rand(-0.35, 0.35); p.a = rand(0.45, 0.82); p.hue = rand(338, 355); p.spin = rand(-1.8, 1.8); p.swayAmp = rand(0.8, 1.8); break;
    case 'leaves':
      p.r = rand(5.5, 9.5); p.vy = rand(0.35, 0.7); p.vx = rand(-0.35, 0.35); p.a = rand(0.5, 0.85); p.hue = rand(8, 28); p.spin = rand(-1.2, 1.2); p.swayAmp = rand(0.7, 1.6); break;
    case 'falling':
      p.r = rand(4.5, 8.5); p.vy = rand(0.25, 0.55); p.vx = rand(-0.3, 0.3); p.a = rand(0.45, 0.78); p.hue = rand(28, 48); p.spin = rand(-1.4, 1.4); p.swayAmp = rand(0.7, 1.5); break;
    case 'hearts':
      p.r = rand(4, 7.5); p.vy = rand(-0.18, -0.38); p.vx = rand(-0.12, 0.12); p.a = rand(0.32, 0.7); p.swayAmp = rand(0.5, 1.1); break;
    case 'bubbles':
      // 천천히 오르내리는 물방울
      p.r = rand(3.5, 9); p.vy = rand(-0.1, -0.28); p.vx = rand(-0.08, 0.08); p.a = rand(0.18, 0.38); p.swayAmp = rand(6, 16); p.baseY = p.y; break;
    case 'stars':
    default:
      p.r = rand(1.2, 2.8); p.vx = rand(-0.01, 0.01); p.vy = rand(-0.01, 0.01); p.a = rand(0.25, 0.95); p.twinkle = rand(0.8, 2.2); break;
  }
  return p;
}

function respawn(p, type, w, h, dir) {
  const np = makeParticle(type, w, h, false);
  if (dir === 'up') { np.y = h + rand(10, 40); np.x = Math.random() * w; }
  else if (dir === 'left') { np.x = w + rand(10, 40); np.y = Math.random() * h; }
  else if (dir === 'right') { np.x = -rand(10, 40); np.y = Math.random() * h; }
  else if (dir === 'drift') { np.x = Math.random() * w; np.y = Math.random() * h; }
  else { np.y = -rand(10, 40); np.x = Math.random() * w; }
  if (type === 'stars' || type === 'fireflies' || type === 'bubbles') {
    np.x = Math.random() * w;
    np.y = Math.random() * h;
    np.baseX = np.x;
    np.baseY = np.y;
  }
  Object.assign(p, np);
}

function drawStar(ctx, p) {
  const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 3.2);
  glow.addColorStop(0, `rgba(255, 251, 220, ${p.a})`);
  glow.addColorStop(0.35, `rgba(255, 244, 190, ${p.a * 0.55})`);
  glow.addColorStop(1, 'rgba(255, 244, 190, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(p.x, p.y, p.r * 3.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.globalAlpha = Math.min(1, p.a + 0.1);
  ctx.strokeStyle = 'rgba(255, 252, 235, 0.95)';
  ctx.lineWidth = Math.max(0.5, p.r * 0.28);
  const s = p.r * 1.8;
  ctx.beginPath();
  ctx.moveTo(-s, 0); ctx.lineTo(s, 0);
  ctx.moveTo(0, -s); ctx.lineTo(0, s);
  ctx.stroke();
  ctx.globalAlpha = p.a;
  ctx.fillStyle = '#fff9d6';
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(0.7, p.r * 0.55), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSnow(ctx, p) {
  const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 1.8);
  g.addColorStop(0, `rgba(255,255,255,${p.a})`);
  g.addColorStop(0.6, `rgba(255,255,255,${p.a * 0.55})`);
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(p.x, p.y, p.r * 1.8, 0, Math.PI * 2);
  ctx.fill();
}

function drawRain(ctx, p, dir) {
  ctx.globalAlpha = p.a;
  ctx.strokeStyle = 'rgba(190, 220, 255, 0.95)';
  ctx.lineWidth = p.w || 1;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  if (dir === 'left') ctx.lineTo(p.x - p.r, p.y + p.r * 0.12);
  else if (dir === 'right') ctx.lineTo(p.x + p.r, p.y + p.r * 0.12);
  else if (dir === 'up') ctx.lineTo(p.x + p.r * 0.12, p.y - p.r);
  else ctx.lineTo(p.x - p.r * 0.12, p.y + p.r); // 약간 기울어진 빗줄기
  ctx.stroke();
}

function drawFirefly(ctx, p) {
  const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 5.5);
  g.addColorStop(0, `rgba(255, 255, 190, ${p.a})`);
  g.addColorStop(0.25, `rgba(210, 255, 120, ${p.a * 0.7})`);
  g.addColorStop(1, 'rgba(170, 255, 120, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(p.x, p.y, p.r * 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = `rgba(255,255,220,${Math.min(1, p.a + 0.15)})`;
  ctx.beginPath();
  ctx.arc(p.x, p.y, Math.max(0.8, p.r * 0.45), 0, Math.PI * 2);
  ctx.fill();
}

function drawHeart(ctx, x, y, size, alpha) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 10, size / 10);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = 'rgba(255, 140, 170, 0.95)';
  ctx.beginPath();
  ctx.moveTo(0, -3);
  ctx.bezierCurveTo(0, -6, -6, -6, -6, -2);
  ctx.bezierCurveTo(-6, 2, -2, 5, 0, 8);
  ctx.bezierCurveTo(2, 5, 6, 2, 6, -2);
  ctx.bezierCurveTo(6, -6, 0, -6, 0, -3);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawLeaf(ctx, p, color) {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.rot);
  ctx.globalAlpha = p.a;
  ctx.fillStyle = color;
  ctx.beginPath();
  const s = p.r;
  ctx.moveTo(0, -s);
  ctx.bezierCurveTo(s * 0.85, -s * 0.65, s, s * 0.1, 0, s);
  ctx.bezierCurveTo(-s, s * 0.1, -s * 0.85, -s * 0.65, 0, -s);
  ctx.fill();
  // 잎맥
  ctx.strokeStyle = 'rgba(60, 30, 10, 0.22)';
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.85); ctx.lineTo(0, s * 0.85);
  ctx.moveTo(0, -s * 0.2); ctx.lineTo(s * 0.45, -s * 0.55);
  ctx.moveTo(0, -s * 0.2); ctx.lineTo(-s * 0.45, -s * 0.55);
  ctx.moveTo(0, s * 0.2); ctx.lineTo(s * 0.45, -s * 0.05);
  ctx.moveTo(0, s * 0.2); ctx.lineTo(-s * 0.45, -s * 0.05);
  ctx.stroke();
  ctx.restore();
}

function drawPetal(ctx, p) {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.rot);
  ctx.globalAlpha = p.a;
  const grad = ctx.createLinearGradient(-p.r * 0.4, -p.r, p.r * 0.4, p.r);
  grad.addColorStop(0, `hsla(${p.hue || 345}, 85%, 90%, ${p.a})`);
  grad.addColorStop(1, `hsla(${(p.hue || 345) + 10}, 70%, 76%, ${p.a})`);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(0, 0, p.r * 0.58, p.r, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.moveTo(0, -p.r * 0.7); ctx.quadraticCurveTo(p.r * 0.15, 0, 0, p.r * 0.7);
  ctx.stroke();
  ctx.restore();
}

function drawBubble(ctx, p) {
  ctx.save();
  ctx.globalAlpha = p.a;
  const g = ctx.createRadialGradient(p.x - p.r * 0.3, p.y - p.r * 0.3, p.r * 0.1, p.x, p.y, p.r);
  g.addColorStop(0, 'rgba(220, 245, 255, 0.18)');
  g.addColorStop(0.7, 'rgba(170, 220, 255, 0.08)');
  g.addColorStop(1, 'rgba(180, 230, 255, 0.22)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(210, 240, 255, 0.75)';
  ctx.lineWidth = 0.9;
  ctx.stroke();
  // 하이라이트
  ctx.beginPath();
  ctx.arc(p.x - p.r * 0.32, p.y - p.r * 0.32, Math.max(0.7, p.r * 0.22), 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(p.x + p.r * 0.2, p.y + p.r * 0.25, Math.max(0.4, p.r * 0.1), 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fill();
  ctx.restore();
}

function stepParticle(p, type, w, h, time, cfg, frameScale = 1) {
  const dir = cfg.direction;
  const sp = cfg.speed * frameScale;
  const t = time * 0.001;
  const sway = Math.sin(t * 0.9 + p.phase) * 0.35 * (p.swayAmp || 1);

  if (type === 'stars') {
    // 밤하늘 반짝임: 거의 고정, 알파만 변화
    const tw = p.twinkle || 1.4;
    p.a = 0.18 + 0.72 * (0.5 + 0.5 * Math.sin(t * tw + p.phase * 4));
    p.x += p.vx * sp * 0.2;
    p.y += p.vy * sp * 0.2;
  } else if (type === 'fireflies') {
    // 이리저리 떠다니는 반딧불
    const wanderX = Math.sin(t * 0.7 + p.phase) * 0.35 + Math.sin(t * 1.7 + p.phase * 1.3) * 0.18;
    const wanderY = Math.cos(t * 0.6 + p.phase * 1.1) * 0.28 + Math.sin(t * 1.3 + p.phase * 0.7) * 0.14;
    p.x += (p.vx + wanderX) * sp;
    p.y += (p.vy + wanderY) * sp;
    p.a = 0.15 + 0.75 * (0.5 + 0.5 * Math.sin(t * 1.8 + p.phase * 3.2));
    // 화면 안에 머무르도록 부드럽게 되돌림
    if (p.x < -20) p.x = w + 10; if (p.x > w + 20) p.x = -10;
    if (p.y < -20) p.y = h + 10; if (p.y > h + 20) p.y = -10;
    return;
  } else if (type === 'rain') {
    // 중력에 맞춘 낙하
    const wind = -0.35; // 약간의 바람
    if (dir === 'drift') {
      p.x += (p.vx + wind + Math.sin(t + p.phase) * 0.1) * sp;
      p.y += p.vy * 0.45 * sp;
    } else if (dir === 'left') {
      p.x += (-p.vy * 0.85) * sp;
      p.y += (p.vy * 0.18) * sp;
    } else if (dir === 'right') {
      p.x += (p.vy * 0.85) * sp;
      p.y += (p.vy * 0.18) * sp;
    } else if (dir === 'up') {
      p.x += (p.vx - wind) * sp;
      p.y += (-p.vy * 0.85) * sp;
    } else { // down
      p.x += (p.vx + wind) * sp;
      p.y += p.vy * sp;
    }
  } else if (type === 'snow') {
    // 실제 눈처럼 천천히
    const fall = p.vy * (0.7 + 0.3 * Math.sin(t * 0.6 + p.phase));
    const driftX = Math.sin(t * 0.5 + p.phase) * p.swayAmp * 0.25;
    if (dir === 'drift') {
      p.x += (p.vx + Math.sin(t * 0.4 + p.phase) * 0.5) * sp;
      p.y += fall * sp * 0.7;
    } else if (dir === 'left') {
      p.x += (-0.35 - Math.abs(p.vx)) * sp;
      p.y += fall * 0.45 * sp;
    } else if (dir === 'right') {
      p.x += (0.35 + Math.abs(p.vx)) * sp;
      p.y += fall * 0.45 * sp;
    } else if (dir === 'up') {
      p.x += (p.vx + driftX) * sp;
      p.y += -fall * sp;
    } else {
      p.x += (p.vx + driftX) * sp;
      p.y += fall * sp;
    }
  } else if (type === 'bubbles') {
    // 천천히 오르내리는 물방울
    const bob = Math.sin(t * 0.9 + p.phase) * (p.swayAmp || 10) * 0.06;
    const driftX = Math.sin(t * 0.35 + p.phase * 1.3) * 0.12;
    if (dir === 'drift') {
      p.x += driftX * sp;
      p.y += bob * sp;
    } else if (dir === 'down') {
      p.x += driftX * sp;
      p.y += (Math.abs(p.vy) * 0.6 + bob * 0.3) * sp;
    } else if (dir === 'left') {
      p.x += (-0.2 - Math.abs(p.vx)) * sp;
      p.y += bob * sp;
    } else if (dir === 'right') {
      p.x += (0.2 + Math.abs(p.vx)) * sp;
      p.y += bob * sp;
    } else { // up (default-like floating)
      p.x += driftX * sp;
      p.y += (-Math.abs(p.vy) * 0.5 + bob) * sp;
    }
  } else if (type === 'petals' || type === 'leaves' || type === 'falling') {
    // 꽃잎/낙엽: 바람에 흩날림
    const windWave = Math.sin(t * 0.8 + p.phase) * (p.swayAmp || 1) * 0.9;
    const windWave2 = Math.sin(t * 1.6 + p.phase * 0.7) * 0.25;
    const fall = p.vy * (0.75 + 0.25 * Math.sin(t * 0.5 + p.phase));
    if (dir === 'drift') {
      p.x += (p.vx + windWave) * sp;
      p.y += (fall * 0.6 + Math.cos(t * 0.5 + p.phase) * 0.2) * sp;
    } else if (dir === 'left') {
      p.x += (-0.45 - Math.abs(p.vx) + windWave * 0.2) * sp;
      p.y += (fall * 0.4) * sp;
    } else if (dir === 'right') {
      p.x += (0.45 + Math.abs(p.vx) + windWave * 0.2) * sp;
      p.y += (fall * 0.4) * sp;
    } else if (dir === 'up') {
      p.x += (p.vx + windWave * 0.6) * sp;
      p.y += (-fall) * sp;
    } else { // down
      p.x += (p.vx + windWave + windWave2) * sp;
      p.y += fall * sp;
    }
    p.rot += p.spin * 0.012 * sp;
  } else {
    // dust / hearts 등
    const floaty = (type === 'hearts' || type === 'dust');
    let mx = p.vx + sway;
    let my = p.vy;
    if (dir === 'drift') {
      mx = p.vx + Math.sin(t * 0.7 + p.phase) * 0.5;
      my = (floaty ? -Math.abs(p.vy) * 0.3 : p.vy) + Math.cos(t * 0.6 + p.phase) * 0.2;
    } else if (dir === 'left') { mx = -Math.abs(p.vx) - 0.35 * sp; my *= 0.25; }
    else if (dir === 'right') { mx = Math.abs(p.vx) + 0.35 * sp; my *= 0.25; }
    else if (dir === 'up') { my = -Math.abs(p.vy) - 0.15 * sp; }
    else { my = Math.abs(p.vy) + (floaty ? 0.15 * sp : 0); }
    p.x += mx * sp;
    p.y += my * sp;
    p.rot += p.spin * 0.008 * sp;
  }

  const margin = 30;
  const out = p.x < -margin || p.x > w + margin || p.y < -margin || p.y > h + margin;
  if (out) respawn(p, type, w, h, dir);
}

function renderParticles(ctx, w, h, time, cfg, state) {
  const type = cfg.particle;
  if (!type || type === 'none') return;
  const count = Math.max(0, Math.round(cfg.count));
  if (!state.particles || state.type !== type || state.count !== count || state.w !== w || state.h !== h) {
    state.type = type;
    state.count = count;
    state.w = w;
    state.h = h;
    state.lastTime = time;
    state.particles = Array.from({ length: count }, () => makeParticle(type, w, h, true));
  }

  const dt = Math.min(0.05, Math.max(0.001, ((time - (state.lastTime || time)) / 1000) || (1 / 60)));
  state.lastTime = time;
  const frameScale = dt * 60; // 60fps 기준 속도 유지

  ctx.save();
  for (const p of state.particles) {
    stepParticle(p, type, w, h, time, cfg, frameScale);

    if (type === 'stars') {
      drawStar(ctx, p);
    } else if (type === 'snow') {
      drawSnow(ctx, p);
    } else if (type === 'rain') {
      drawRain(ctx, p, cfg.direction);
    } else if (type === 'fireflies') {
      drawFirefly(ctx, p);
    } else if (type === 'dust') {
      ctx.globalAlpha = p.a;
      ctx.fillStyle = '#eadfc8';
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    } else if (type === 'petals') {
      drawPetal(ctx, p);
    } else if (type === 'leaves') {
      drawLeaf(ctx, p, `hsla(${p.hue || 20}, 72%, 52%, ${p.a})`);
    } else if (type === 'falling') {
      drawLeaf(ctx, p, `hsla(${p.hue || 40}, 58%, 46%, ${p.a})`);
    } else if (type === 'hearts') {
      drawHeart(ctx, p.x, p.y, p.r, p.a);
    } else if (type === 'bubbles') {
      drawBubble(ctx, p);
    }
  }
  ctx.restore();
}

// DOM 오버레이(스튜디오 카드 미리보기용)
export function mountScreenFx(container, style = {}) {
  const canvas = document.createElement('canvas');
  canvas.className = 'screen-fx-canvas';
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:3;';
  const computed = window.getComputedStyle(container).position;
  if (computed === 'static') container.style.position = 'relative';
  container.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  const state = { particles: null, type: '', count: 0, w: 0, h: 0 };
  let cfg = normalizeScreenFx(style);
  let raf = 0;
  let running = true;

  function resize() {
    const rect = container.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    const nextW = Math.round(w * dpr);
    const nextH = Math.round(h * dpr);
    if (canvas.width !== nextW || canvas.height !== nextH) {
      canvas.width = nextW;
      canvas.height = nextH;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { w, h };
  }

  function frame(time) {
    if (!running || !canvas.isConnected) return;
    const { w, h } = resize();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(Math.min(window.devicePixelRatio || 1, 2), 0, 0, Math.min(window.devicePixelRatio || 1, 2), 0, 0);
    renderParticles(ctx, w, h, time, cfg, state);
    raf = requestAnimationFrame(frame);
  }

  raf = requestAnimationFrame(frame);

  return {
    update(nextStyle = {}) {
      cfg = normalizeScreenFx(nextStyle);
      if (cfg.particle === 'none') {
        state.particles = null;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    },
    destroy() {
      running = false;
      cancelAnimationFrame(raf);
      canvas.remove();
    },
    canvas,
  };
}

// 캔버스 컨텍스트에 직접 그리기(플레이어용)
export function drawScreenFx(ctx, width, height, time, style = {}, state = {}) {
  const cfg = normalizeScreenFx(style);
  renderParticles(ctx, width, height, time, cfg, state);
  return state;
}
