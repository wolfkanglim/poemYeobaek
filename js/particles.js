/* Three.js + WebGL 셰이더 + GSAP — 시 텍스트를 단어 파티클로 표현 */

import * as THREE from 'three';
import * as gsapNS from 'gsap';
import { createFallback } from './fallback.js';

const gsap = gsapNS.gsap || gsapNS.default || gsapNS;
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const VERTEX_SHADER = `
  uniform float uTime;
  uniform float uProgress;
  uniform float uPixelRatio;
  uniform vec3 uMouse;
  attribute vec3 aTarget;
  attribute float aSeed;
  attribute float aSize;
  varying float vAlpha;
  varying float vGold;

  void main() {
    vec3 p = mix(position, aTarget, uProgress);
    float drift = 1.0 - uProgress;
    float t = uTime * 0.55 + aSeed * 6.2831;
    p.x += sin(t) * 0.7 * drift;
    p.y += cos(t * 0.83) * 0.55 * drift;

    vec3 away = p - uMouse;
    float d = length(away);
    float force = 1.0 - smoothstep(0.0, 11.0, d);
    p += normalize(away + vec3(0.0001)) * force * 5.0;

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aSize * uPixelRatio * (42.0 / max(-mv.z, 1.0));
    vAlpha = 0.28 + 0.72 * uProgress;
    vGold = aSeed;
  }
`;

const FRAGMENT_SHADER = `
  uniform vec3 uColor;
  uniform vec3 uColorAlt;
  varying float vAlpha;
  varying float vGold;

  void main() {
    vec2 c = gl_PointCoord - vec2(0.5);
    float d = length(c);
    if (d > 0.5) discard;
    float glow = 1.0 - smoothstep(0.0, 0.5, d);
    vec3 color = mix(uColorAlt, uColor, smoothstep(0.2, 0.9, vGold));
    gl_FragColor = vec4(color, glow * vAlpha);
  }
`;

