/**
 * UI/UX Motion & Interactive Components inspired by React Bits (reactbits.dev) and 21st.dev.
 * Implemented in zero-dependency ES modules so the app runs cleanly without a build step.
 */

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function themeColors() {
  const theme = document.documentElement.dataset.theme || 'midnight';
  if (theme === 'ocean') {
    return { particle: '34, 211, 238', secondary: '167, 139, 250', spark: '#22d3ee' };
  }
  if (theme === 'daylight') {
    return { particle: '79, 70, 229', secondary: '245, 158, 11', spark: '#4f46e5' };
  }
  return { particle: '245, 158, 11', secondary: '56, 189, 248', spark: '#fbbf24' };
}

/** React Bits–style interactive floating particle field synced with active theme. */
export function initAuroraParticles(canvas) {
  if (!canvas || reducedMotion()) return;
  const ctx = canvas.getContext('2d');
  let w = 0;
  let h = 0;
  const mouse = { x: -9999, y: -9999 };
  const count = 42;
  let pts = [];

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = window.innerWidth;
    h = window.innerHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function seed() {
    pts = Array.from({ length: count }, (_, i) => ({
      x: Math.random() * w,
      y: Math.random() * h,
      vx: (Math.random() - 0.5) * 0.35,
      vy: (Math.random() - 0.5) * 0.35,
      r: 1.2 + Math.random() * 1.8,
      alt: i % 3 === 0,
    }));
  }

  window.addEventListener('resize', resize, { passive: true });
  window.addEventListener('pointermove', (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
  }, { passive: true });
  window.addEventListener('pointerleave', () => {
    mouse.x = -9999;
    mouse.y = -9999;
  }, { passive: true });

  resize();
  seed();

  function frame() {
    ctx.clearRect(0, 0, w, h);
    const { particle, secondary } = themeColors();

    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      p.x += p.vx;
      p.y += p.vy;
      if (p.x < 0 || p.x > w) p.vx *= -1;
      if (p.y < 0 || p.y > h) p.vy *= -1;

      const dx = p.x - mouse.x;
      const dy = p.y - mouse.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 130 && dist > 0) {
        const push = ((130 - dist) / 130) * 0.65;
        p.x += (dx / dist) * push;
        p.y += (dy / dist) * push;
      }

      const rgb = p.alt ? secondary : particle;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${rgb}, 0.45)`;
      ctx.fill();

      for (let j = i + 1; j < pts.length; j++) {
        const q = pts[j];
        const linkDist = Math.hypot(p.x - q.x, p.y - q.y);
        if (linkDist < 115) {
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(q.x, q.y);
          ctx.strokeStyle = `rgba(${particle}, ${(1 - linkDist / 115) * 0.12})`;
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

/** React Bits ClickSpark: bursts crisp radial spark lines at any pointer click/tap. */
export function initClickSpark() {
  if (reducedMotion()) return;
  const canvas = document.createElement('canvas');
  canvas.className = 'spark-canvas';
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');

  let w = 0;
  let h = 0;
  const sparks = [];

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = window.innerWidth;
    h = window.innerHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  resize();
  window.addEventListener('resize', resize, { passive: true });

  document.addEventListener('pointerdown', (e) => {
    const { spark } = themeColors();
    const count = 8;
    const now = performance.now();
    for (let i = 0; i < count; i++) {
      sparks.push({
        x: e.clientX,
        y: e.clientY,
        angle: (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.25,
        start: now,
        color: spark,
      });
    }
  }, { passive: true });

  function draw(now) {
    ctx.clearRect(0, 0, w, h);
    const duration = 380;
    const radius = 24;

    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      const t = (now - s.start) / duration;
      if (t >= 1) {
        sparks.splice(i, 1);
        continue;
      }
      const ease = 1 - Math.pow(1 - t, 3);
      const dist = ease * radius;
      const len = 9 * (1 - ease);
      const x1 = s.x + dist * Math.cos(s.angle);
      const y1 = s.y + dist * Math.sin(s.angle);
      const x2 = s.x + (dist + len) * Math.cos(s.angle);
      const y2 = s.y + (dist + len) * Math.sin(s.angle);

      ctx.strokeStyle = s.color;
      ctx.globalAlpha = 1 - t;
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);
}

/** React Bits / 21st.dev SpotlightCard: tracks pointer coordinates for radial glow. */
export function initSpotlights(selector = '[data-spotlight]') {
  document.querySelectorAll(selector).forEach((el) => {
    el.addEventListener('pointermove', (e) => {
      const rect = el.getBoundingClientRect();
      el.style.setProperty('--spot-x', `${e.clientX - rect.left}px`);
      el.style.setProperty('--spot-y', `${e.clientY - rect.top}px`);
    }, { passive: true });
  });
}

/** 21st.dev AnimatedTabs: positions a spring-sliding pill behind the active element. */
export function positionSlidingPill(container, activeEl) {
  if (!container || !activeEl) return;
  let pill = container.querySelector('.tab-slider');
  if (!pill) {
    pill = document.createElement('span');
    pill.className = 'tab-slider';
    pill.setAttribute('aria-hidden', 'true');
    container.prepend(pill);
  }
  const cRect = container.getBoundingClientRect();
  const aRect = activeEl.getBoundingClientRect();
  if (aRect.width === 0) return;
  pill.style.width = `${aRect.width}px`;
  pill.style.height = `${aRect.height}px`;
  pill.style.transform = `translate3d(${aRect.left - cRect.left}px, ${aRect.top - cRect.top}px, 0)`;
}

/** React Bits CountUp: smoothly eases numeric display from current value to target. */
export function countUp(el, target, duration = 420, suffix = '') {
  if (!el) return;
  const startVal = Number.parseInt(el.dataset.countVal ?? el.textContent, 10) || 0;
  el.dataset.countVal = String(target);
  if (reducedMotion() || startVal === target) {
    el.textContent = `${target}${suffix}`;
    return;
  }
  const start = performance.now();
  function step(now) {
    const t = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - t, 3);
    const cur = Math.round(startVal + (target - startVal) * eased);
    el.textContent = `${cur}${suffix}`;
    if (t < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}

/** React Bits BlurText: replays blur-to-sharp entrance animation on an element. */
export function blurReveal(el) {
  if (!el) return;
  el.classList.remove('blur-reveal');
  void el.offsetWidth;
  el.classList.add('blur-reveal');
}

/** 21st.dev Meteors: spawns subtle diagonal meteor streaks inside a container. */
export function initMeteors(container, count = 10) {
  if (!container || reducedMotion()) return;
  let layer = container.querySelector('.meteors-layer');
  if (!layer) {
    layer = document.createElement('div');
    layer.className = 'meteors-layer';
    layer.setAttribute('aria-hidden', 'true');
    container.prepend(layer);
  }
  layer.replaceChildren(
    ...Array.from({ length: count }, () => {
      const m = document.createElement('span');
      m.className = 'meteor';
      m.style.left = `${Math.floor(Math.random() * 100)}%`;
      m.style.animationDelay = `${(Math.random() * 3).toFixed(2)}s`;
      m.style.animationDuration = `${(2.2 + Math.random() * 2.5).toFixed(2)}s`;
      return m;
    }),
  );
}

