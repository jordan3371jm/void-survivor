// ---------------------------------------------------------------------------
// Scenario dell'evento di Natale: un pianeta innevato di notte.
// Terreno ripetibile ancorato al mondo (si muove con la nave, come il pavimento dei giochi
// "survivor"), decorazioni sparse in modo deterministico (stessa posizione a ogni passaggio),
// luci calde dei lampioni, neve che cade su due piani e vignettatura ai bordi.
// Le immagini sono in public/assets/stage (create con uno script, nessun file esterno).
// ---------------------------------------------------------------------------
import type { GameState } from './types';

const BASE: string = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL || '/';
const imgs: Record<string, HTMLImageElement> = {};

function img(name: string): HTMLImageElement | null {
  if (typeof Image === 'undefined') return null;
  let i = imgs[name];
  if (!i) { i = new Image(); i.decoding = 'async'; i.src = `${BASE}assets/stage/${name}.webp`; imgs[name] = i; }
  return i.complete && i.naturalWidth > 0 ? i : null;
}

const STAGE_FILES = ['xmas_ground', 'pine_a', 'pine_b', 'pine_lit', 'rock_snow', 'ice_crystals', 'candy_lamp', 'holly', 'ice_patch_a', 'ice_patch_b', 'container_gift', 'container_capsule'];

/** Scarica in anticipo le immagini dello scenario (chiamata quando parte una partita). */
export function preloadStage(christmas: boolean): void {
  if (christmas) { for (const f of STAGE_FILES) img(f); }
  else { img('container_capsule'); }
}

/** Immagine di un contenitore da rompere (pacco regalo a Natale, capsula altrimenti). */
export function stageImage(name: 'container_gift' | 'container_capsule'): HTMLImageElement | null { return img(name); }

/** Un tile del terreno copre 1280 unita' del mondo. */
const GROUND_SCALE = 1.25;
let patterns = new WeakMap<CanvasRenderingContext2D, { src: HTMLImageElement; p: CanvasPattern }>();
let flakeSprite: HTMLCanvasElement | null = null;
let vignette: { w: number; h: number; c: HTMLCanvasElement } | null = null;

/** Da chiamare quando il canvas perde o riprende il contesto (vedi resetRenderCaches). */
export function resetStageCaches(): void { patterns = new WeakMap(); flakeSprite = null; vignette = null; }

/** Numero pseudo-casuale stabile per una cella del mondo (0..1). */
function hash(x: number, y: number, s: number): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 1103515245);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

type PropKind = 'pine_a' | 'pine_b' | 'pine_lit' | 'rock_snow' | 'ice_crystals' | 'candy_lamp' | 'holly';
/** w: larghezza di disegno di base; base: punto d'appoggio (frazione dell'altezza dell'immagine). */
const PROPS: { kind: PropKind; weight: number; w: number; base: number; glow?: string; glowY?: number }[] = [
  { kind: 'pine_a', weight: 0.24, w: 150, base: 0.96 },
  { kind: 'pine_b', weight: 0.2, w: 135, base: 0.96 },
  { kind: 'pine_lit', weight: 0.1, w: 160, base: 0.96, glow: '255, 190, 120', glowY: 0.5 },
  { kind: 'rock_snow', weight: 0.14, w: 105, base: 0.92 },
  { kind: 'ice_crystals', weight: 0.12, w: 110, base: 0.9, glow: '120, 220, 255', glowY: 0.55 },
  { kind: 'candy_lamp', weight: 0.1, w: 62, base: 0.93, glow: '255, 196, 110', glowY: 0.2 },
  { kind: 'holly', weight: 0.1, w: 92, base: 0.86 },
];
const PROP_TOTAL = PROPS.reduce((s, p) => s + p.weight, 0);
const CELL = 290;

interface Placed { kind: PropKind; x: number; y: number; w: number; h: number; flip: boolean; def: typeof PROPS[number]; img: HTMLImageElement }

/**
 * Terreno, lastre di ghiaccio e decorazioni. Disegnato prima di tutto il resto, con la stessa
 * trasformazione del mondo usata da renderGame (zoom sugli schermi piccoli compreso).
 */