export function createParticles(container) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    if (!renderer.getContext()) throw new Error('WebGL context unavailable');
  } catch (error) {
    return createFallback(container);
  }

  const isMobile = window.matchMedia('(max-width: 700px)').matches;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 400);
  camera.position.z = 58;
  const world = new THREE.Group();
  scene.add(world);

  const uniforms = {
    uTime: { value: 0 },
    uProgress: { value: 0 },
    uPixelRatio: { value: 1 },
    uMouse: { value: new THREE.Vector3(9999, 9999, 0) },
    uColor: { value: new THREE.Color('#e2d2ad') },
    uColorAlt: { value: new THREE.Color('#91b4d8') },
  };

  // 배경 별무리
  const starCount = isMobile ? 360 : 900;
  const starPositions = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i += 1) {
    starPositions[i * 3] = (Math.random() - 0.5) * 150;
    starPositions[i * 3 + 1] = (Math.random() - 0.5) * 95;
    starPositions[i * 3 + 2] = -20 + (Math.random() - 0.5) * 55;
  }
  const starGeometry = new THREE.BufferGeometry();
  starGeometry.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  const stars = new THREE.Points(
    starGeometry,
    new THREE.PointsMaterial({
      color: 0xa8bcd6,
      size: 0.16,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    }),
  );
  scene.add(stars);

  // 시를 이루는 점군
  const geometry = new THREE.BufferGeometry();
  const empty = new Float32Array(3);
  geometry.setAttribute('position', new THREE.BufferAttribute(empty, 3));
  geometry.setAttribute('aTarget', new THREE.BufferAttribute(new Float32Array(3), 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(new Float32Array(1), 1));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(1), 1));

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const poemPoints = new THREE.Points(geometry, material);
  poemPoints.frustumCulled = false;
  world.add(poemPoints);

  container.appendChild(renderer.domElement);

  let lastText = '';

  function sampleText(text) {
    const canvas = document.createElement('canvas');
    const W = 1200;
    const H = 440;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const lines = String(text || '').split('\n')
      .filter((line) => line.trim())
      .slice(0, 7)
      .map((line) => (line.length > 22 ? `${line.slice(0, 21)}…` : line));
    if (!lines.length) lines.push('시를 적어 주세요');

    const fontSize = lines.length >= 6 ? 38 : lines.length >= 4 ? 50 : 66;
    ctx.font = `600 ${fontSize}px "Noto Serif KR", Georgia, serif`;
    const lineHeight = fontSize * 1.55;
    const top = H / 2 - ((lines.length - 1) * lineHeight) / 2;
    lines.forEach((line, i) => ctx.fillText(line, W / 2, top + i * lineHeight));

    const data = ctx.getImageData(0, 0, W, H).data;
    const visibleHeight = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.z;
    const visibleWidth = visibleHeight * camera.aspect;
    const scale = Math.min(0.052, (visibleWidth * 0.82) / W, (visibleHeight * 0.5) / H);

    const step = isMobile ? 6 : 4;
    const points = [];
    for (let y = 0; y < H; y += step) {
      for (let x = 0; x < W; x += step) {
        if (data[(y * W + x) * 4 + 3] > 110) {
          points.push([
            (x - W / 2) * scale,
            (H / 2 - y) * scale,
            (Math.random() - 0.5) * 3,
          ]);
        }
      }
    }

    const max = isMobile ? 2200 : 5200;
    if (points.length > max) {
      for (let i = points.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [points[i], points[j]] = [points[j], points[i]];
      }
      points.length = max;
    }
    return points;
  }

  function setText(text) {
    lastText = String(text || '');
    const points = sampleText(lastText);
    const count = Math.max(points.length, 1);
    const positions = new Float32Array(count * 3);
    const targets = new Float32Array(count * 3);
    const seeds = new Float32Array(count);
    const sizes = new Float32Array(count);

    for (let i = 0; i < count; i += 1) {
      const point = points[i] || [0, 0, 0];
      targets.set(point, i * 3);
      const angle = Math.random() * Math.PI * 2;
      const radius = 16 + Math.random() * 26;
      positions[i * 3] = Math.cos(angle) * radius;
      positions[i * 3 + 1] = Math.sin(angle) * radius * 0.6;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 22;
      seeds[i] = Math.random();
      sizes[i] = (isMobile ? 7 : 6) + Math.random() * (isMobile ? 5 : 7);
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('aTarget', new THREE.BufferAttribute(targets, 3));
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geometry.setDrawRange(0, count);

    gsap.killTweensOf(uniforms.uProgress);
    uniforms.uProgress.value = reduced ? 1 : 0;
    if (!reduced) {
      gsap.to(uniforms.uProgress, { value: 1, duration: 1.7, ease: 'power3.out' });
    }
  }

  const pointerTarget = new THREE.Vector3(9999, 9999, 0);
  window.addEventListener('pointermove', (event) => {
    const rect = container.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right
      || event.clientY < rect.top || event.clientY > rect.bottom) {
      pointerTarget.set(9999, 9999, 0);
      return;
    }
    const nx = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -((((event.clientY - rect.top) / rect.height) * 2) - 1);
    pointerTarget.set(nx * 36, ny * 20, 0);
  }, { passive: true });

  function resize() {
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));
    renderer.setSize(width, height);
    uniforms.uPixelRatio.value = renderer.getPixelRatio();
    if (lastText) setText(lastText);
  }
  window.addEventListener('resize', resize);
  resize();

  let visible = true;
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; });
    observer.observe(container);
  }

  const clock = new THREE.Clock();
  function animate() {
    requestAnimationFrame(animate);
    if (!visible || document.hidden) return;
    const time = clock.getElapsedTime();
    if (!reduced) uniforms.uTime.value = time;
    uniforms.uMouse.value.lerp(pointerTarget, 0.08);
    stars.rotation.y = time * 0.006;
    world.rotation.y = Math.sin(time * 0.12) * 0.035;
    renderer.render(scene, camera);
  }
  animate();

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => { if (lastText) setText(lastText); });
  }

  return { setText };
}
