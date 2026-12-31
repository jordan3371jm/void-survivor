// Scenari dello spazio: dopo ogni boss la nebulosa cambia colore e all'orizzonte compare un altro pianeta.
// Prima lo sfondo era lo stesso per tutte le 40 ondate. Tutto e' disegnato dal codice sopra l'immagine esistente.
import type { GameState } from './types';
import { boltPath, noise, rgba, shade } from './glow';

const TAU = Math.PI * 2;
type Ctx = CanvasRenderingContext2D;

export interface Scenery {
  /** colore dato alla nebulosa (null = quello originale) e quanto si sente, 0..1 */
  tint: string | null; strength: number;
  planet: { kind: 'gas' | 'rock' | 'ice' | 'lava'; c1: string; c2: string; ring?: string; /** posizione e misura rispetto allo schermo */ x: number; y: number; size: number };
}

export const SCENERIES: Scenery[] = [
  { tint: null, strength: 0, planet: { kind: 'rock', c1: '#8f9ac4', c2: '#39406b', x: 0.78, y: 0.26, size: 0.17 } },
  { tint: '#1fae7a', strength: 0.62, planet: { kind: 'gas', c1: '#7fe0b0', c2: '#17604a', ring: '#a9f0cf', x: 0.22, y: 0.3, size: 0.27 } },
  { tint: '#8f5a4a', strength: 0.5, planet: { kind: 'lava', c1: '#5a2420', c2: '#1c0a0c', x: 0.76, y: 0.68, size: 0.24 } },
  { tint: '#c98a2e', strength: 0.55, planet: { kind: 'gas', c1: '#f0c98a', c2: '#7a4a1c', x: 0.24, y: 0.24, size: 0.33 } },
  { tint: '#2f8fe0', strength: 0.6, planet: { kind: 'ice', c1: '#e6f7ff', c2: '#3f7fb8', ring: '#cfeaff', x: 0.8, y: 0.3, size: 0.24 } },
  { tint: '#d0409a', strength: 0.55, planet: { kind: 'gas', c1: '#ffb0dc', c2: '#6a1f58', x: 0.2, y: 0.7, size: 0.26 } },
  { tint: '#7d8f3a', strength: 0.6, planet: { kind: 'rock', c1: '#c3c982', c2: '#4a5220', x: 0.77, y: 0.24, size: 0.3 } },
  { tint: '#6a4bff', strength: 0.7, planet: { kind: 'gas', c1: '#b9a4ff', c2: '#2a1870', ring: '#d9ccff', x: 0.5, y: 0.2, size: 0.38 } },
];

/** Scenario da mostrare adesso. null nell'evento di Natale, che ha il suo. */
export function sceneryIndex(state: GameState): number | null {
  if (state.gameMode === 'christmas') return null;
  if (state.gameMode === 'sectors') return (state.sector || 0) % SCENERIES.length; // ogni settore ha il suo, per tutta la missione
  return (state.gameMode === 'boss_rush' ? state.bossRushIndex : state.bossesDefeated || 0) % SCENERIES.length;
}

const FADE = 3;
/** Fa avanzare il passaggio da uno scenario all'altro (chiamata dal motore, quindi ferma in pausa). */
export function updateScenery(state: GameState, dt: number): void {
  const to = sceneryIndex(state); if (to === null) return;
  const s = state.scenery || (state.scenery = { from: to, to, k: 1 });
  if (s.to !== to) { s.from = s.to; s.to = to; s.k = 0; }
  s.k = Math.min(1, s.k + dt / FADE);
}

