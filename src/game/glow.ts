// Bagliori pronti: un cerchio sfumato per colore, disegnato una volta sola e poi copiato.
// Costa molto meno di shadowBlur e di un gradiente nuovo per ogni proiettile a ogni frame.

const SIZE = 64;
const MAX_COLORS = 80;
interface Entry { canvas: HTMLCanvasElement; cx: CanvasRenderingContext2D & { isContextLost?: () => boolean } }
let cache = new Map<string, Entry>();

const parsed = new Map<string, [number, number, number]>();
/** Componenti di un colore '#rrggbb' (bianco se il formato e' diverso). */
export function rgb(color: string): [number, number, number] {
  let v = parsed.get(color);
  if (!v) {
    const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(color);
    v = m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : [255, 255, 255];
    parsed.set(color, v);
  }
  return v;
}
export function rgba(color: string, a: number): string {
  const [r, g, b] = rgb(color);
  return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
}
/** Colore spostato verso il bianco (k > 0) o verso il nero (k < 0). */
export function shade(color: string, k: number): string {
  const t = k > 0 ? 255 : 0, q = Math.abs(k);
  const [r, g, b] = rgb(color).map(c => Math.round(c + (t - c) * q));
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

function paint(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, core: boolean): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  if (core) { g.addColorStop(0, '#ffffff'); g.addColorStop(0.16, rgba(shade(color, 0.65), 0.95)); g.addColorStop(0.38, rgba(color, 0.55)); }
  else { g.addColorStop(0, rgba(color, 0.75)); g.addColorStop(0.4, rgba(color, 0.34)); }
  g.addColorStop(0.7, rgba(color, 0.12)); g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
}

/** Bagliore rotondo di raggio r. core = con il centro bianco (proiettili), altrimenti alone morbido. */
export function drawGlow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, core = true): void {
  if (!(r > 0.5)) return;
  if (typeof document === 'undefined') { paint(ctx, x, y, r, color, core); return; }
  const key = (core ? 'c' : 's') + color;
  let e = cache.get(key);
  // su Android il contenuto dei canvas in cache si puo' perdere: in quel caso si rifa'
  if (e && typeof e.cx.isContextLost === 'function' && e.cx.isContextLost()) e = undefined;
  if (!e) {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = SIZE;
    const cx = canvas.getContext('2d');
    if (!cx) { paint(ctx, x, y, r, color, core); return; }
    paint(cx, SIZE / 2, SIZE / 2, SIZE / 2, color, core);
    if (cache.size >= MAX_COLORS) cache.clear();
    e = { canvas, cx }; cache.set(key, e);
  }
  ctx.drawImage(e.canvas, x - r, y - r, r * 2, r * 2);
}

export function resetGlowCache(): void { cache = new Map(); vignette = null; }

let vignette: Entry | null = null;
/** Bordo rosso dello schermo (colpo subito, poca vita). Si prepara una volta sola. */
export function drawDangerVignette(ctx: CanvasRenderingContext2D, w: number, h: number, alpha: number): void {
  if (alpha <= 0.01) return;
  const make = (cx: CanvasRenderingContext2D, W: number, H: number) => {
    const g = cx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.36, W / 2, H / 2, Math.hypot(W, H) * 0.52);
    g.addColorStop(0, 'rgba(255,20,50,0)'); g.addColorStop(0.55, 'rgba(255,20,50,0.28)'); g.addColorStop(1, 'rgba(200,0,30,0.95)'); cx.fillStyle = g; cx.fillRect(0, 0, W, H);
  };
  ctx.save(); ctx.globalAlpha = Math.min(1, alpha);
  if (typeof document === 'undefined') { make(ctx, w, h); ctx.restore(); return; }
  // alla misura esatta dello schermo: copiarlo cosi' com'e' costa 7 volte meno che ingrandirne uno piccolo
  const m = typeof ctx.getTransform === 'function' ? ctx.getTransform() : null, W = Math.round(w * (m?.a || 1)), H = Math.round(h * (m?.d || 1));
  if (vignette && (vignette.canvas.width !== W || vignette.canvas.height !== H || (typeof vignette.cx.isContextLost === 'function' && vignette.cx.isContextLost()))) vignette = null;
  if (!vignette) { const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H; const cx = canvas.getContext('2d'); if (cx) { make(cx, W, H); vignette = { canvas, cx }; } }
  if (vignette) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(vignette.canvas, 0, 0); }
  ctx.restore();
}

/** Numero 0..1 sempre uguale per la stessa coppia (seme, indice): forme irregolari ma ferme quando il gioco e' in pausa. */
export function noise(seed: number, i: number): number {
  const v = Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453;
  return v - Math.floor(v);
}

/** Saetta spezzata tra due punti: `jag` e' lo scarto massimo, `seed` ne fissa la forma. */
export function boltPath(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, jag: number, seed: number, segs = 7): void {
  const nx = -(y2 - y1), ny = x2 - x1; const len = Math.hypot(nx, ny) || 1;
  ctx.beginPath(); ctx.moveTo(x1, y1);
  for (let i = 1; i < segs; i++) {
    const k = i / segs, off = (noise(seed, i) - 0.5) * 2 * jag * Math.sin(k * Math.PI);
    ctx.lineTo(x1 + (x2 - x1) * k + nx / len * off, y1 + (y2 - y1) * k + ny / len * off);
  }
  ctx.lineTo(x2, y2);
}
