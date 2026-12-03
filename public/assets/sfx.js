/** Lightweight Web Audio synthesizer for crisp UI & gameplay sound effects (zero external assets). */
class SoundEngine {
  #ctx = null;
  #enabled = localStorage.getItem('banana_sfx') !== 'off';

  get enabled() {
    return this.#enabled;
  }

  toggle() {
    this.#enabled = !this.#enabled;
    localStorage.setItem('banana_sfx', this.#enabled ? 'on' : 'off');
    if (this.#enabled) this.playClick();
    return this.#enabled;
  }

  #context() {
    if (!this.#enabled) return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.#ctx) this.#ctx = new AudioCtx();
    if (this.#ctx.state === 'suspended') this.#ctx.resume().catch(() => {});
    return this.#ctx;
  }

  #tone(freq, startOffset, duration, type = 'sine', gainVal = 0.08) {
    const ctx = this.#context();
    if (!ctx) return;
    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playClick() {
    this.#tone(520, 0, 0.05, 'triangle', 0.04);
  }

  playTick() {
    this.#tone(880, 0, 0.04, 'sine', 0.03);
  }

  playCorrect(streak = 1) {
    const semitoneBoost = Math.min(streak - 1, 6);
    const mult = Math.pow(2, semitoneBoost / 12);
    this.#tone(523.25 * mult, 0, 0.12, 'triangle', 0.09);
    this.#tone(659.25 * mult, 0.06, 0.14, 'triangle', 0.09);
    this.#tone(783.99 * mult, 0.12, 0.22, 'sine', 0.1);
  }

  playWrong() {
    this.#tone(240, 0, 0.16, 'sawtooth', 0.055);
    this.#tone(175, 0.11, 0.24, 'sawtooth', 0.055);
  }

  playGameOver(celebrate = false) {
    if (celebrate) {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        this.#tone(f, i * 0.08, 0.26, 'triangle', 0.09);
      });
    } else {
      [392.0, 349.23, 293.66].forEach((f, i) => {
        this.#tone(f, i * 0.11, 0.22, 'sine', 0.07);
      });
    }
  }
}

export const sfx = new SoundEngine();

/** Celebratory particle burst rendered on a temporary overlay canvas. */
export function launchConfetti() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const canvas = document.createElement('canvas');
  canvas.className = 'confetti-canvas';
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  document.body.appendChild(canvas);

  const ctx = canvas.getContext('2d');
  const colors = ['#f59e0b', '#10b981', '#38bdf8', '#fbbf24', '#a78bfa', '#f43f5e'];
  const particles = Array.from({ length: 72 }, () => ({
    x: canvas.width * (0.3 + Math.random() * 0.4),
    y: canvas.height * 0.35,
    vx: (Math.random() - 0.5) * 12,
    vy: -Math.random() * 11 - 3,
    size: 5 + Math.random() * 6,
    rot: Math.random() * Math.PI * 2,
    vRot: (Math.random() - 0.5) * 0.25,
    color: colors[Math.floor(Math.random() * colors.length)],
    alpha: 1,
  }));

  let frame = 0;
  function step() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    let alive = false;
    for (const p of particles) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.28;
      p.vx *= 0.99;
      p.rot += p.vRot;
      if (frame > 45) p.alpha = Math.max(0, p.alpha - 0.025);
      if (p.alpha > 0 && p.y < canvas.height + 20) alive = true;

      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      ctx.restore();
    }
    frame++;
    if (alive && frame < 140) {
      requestAnimationFrame(step);
    } else {
      canvas.remove();
    }
  }
  requestAnimationFrame(step);
}

