// Kleiner Konfetti-/Funken-Effekt auf einem Canvas – ohne Bibliothek.
// Läuft per requestAnimationFrame unter 1,5 s, blockiert keine Eingaben
// (pointer-events: none) und entfällt bei "Bewegung reduzieren".
import { prefersReducedMotion } from './habits';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  rot: number;
  vr: number;
  round: boolean;
}

let canvas: HTMLCanvasElement | null = null;
let particles: Particle[] = [];
let raf = 0;
let start = 0;
const DURATION = 1300; // ms

function palette(): string[] {
  const css = getComputedStyle(document.documentElement);
  return ['--accent', '--accent-strong', '--warn', '--gold', '--accent-soft']
    .map((v) => css.getPropertyValue(v).trim())
    .filter(Boolean);
}

function ensureCanvas(): CanvasRenderingContext2D | null {
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.className = 'confetti-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.appendChild(canvas);
  }
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = window.innerWidth * dpr;
  canvas.height = window.innerHeight * dpr;
  const ctx = canvas.getContext('2d');
  ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}

/**
 * Konfetti ab Punkt (x, y) in Bildschirmkoordinaten.
 * amount: ~18 für einen dezenten Burst, ~90 für Meilensteine.
 */
export function burst(x: number, y: number, amount = 18, spread = 1) {
  if (prefersReducedMotion()) return;
  const ctx = ensureCanvas();
  if (!ctx) return;
  const colors = palette();
  for (let i = 0; i < amount; i++) {
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.6 * spread;
    const speed = (2.5 + Math.random() * 4.5) * (0.8 + spread * 0.4);
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: 4 + Math.random() * 5,
      color: colors[i % colors.length] || '#7C8B5C',
      rot: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.4,
      round: Math.random() < 0.35,
    });
  }
  start = performance.now();
  if (!raf) raf = requestAnimationFrame(tick);
  // Sicherheitsnetz: auch ohne Animation-Frames (Tab im Hintergrund) aufräumen
  window.clearTimeout(cleanupTimer);
  cleanupTimer = window.setTimeout(stop, DURATION + 300);
}

let cleanupTimer = 0;

function stop() {
  if (raf) cancelAnimationFrame(raf);
  raf = 0;
  particles = [];
  canvas?.remove();
  canvas = null;
}

/** Großer Moment: Konfetti von mehreren Stellen oben */
export function celebrate() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  burst(w * 0.2, h * 0.45, 40, 1.3);
  burst(w * 0.5, h * 0.35, 50, 1.4);
  burst(w * 0.8, h * 0.45, 40, 1.3);
}

function tick(now: number) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const t = (now - start) / DURATION;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.globalAlpha = Math.max(0, 1 - Math.max(0, t - 0.55) / 0.45);
  for (const p of particles) {
    p.vy += 0.22; // Schwerkraft
    p.vx *= 0.985;
    p.x += p.vx;
    p.y += p.vy;
    p.rot += p.vr;
    ctx.fillStyle = p.color;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    if (p.round) {
      ctx.beginPath();
      ctx.arc(0, 0, p.size / 2, 0, Math.PI * 2);
      ctx.fill();
    } else ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
    ctx.restore();
  }
  if (t < 1) raf = requestAnimationFrame(tick);
  else stop();
}
