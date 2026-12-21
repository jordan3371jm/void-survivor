// ---------------------------------------------------------------------------
// Scenario dell'evento di Natale: lo spazio in versione natalizia.
// Nebulosa rossa e verde che scorre piano (come lo sfondo normale), un pianeta ghiacciato lontano,
// palline di Natale e asteroidi innevati che fluttuano su due piani di profondita' dietro l'azione,
// e neve spaziale che cade su due piani.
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

const STAGE_FILES = ['xmas_nebula', 'frozen_planet', 'bauble_red', 'bauble_gold', 'bauble_green', 'ice_rock_a', 'ice_rock_b', 'container_gift', 'container_capsule'];

/** Scarica in anticipo le immagini dello scenario (chiamata quando parte una partita). */
export function preloadStage(christmas: boolean): void {
  if (christmas) { for (const f of STAGE_FILES) img(f); }
  else { img('container_capsule'); }
}

/** Immagine di un contenitore da rompere (pacco regalo a Natale, capsula altrimenti). */
export function stageImage(name: 'container_gift' | 'container_capsule'): HTMLImageElement | null { return img(name); }

let nebTile: { src: HTMLImageElement; w: number; h: number; c: HTMLCanvasElement } | null = null;
let flakeSprite: HTMLCanvasElement | null = null;

/** Da chiamare quando il canvas perde o riprende il contesto (vedi resetRenderCaches). */
export function resetStageCaches(): void { nebTile = null; flakeSprite = null; }

/** Numero pseudo-casuale stabile per una cella (0..1). */
function hash(x: number, y: number, s: number): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 1103515245);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Nebulosa gia' ridotta alla misura del tile, con un velo scuro perche' non competa con nemici e colpi. */
function nebulaTile(src: HTMLImageElement, w: number, h: number): HTMLCanvasElement | null {
  const pw = Math.max(1, Math.round(w)), ph = Math.max(1, Math.round(h));
  if (nebTile && nebTile.src === src && nebTile.w === pw && nebTile.h === ph) return nebTile.c;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = pw; c.height = ph;
  const x = c.getContext('2d'); if (!x) return null;
  x.imageSmoothingQuality = 'high';
  x.drawImage(src, 0, 0, pw, ph);
  x.fillStyle = 'rgba(4, 5, 14, 0.3)'; x.fillRect(0, 0, pw, ph);
  nebTile = { src, w: pw, h: ph, c };
  return c;
}

const DECOS = ['bauble_red', 'bauble_gold', 'bauble_green', 'ice_rock_a', 'ice_rock_b'] as const;

/**
 * Un piano di decorazioni che fluttuano: si muovono con la telecamera piu' lentamente del gioco
 * (parallasse), quindi si leggono come sfondo lontano e non come nemici.
 */
function decoLayer(ctx: CanvasRenderingContext2D, state: GameState, width: number, height: number,
  par: number, cell: number, minS: number, maxS: number, alpha: number, prob: number, seed: number): void {
  const ox = state.camera.x * par - width / 2, oy = state.camera.y * par - height / 2;
  const cx0 = Math.floor((ox - maxS) / cell), cx1 = Math.floor((ox + width + maxS) / cell);
  const cy0 = Math.floor((oy - maxS) / cell), cy1 = Math.floor((oy + height + maxS) / cell);
  ctx.globalAlpha = alpha;
  for (let cy = cy0; cy <= cy1; cy++) {
    for (let cx = cx0; cx <= cx1; cx++) {
      if (hash(cx, cy, seed) > prob) continue;
      if (Math.abs(cx + 0.5) < 1.2 && Math.abs(cy + 0.5) < 1.2) continue; // niente decorazioni sotto la nave alla partenza
      const kind = DECOS[Math.floor(hash(cx, cy, seed + 1) * DECOS.length)];
      const im = img(kind); if (!im) continue;
      const size = minS + hash(cx, cy, seed + 2) * (maxS - minS);
      const phase = hash(cx, cy, seed + 3) * 6.28;
      const x = (cx + 0.15 + hash(cx, cy, seed + 4) * 0.7) * cell - ox;
      const y = (cy + 0.15 + hash(cx, cy, seed + 5) * 0.7) * cell - oy + Math.sin(state.time * 0.5 + phase) * 6;
      const w = size, h = size * im.naturalHeight / im.naturalWidth;
      const isRock = kind.startsWith('ice_rock');
      // palline: dondolano appese al nulla; asteroidi: ruotano piano
      const rot = isRock ? phase + state.time * (hash(cx, cy, seed + 6) < 0.5 ? 0.12 : -0.12) : Math.sin(state.time * 0.7 + phase) * 0.14;
      ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
      ctx.drawImage(im, -w / 2, -h / 2, w, h);
      ctx.restore();
    }
  }
  ctx.globalAlpha = 1;
}

/**
 * Sfondo dell'evento di Natale, disegnato in coordinate dello schermo prima del mondo di gioco.
 * (zoom e' accettato per compatibilita': lo sfondo non si ingrandisce, come quello normale)
 */
export function drawChristmasStage(ctx: CanvasRenderingContext2D, state: GameState, width: number, height: number, _zoom: number): void {
  const cam = state.camera;
  // --- nebulosa natalizia con parallasse lenta ---
  const bg = img('xmas_nebula');
  if (bg) {
    const s = Math.max(0.75, Math.min(width, height) / 1100);
    const tw = bg.naturalWidth * s, th = bg.naturalHeight * s;
    const ds = typeof ctx.getTransform === 'function' ? (ctx.getTransform().a || 1) : 1;
    const tile = nebulaTile(bg, (tw + 1) * ds, (th + 1) * ds);
    if (tile) {
      const offX = ((cam.x * 0.08) % tw + tw) % tw, offY = ((cam.y * 0.08) % th + th) % th;
      for (let y = -offY; y < height; y += th) {
        for (let x = -offX; x < width; x += tw) ctx.drawImage(tile, Math.round(x * ds) / ds, Math.round(y * ds) / ds, tile.width / ds, tile.height / ds);
      }
    }
  }
  // --- pianeta ghiacciato lontanissimo: torna in vista ogni qualche schermo ---
  const pl = img('frozen_planet');
  if (pl) {
    const pw = Math.min(width, height) * 0.4, ph = pw * pl.naturalHeight / pl.naturalWidth;
    const spanX = width + pw * 4, spanY = height + ph * 4;
    let px = (width * 0.74 - cam.x * 0.035 + pw) % spanX; if (px < 0) px += spanX; px -= pw;
    let py = (height * 0.24 - cam.y * 0.035 + ph) % spanY; if (py < 0) py += spanY; py -= ph;
    ctx.globalAlpha = 0.55; ctx.drawImage(pl, px - pw / 2, py - ph / 2, pw, ph); ctx.globalAlpha = 1;
  }
  // --- decorazioni che fluttuano: piano lontano (piccole e tenui) e piano medio ---
  decoLayer(ctx, state, width, height, 0.2, 420, 30, 50, 0.38, 0.42, 31);
  if (!state.lowFx) decoLayer(ctx, state, width, height, 0.42, 620, 56, 88, 0.55, 0.36, 57);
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
