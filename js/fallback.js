/* WebGL/Three.js를 사용할 수 없을 때의 2D 캔버스 대체 연출 */

export function createFallback(container) {
  container.classList.add('is-fallback');

  const canvas = document.createElement('canvas');
  canvas.className = 'fx-canvas';
  container.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) return { setText() {} };

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let w = 0;
  let h = 0;
  let dpr = 1;
  let progress = 0;
  let dots = [];
  let lastText = '';
  const mouse = { x: -9999, y: -9999 };
  const stars = Array.from({ length: 90 }, () => ({
    x: Math.random(), y: Math.random(), r: Math.random() * 1.1 + 0.3, p: Math.random() * 6.283,
  }));

  function resize() {
    w = container.clientWidth || window.innerWidth;
    h = container.clientHeight || window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function sample(text) {
    const c = document.createElement('canvas');
    const W = 900;
    const H = 360;
    c.width = W;
    c.height = H;
    const cx = c.getContext('2d', { willReadFrequently: true });
    cx.clearRect(0, 0, W, H);
    cx.fillStyle = '#fff';
    cx.textAlign = 'center';
    cx.textBaseline = 'middle';
    const lines = String(text || '').split('\n').filter((l) => l.trim()).slice(0, 6)
      .map((l) => (l.length > 18 ? `${l.slice(0, 17)}…` : l));
    if (!lines.length) lines.push('시를 적어 주세요');
    const fontSize = lines.length >= 5 ? 34 : lines.length >= 3 ? 44 : 58;
    cx.font = `600 ${fontSize}px "Noto Serif KR", serif`;
    const lh = fontSize * 1.55;
    const top = H / 2 - ((lines.length - 1) * lh) / 2;
    lines.forEach((line, i) => cx.fillText(line, W / 2, top + i * lh));

    const data = cx.getImageData(0, 0, W, H).data;
    const step = 5;
    const pts = [];
    for (let y = 0; y < H; y += step) {
      for (let x = 0; x < W; x += step) {
        if (data[(y * W + x) * 4 + 3] > 110) {
          pts.push({
            x: (x - W / 2) * (w * 0.72 / W) + w / 2,
            y: (y - H / 2) * (h * 0.6 / H) + h / 2,
          });
        }
      }
    }
    if (pts.length > 2600) pts.length = 2600;
    return pts;
  }

  function setText(text) {
    lastText = String(text || '');
    const pts = sample(lastText);
    dots = pts.map((p) => ({
      tx: p.x,
      ty: p.y,
      x: Math.random() * w,
      y: Math.random() * h,
      s: Math.random() * 1.5 + 0.8,
      p: Math.random() * 6.283,
      gold: Math.random() > 0.35,
    }));
    progress = 0;
  }

  function frame(time) {
    requestAnimationFrame(frame);
    if (document.hidden) return;
    ctx.clearRect(0, 0, w, h);

    stars.forEach((star) => {
      const alpha = 0.2 + 0.25 * (0.5 + 0.5 * Math.sin(time * 0.001 + star.p));
      ctx.fillStyle = `rgba(190, 208, 235, ${alpha})`;
      ctx.beginPath();
      ctx.arc(star.x * w, star.y * h, star.r, 0, 6.283);
      ctx.fill();
    });

    progress = Math.min(1, progress + (reduced ? 1 : 0.012));
    ctx.globalAlpha = 0.25 + 0.7 * progress;
    dots.forEach((dot) => {
      dot.x += (dot.tx - dot.x) * 0.02;
      dot.y += (dot.ty - dot.y) * 0.02;
      let ox = 0;
      let oy = 0;
      const dx = dot.x - mouse.x;
      const dy = dot.y - mouse.y;
      const md = Math.hypot(dx, dy);
      if (md > 0 && md < 110) {
        const force = (1 - md / 110) * 24;
        ox = (dx / md) * force;
        oy = (dy / md) * force;
      }
      const bob = reduced ? 0 : Math.sin(time * 0.001 + dot.p) * 0.3;
      ctx.fillStyle = dot.gold ? '#e2d2ad' : '#9fbddc';
      ctx.beginPath();
      ctx.arc(dot.x + ox, dot.y + oy + bob, dot.s, 0, 6.283);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
  }

  window.addEventListener('resize', () => {
    resize();
    if (lastText) setText(lastText);
  });
  window.addEventListener('pointermove', (event) => {
    const rect = container.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right
      || event.clientY < rect.top || event.clientY > rect.bottom) {
      mouse.x = -9999;
      mouse.y = -9999;
      return;
    }
    mouse.x = event.clientX - rect.left;
    mouse.y = event.clientY - rect.top;
  }, { passive: true });

  resize();
  requestAnimationFrame(frame);
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => { if (lastText) setText(lastText); });
  }

  return { setText };
}