/** Pianeta di raggio R centrato sull'origine. */
function paintPlanet(cx: Ctx, R: number, p: Scenery['planet'], seed: number): void {
  const ring = (front: boolean) => {
    if (!p.ring) return;
    cx.save(); cx.rotate(-0.32); cx.lineCap = 'butt';
    for (let i = 0; i < 4; i++) { cx.strokeStyle = rgba(p.ring, 0.5 - i * 0.09); cx.lineWidth = R * (0.1 - i * 0.015); cx.beginPath(); cx.ellipse(0, 0, R * (1.42 + i * 0.15), R * (0.3 + i * 0.035), 0, front ? 0 : Math.PI, front ? Math.PI : TAU); cx.stroke(); }
    cx.restore();
  };
  const halo = cx.createRadialGradient(0, 0, R * 0.9, 0, 0, R * 1.22); halo.addColorStop(0, rgba(p.c1, 0.4)); halo.addColorStop(1, rgba(p.c1, 0)); cx.fillStyle = halo; cx.beginPath(); cx.arc(0, 0, R * 1.22, 0, TAU); cx.fill();
  ring(false);
  cx.save(); cx.beginPath(); cx.arc(0, 0, R, 0, TAU); cx.clip();
  const g = cx.createLinearGradient(-R, -R, R, R); g.addColorStop(0, p.c1); g.addColorStop(1, p.c2); cx.fillStyle = g; cx.fillRect(-R, -R, R * 2, R * 2);
  if (p.kind === 'gas') {
    cx.rotate(-0.32);
    for (let i = 0; i < 11; i++) { const y = -R + (i + 0.5) * R * 2 / 11, h = R * (0.06 + 0.12 * noise(seed, i)); cx.fillStyle = rgba(noise(seed, i + 20) > 0.5 ? shade(p.c1, 0.3) : shade(p.c2, -0.2), 0.16 + 0.24 * noise(seed, i + 40)); cx.beginPath(); cx.moveTo(-R * 1.2, y); for (let x = -1.2; x <= 1.2; x += 0.2) cx.lineTo(x * R, y + Math.sin(x * 6 + i * 2) * R * 0.018); for (let x = 1.2; x >= -1.2; x -= 0.2) cx.lineTo(x * R, y + h + Math.sin(x * 5 + i) * R * 0.02); cx.closePath(); cx.fill(); }
    cx.fillStyle = rgba(shade(p.c1, 0.45), 0.5); cx.beginPath(); cx.ellipse(R * 0.28, R * 0.24, R * 0.2, R * 0.1, 0, 0, TAU); cx.fill();
  } else {
    for (let i = 0; i < 16; i++) { // crateri, calotte o fiumi di lava
      const a = noise(seed, i) * TAU, d = R * 0.95 * Math.sqrt(noise(seed, i + 30)), r = R * (0.05 + 0.14 * noise(seed, i + 60)), x = Math.cos(a) * d, y = Math.sin(a) * d;
      if (p.kind === 'lava') { // crepe che si aprono dal cratere, con il bagliore del magma, e chiazze di roccia piu' scura
        cx.fillStyle = rgba(shade(p.c2, -0.4), 0.35); cx.beginPath(); cx.ellipse(x, y, r * 1.5, r, a, 0, TAU); cx.fill(); cx.lineCap = cx.lineJoin = 'round';
        for (let b = 0; b < 3; b++) { const q = a + b * 2.1 + noise(seed + i, b) * 1.2, L = R * (0.16 + 0.24 * noise(seed + i, b + 5)); boltPath(cx, x, y, x + Math.cos(q) * L, y + Math.sin(q) * L, L * 0.22, seed + i * 7 + b, 6); cx.strokeStyle = 'rgba(255,80,20,0.22)'; cx.lineWidth = R * 0.05; cx.stroke(); cx.strokeStyle = i % 2 ? 'rgba(255,122,46,0.85)' : 'rgba(255,192,77,0.9)'; cx.lineWidth = R * (0.017 - 0.003 * b); cx.stroke(); }
      }
      else { cx.fillStyle = rgba(p.kind === 'ice' ? '#ffffff' : shade(p.c2, -0.25), p.kind === 'ice' ? 0.24 : 0.4); cx.beginPath(); cx.arc(x, y, r, 0, TAU); cx.fill(); cx.fillStyle = rgba(shade(p.c1, 0.2), 0.22); cx.beginPath(); cx.arc(x + r * 0.2, y + r * 0.2, r * 0.75, 0, TAU); cx.fill(); }
    }
  }
  cx.restore();
  // lato in ombra
  const sh = cx.createRadialGradient(-R * 0.45, -R * 0.45, R * 0.35, -R * 0.2, -R * 0.2, R * 1.5); sh.addColorStop(0, 'rgba(3,4,14,0)'); sh.addColorStop(0.55, 'rgba(3,4,14,0.45)'); sh.addColorStop(1, 'rgba(3,4,14,0.94)');
  cx.fillStyle = sh; cx.beginPath(); cx.arc(0, 0, R * 1.005, 0, TAU); cx.fill(); ring(true);
}

/** Pianeta di uno scenario per l'interfaccia (scelta del settore): riempie un quadrato di lato `size`. */
export function drawPlanetIcon(ctx: Ctx, i: number, size: number): void {
  const p = SCENERIES[i].planet, R = size * (p.ring ? 0.235 : 0.36);
  ctx.clearRect(0, 0, size, size); ctx.save(); ctx.translate(size / 2, size / 2); paintPlanet(ctx, R, p, i + 3); ctx.restore();
}

const CACHE_R = 170;
interface Entry { canvas: HTMLCanvasElement; cx: Ctx & { isContextLost?: () => boolean } }
const planets = new Map<number, Entry>();
export function resetSceneryCache(): void { planets.clear(); }

function planetCanvas(i: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  let e = planets.get(i);
  if (e && typeof e.cx.isContextLost === 'function' && e.cx.isContextLost()) e = undefined; // Android puo' buttare via i canvas in cache
  if (!e) {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = CACHE_R * 4;
    const cx = canvas.getContext('2d'); if (!cx) return null;
    cx.translate(CACHE_R * 2, CACHE_R * 2); paintPlanet(cx, CACHE_R, SCENERIES[i].planet, i + 3);
    if (planets.size >= 3) planets.clear();
    e = { canvas, cx }; planets.set(i, e);
  }
  return e.canvas;
}

/** Pianeta lontanissimo dello scenario `i`: si sposta pochissimo con la nave e torna in vista ogni qualche schermo. */
export function drawPlanet(ctx: Ctx, state: GameState, i: number, width: number, height: number, alpha: number): void {
  const p = SCENERIES[i].planet, R = Math.min(width, height) * p.size * 0.5, m = R * 2.2, spanX = width + m * 2.4, spanY = height + m * 2.4;
  const wrap = (v: number, span: number) => ((v % span) + span) % span;
  const x = wrap(width * p.x - state.camera.x * 0.035 + m, spanX) - m, y = wrap(height * p.y - state.camera.y * 0.035 + m, spanY) - m;
  if (x > width + m || y > height + m) return;
  const c = planetCanvas(i);
  ctx.save(); ctx.globalAlpha = alpha * 0.62; // tenue: non deve confondersi con nemici e proiettili
  if (c) ctx.drawImage(c, x - R * 2, y - R * 2, R * 4, R * 4); else { ctx.translate(x, y); paintPlanet(ctx, R, p, i + 3); }
  ctx.restore();
}