export function drawChristmasStage(ctx: CanvasRenderingContext2D, state: GameState, width: number, height: number, zoom: number): void {
  const cam = state.camera;
  const halfW = width / 2 / zoom + 40, halfH = height / 2 / zoom + 40;
  const x0 = cam.x - halfW, y0 = cam.y - halfH, x1 = cam.x + halfW, y1 = cam.y + halfH;
  ctx.save();
  ctx.translate(width / 2, height / 2); ctx.scale(zoom, zoom); ctx.translate(-cam.x, -cam.y);

  // --- terreno ---
  const g = img('xmas_ground');
  let filled = false;
  if (g) {
    let pc = patterns.get(ctx);
    if (!pc || pc.src !== g) {
      const p = ctx.createPattern(g, 'repeat');
      if (p) { pc = { src: g, p }; patterns.set(ctx, pc); }
    }
    if (pc) {
      if (typeof DOMMatrix !== 'undefined' && pc.p.setTransform) pc.p.setTransform(new DOMMatrix([GROUND_SCALE, 0, 0, GROUND_SCALE, 0, 0]));
      ctx.fillStyle = pc.p; ctx.fillRect(x0, y0, x1 - x0, y1 - y0); filled = true;
    }
  }
  if (!filled) { ctx.fillStyle = '#4e6396'; ctx.fillRect(x0, y0, x1 - x0, y1 - y0); }

  // --- celle visibili: lastre di ghiaccio (piatte) e decorazioni ---
  const cx0 = Math.floor((x0 - 200) / CELL), cx1 = Math.floor((x1 + 200) / CELL);
  const cy0 = Math.floor((y0 - 200) / CELL), cy1 = Math.floor((y1 + 300) / CELL);
  const placed: Placed[] = [];
  for (let cy = cy0; cy <= cy1; cy++) {
    for (let cx = cx0; cx <= cx1; cx++) {
      // lastra di ghiaccio
      if (hash(cx, cy, 11) < 0.075) {
        const pi = img(hash(cx, cy, 12) < 0.5 ? 'ice_patch_a' : 'ice_patch_b');
        if (pi) {
          const s = 0.9 + hash(cx, cy, 13) * 0.7;
          const w = 300 * s, h = 200 * s;
          const px = (cx + 0.2 + hash(cx, cy, 14) * 0.6) * CELL, py = (cy + 0.2 + hash(cx, cy, 15) * 0.6) * CELL;
          ctx.save(); ctx.translate(px, py); if (hash(cx, cy, 16) < 0.5) ctx.scale(-1, 1);
          ctx.globalAlpha = 0.92; ctx.drawImage(pi, -w / 2, -h / 2, w, h); ctx.restore();
        }
      }
      // decorazione (la cella del punto di partenza resta libera)
      if ((cx === 0 || cx === -1) && (cy === 0 || cy === -1)) continue;
      if (hash(cx, cy, 1) > 0.62) continue;
      let r = hash(cx, cy, 2) * PROP_TOTAL; let def = PROPS[0];
      for (const p of PROPS) { if (r < p.weight) { def = p; break; } r -= p.weight; }
      const im = img(def.kind);
      if (!im) continue;
      const s = 0.85 + hash(cx, cy, 3) * 0.45;
      const w = def.w * s, h = w * im.naturalHeight / im.naturalWidth;
      placed.push({ kind: def.kind, def, img: im, w, h, flip: hash(cx, cy, 4) < 0.5,
        x: (cx + 0.15 + hash(cx, cy, 5) * 0.7) * CELL, y: (cy + 0.15 + hash(cx, cy, 6) * 0.7) * CELL });
    }
  }
  // dall'alto verso il basso: quelle piu' in basso coprono quelle dietro (vista di tre quarti)
  placed.sort((a, b) => a.y - b.y);
  // ombre (luce della luna dall'alto a sinistra)
  ctx.fillStyle = 'rgba(10, 14, 44, 0.26)';
  for (const p of placed) {
    const sw = p.kind === 'candy_lamp' ? p.w * 0.5 : p.w * 0.36;
    ctx.beginPath(); ctx.ellipse(p.x + sw * 0.35, p.y - 1, sw, sw * 0.28, 0, 0, Math.PI * 2); ctx.fill();
  }
  // pozze di luce calda a terra (lampioni e alberi addobbati)
  ctx.globalCompositeOperation = 'lighter';
  for (const p of placed) {
    if (p.kind !== 'candy_lamp' && p.kind !== 'pine_lit') continue;
    const rad = p.kind === 'candy_lamp' ? 150 : 120;
    const gx = p.x + (p.kind === 'candy_lamp' ? p.w * 0.3 * (p.flip ? -1 : 1) : 0), gy = p.y - 10;
    const gr = ctx.createRadialGradient(gx, gy, 0, gx, gy, rad);
    gr.addColorStop(0, 'rgba(255, 180, 100, 0.20)'); gr.addColorStop(1, 'rgba(255, 180, 100, 0)');
    ctx.fillStyle = gr; ctx.beginPath(); ctx.ellipse(gx, gy, rad, rad * 0.6, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';
  for (const p of placed) {
    const base = p.def.base;
    ctx.save(); ctx.translate(p.x, p.y); if (p.flip) ctx.scale(-1, 1);
    ctx.drawImage(p.img, -p.w / 2, -p.h * base, p.w, p.h);
    ctx.restore();
  }
  // aloni luminosi che pulsano piano (lanterne, cristalli, lucine)
  ctx.globalCompositeOperation = 'lighter';
  for (const p of placed) {
    if (!p.def.glow) continue;
    const pulse = 0.75 + 0.25 * Math.sin(state.time * (p.kind === 'pine_lit' ? 3.1 : 1.6) + p.x * 0.01);
    let gx = p.x, gy = p.y - p.h * p.def.base + p.h * (p.def.glowY || 0.5);
    if (p.kind === 'candy_lamp') gx += p.w * 0.3 * (p.flip ? -1 : 1);
    const rad = p.kind === 'candy_lamp' ? 46 : p.w * 0.6;
    const gr = ctx.createRadialGradient(gx, gy, 0, gx, gy, rad);
    gr.addColorStop(0, `rgba(${p.def.glow}, ${0.32 * pulse})`); gr.addColorStop(1, `rgba(${p.def.glow}, 0)`);
    ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(gx, gy, rad, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.restore();
}

/** Fiocco morbido (sfumato) disegnato una volta sola. */
function flake(): HTMLCanvasElement | null {
  if (flakeSprite) return flakeSprite;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const x = c.getContext('2d'); if (!x) return null;
  const g = x.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(240,246,255,0.85)'); g.addColorStop(1, 'rgba(220,235,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 32, 32);
  flakeSprite = c; return c;
}

/**
 * Neve che cade. front=false: fiocchi piccoli sopra il terreno e sotto i nemici;
 * front=true: pochi fiocchi grandi e sfocati davanti a tutto (danno profondita').
 */
export function drawSnow(ctx: CanvasRenderingContext2D, state: GameState, width: number, height: number, front: boolean): void {
  const f = flake(); if (!f) return;
  const n = front ? (state.lowFx ? 4 : 10) : (state.lowFx ? 36 : 80);
  const wind = 22; // il vento porta la neve un po' di lato
  const W = width + 80, H = height + 80;
  ctx.save();
  for (let i = 0; i < n; i++) {
    const k = i * 7.31 + (front ? 1000 : 0);
    const depth = front ? 1.35 + (i % 4) * 0.12 : 0.45 + ((i * 37) % 10) / 18;
    const speed = (front ? 70 : 34) * depth;
    const sway = Math.sin(state.time * (0.6 + (i % 5) * 0.13) + k) * 18 * depth;
    const par = front ? 1.25 : 0.75 * depth;
    let x = (k * 53.7 + state.time * wind * depth + sway - state.camera.x * par) % W;
    let y = (k * 31.9 + state.time * speed - state.camera.y * par) % H;
    if (x < 0) x += W; if (y < 0) y += H;
    const r = front ? 7 + (i % 3) * 3 : 1.6 + depth * 2.4;
    ctx.globalAlpha = front ? 0.32 : 0.55 + 0.4 * Math.min(1, depth - 0.45);
    ctx.drawImage(f, x - 40 - r, y - 40 - r, r * 2, r * 2);
  }
  ctx.restore();
}

/** Velo scuro ai bordi dello schermo: porta lo sguardo al centro, dove c'e' la nave. */
export function drawVignette(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  if (typeof document === 'undefined') return;
  const w = Math.round(width), h = Math.round(height);
  if (!vignette || vignette.w !== w || vignette.h !== h) {
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w / 4)); c.height = Math.max(1, Math.round(h / 4));
    const x = c.getContext('2d'); if (!x) return;
    const g = x.createRadialGradient(c.width / 2, c.height / 2, Math.min(c.width, c.height) * 0.38, c.width / 2, c.height / 2, Math.hypot(c.width, c.height) * 0.56);
    g.addColorStop(0, 'rgba(6, 8, 30, 0)'); g.addColorStop(1, 'rgba(6, 8, 30, 0.5)');
    x.fillStyle = g; x.fillRect(0, 0, c.width, c.height);
    vignette = { w, h, c };
  }
  ctx.drawImage(vignette.c, 0, 0, width, height);
}
