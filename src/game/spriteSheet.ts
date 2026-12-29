// Nemici gia' ruotati (modalita' leggera, o folla su uno schermo a densita' normale).
// Senza accelerazione grafica un'immagine ruotata costa quasi 20 volte piu' della stessa immagine copiata dritta, e con
// 200 nemici era quasi tutto il tempo del disegno. Qui ogni tipo di nemico si disegna una volta sola nelle direzioni che
// servono, alla misura esatta dello schermo; a ogni fotogramma si copia la casella giusta su pixel interi.
import type { Enemy } from './types';

const COLS = 8, ROWS = 6;
export const DIRECTIONS = COLS * ROWS;
/** Fogli tenuti in memoria e loro peso massimo in pixel: bastano per un'ondata piu' i nemici speciali. */
const MAX_SHEETS = 22, MAX_PIXELS = 24e6;
/** Un foglio usato negli ultimi disegni serve ancora: buttarlo vorrebbe dire rifarlo subito, a ogni fotogramma. */
const IN_USE = 1200;
const TAU = Math.PI * 2;
type Ctx = CanvasRenderingContext2D & { isContextLost?: () => boolean };
interface Sheet { canvas: HTMLCanvasElement; cx: Ctx; cell: number; done: Uint8Array; used: number }
const sheets = new Map<string, Sheet>();
let draws = 0, pixels = 0;
export function resetSpriteSheets(): void { sheets.clear(); pixels = 0; }
const drop = (key: string, s: Sheet): void => { sheets.delete(key); pixels -= s.canvas.width * s.canvas.height; s.canvas.width = s.canvas.height = 1; };
/** Fa posto per un foglio nuovo buttando i meno usati. false = servono tutti, quindi il tipo nuovo si disegna nel modo normale. */
function makeRoom(size: number): boolean {
  while (sheets.size && (sheets.size >= MAX_SHEETS || pixels + size > MAX_PIXELS)) {
    let key = '', old: Sheet | null = null; for (const [k, s] of sheets) if (!old || s.used < old.used) { key = k; old = s; }
    if (draws - old!.used < IN_USE) return false;
    drop(key, old!);
  }
  return true;
}

/** Casella (0..DIRECTIONS-1) piu' vicina a un angolo qualsiasi. */
export const directionOf = (angle: number): number => ((Math.round(angle / TAU * DIRECTIONS) % DIRECTIONS) + DIRECTIONS) % DIRECTIONS;

/**
 * Disegna `type` centrato sull'origine del contesto, ruotato di `angle`. false = non si puo' (niente canvas, contesto
 * ruotato): chi chiama disegna nel modo normale. `paint` disegna l'immagine dritta, centrata, larga `size`.
 */
export function drawTurned(ctx: CanvasRenderingContext2D, type: Enemy['type'], size: number, angle: number, paint: (cx: CanvasRenderingContext2D, size: number) => void): boolean {
  if (typeof document === 'undefined' || typeof ctx.getTransform !== 'function') return false;
  const m = ctx.getTransform(); if (Math.abs(m.b) > 1e-3 || Math.abs(m.c) > 1e-3 || !(m.a > 0)) return false;
  const px = Math.round(size * m.a), key = type + px; draws++;
  let s = sheets.get(key);
  if (s && typeof s.cx.isContextLost === 'function' && s.cx.isContextLost()) { drop(key, s); s = undefined; }
  if (!s) {
    const cell = Math.ceil(px * 1.42) + 2; if (!makeRoom(cell * COLS * cell * ROWS)) return false;
    const canvas = document.createElement('canvas'); canvas.width = cell * COLS; canvas.height = cell * ROWS;
    const cx = canvas.getContext('2d') as Ctx | null; if (!cx) return false;
    s = { canvas, cx, cell, done: new Uint8Array(DIRECTIONS), used: draws }; sheets.set(key, s); pixels += canvas.width * canvas.height;
  }
  s.used = draws;
  const d = directionOf(angle), sx = (d % COLS) * s.cell, sy = Math.floor(d / COLS) * s.cell;
  if (!s.done[d]) {
    s.done[d] = 1; s.cx.save(); s.cx.beginPath(); s.cx.rect(sx, sy, s.cell, s.cell); s.cx.clip();
    s.cx.translate(sx + s.cell / 2, sy + s.cell / 2); s.cx.rotate(d / DIRECTIONS * TAU); paint(s.cx, px); s.cx.restore();
  }
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(s.canvas, sx, sy, s.cell, s.cell, Math.round(m.e - s.cell / 2), Math.round(m.f - s.cell / 2), s.cell, s.cell);
  ctx.restore();
  return true;
}
