// Oggetti e materie degli attacchi dei boss (gocce, rocce infuocate, fiamme, pacchi, spuntoni, scoppi) disegnati con luce e volume
// invece che con sagome piatte. Sono solo disegni: misure, tempi e aree dei colpi li decide chi chiama.
import { drawGlow, noise, rgba, shade } from './glow';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

const stamps = new Map<string, HTMLCanvasElement>();
/** Timbro: un oggetto che si ripete a decine sullo schermo si disegna una volta sola (in un quadrato di lato 2, centrato) e poi si copia. */
function stamp(ctx: Ctx, key: string, size: number, paint: (c: Ctx, unit: number) => void): void {
  let img = stamps.get(key);
  if (!img) {
    const c = typeof document === 'undefined' ? null : document.createElement('canvas'), g = c?.getContext('2d'); if (!c || !g) { paint(ctx, size); return; }
    c.width = c.height = 160; g.translate(80, 80); paint(g, 80); if (stamps.size > 40) stamps.clear(); stamps.set(key, c); img = c;
  }
  ctx.drawImage(img, -size, -size, size * 2, size * 2);
}

/** Pezzo di carbone acceso (raggio `r`), gia' orientato da chi chiama. */
export function coal(ctx: Ctx, r: number): void { stamp(ctx, 'coal', r * 1.25, (c, u) => rock(c, 0, 0, u / 1.25, 0, 5, '#2c2626', '#ff8a3d')); }

/** Contorno morbido e irregolare che si muove piano. */
function soft(ctx: Ctx, r: number, seed: number, time: number, wobble = 0.12, n = 10): void {
  const at = (i: number) => { const a = i / n * TAU, q = r * (1 - wobble + wobble * 2 * noise(seed, i % n) + 0.03 * Math.sin(time * 6 + i * 2.1)); return [Math.cos(a) * q, Math.sin(a) * q]; };
  ctx.beginPath(); let [px, py] = at(n - 1), [x, y] = at(0); ctx.moveTo((px + x) / 2, (py + y) / 2);
  for (let i = 0; i < n; i++) { [px, py] = at(i); [x, y] = at((i + 1) % n); ctx.quadraticCurveTo(px, py, (px + x) / 2, (py + y) / 2); }
  ctx.closePath();
}

/** Goccia densa (acido, inchiostro): lucida in alto, scura sotto, con schizzi che la seguono lungo il verso `dir`. */
export function drop(ctx: Ctx, x: number, y: number, r: number, color: string, seed: number, time: number, dir: number): void {
  ctx.save(); ctx.translate(x, y); drawGlow(ctx, 0, 0, r * 1.9, color, false);
  for (let i = 1; i <= 4; i++) { const d = r * (0.75 + i * 0.42), q = r * (0.42 - i * 0.075), s = Math.sin(time * 9 + i * 1.9 + seed) * r * 0.14; ctx.globalAlpha = 0.95 - i * 0.17; ctx.fillStyle = shade(color, -0.22); ctx.beginPath(); ctx.arc(-Math.cos(dir) * d - Math.sin(dir) * s, -Math.sin(dir) * d + Math.cos(dir) * s, q, 0, TAU); ctx.fill(); }
  ctx.globalAlpha = 1; ctx.save(); ctx.rotate(dir); ctx.scale(1.14, 0.92); ctx.rotate(-dir);
  const g = ctx.createRadialGradient(-r * 0.32, -r * 0.38, r * 0.06, 0, 0, r * 1.08); g.addColorStop(0, shade(color, 0.62)); g.addColorStop(0.32, shade(color, 0.08)); g.addColorStop(0.78, shade(color, -0.45)); g.addColorStop(1, shade(color, -0.12));
  soft(ctx, r, seed, time, 0.055, 12); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = rgba(shade(color, 0.35), 0.7); ctx.lineWidth = 1.6; ctx.stroke(); ctx.restore();
  ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.beginPath(); ctx.ellipse(-r * 0.34, -r * 0.42, r * 0.2, r * 0.11, -0.6, 0, TAU); ctx.fill(); ctx.globalAlpha = 0.45; ctx.beginPath(); ctx.arc(r * 0.3, r * 0.34, r * 0.09, 0, TAU); ctx.fill();
  ctx.restore();
}

/** Roccia con spigoli in luce e in ombra e crepe incandescenti. */
export function rock(ctx: Ctx, x: number, y: number, r: number, rot: number, seed: number, base = '#5a3a28', hot = '#ffb14a'): void {
  const n = 9, P = Array.from({ length: n }, (_, i) => { const a = i / n * TAU + rot, q = r * (0.78 + 0.34 * noise(seed, i)); return [Math.cos(a) * q, Math.sin(a) * q]; });
  ctx.save(); ctx.translate(x, y); ctx.lineJoin = 'round';
  const g = ctx.createRadialGradient(-r * 0.4, -r * 0.45, r * 0.1, 0, 0, r * 1.15); g.addColorStop(0, shade(base, 0.4)); g.addColorStop(0.5, base); g.addColorStop(1, shade(base, -0.65));
  ctx.beginPath(); for (const p of P) ctx.lineTo(p[0], p[1]); ctx.closePath(); ctx.fillStyle = g; ctx.fill();
  const c = [Math.cos(rot + 1) * r * 0.16, Math.sin(rot + 1) * r * 0.16]; // facce: tutte partono da un punto interno
  for (let i = 0; i < n; i++) { const p = P[i], q = P[(i + 1) % n], light = -(p[1] + q[1]) - (p[0] + q[0]) * 0.6; ctx.fillStyle = light > 0 ? `rgba(255,235,205,${Math.min(0.2, light / r * 0.09)})` : `rgba(0,0,0,${Math.min(0.32, -light / r * 0.13)})`; ctx.beginPath(); ctx.moveTo(c[0], c[1]); ctx.lineTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.closePath(); ctx.fill(); }
  ctx.strokeStyle = hot; ctx.lineWidth = Math.max(1.2, r * 0.09); ctx.lineCap = 'round'; ctx.globalAlpha = 0.9;
  for (let i = 0; i < 3; i++) { const p = P[(i * 3 + 1) % n], q = P[(i * 3 + 2) % n]; ctx.beginPath(); ctx.moveTo(c[0], c[1]); ctx.lineTo((c[0] + p[0]) * 0.45, (c[1] + p[1]) * 0.45); ctx.lineTo(q[0] * 0.72, q[1] * 0.72); ctx.stroke(); }
  ctx.restore();
}

/** Scia di fuoco dietro un corpo in volo: larga e viva alla testa, si assottiglia e si spegne in coda. `dir` = verso del volo. */
export function fireTrail(ctx: Ctx, x: number, y: number, dir: number, len: number, w: number, color: string, time: number, seed: number): void {
  ctx.save(); ctx.translate(x, y); ctx.rotate(dir); ctx.globalCompositeOperation = 'lighter'; const a0 = ctx.globalAlpha;
  // tanti veli sottili, uno dentro l'altro: di lato la scia sfuma invece di finire con un bordo
  for (const [k, l, c, al] of [[1.12, 1, shade(color, -0.35), 0.16], [0.98, 0.95, shade(color, -0.3), 0.2], [0.84, 0.88, shade(color, -0.2), 0.24], [0.7, 0.8, shade(color, -0.08), 0.28], [0.55, 0.7, color, 0.34], [0.4, 0.58, shade(color, 0.3), 0.4], [0.26, 0.45, '#ffe9b8', 0.55]] as const) {
    const L = len * l, W = w * k, g = ctx.createLinearGradient(-L, 0, W * 0.5, 0); g.addColorStop(0, rgba(c, 0)); g.addColorStop(0.55, rgba(c, 0.35)); g.addColorStop(1, rgba(c, 0.95)); ctx.fillStyle = g; ctx.globalAlpha = a0 * al;
    ctx.beginPath(); ctx.moveTo(W * 0.5, 0); ctx.quadraticCurveTo(W * 0.4, -W * 0.52, -W * 0.3, -W * 0.5);
    ctx.bezierCurveTo(-L * 0.35, -W * (0.42 + 0.1 * Math.sin(time * 17 + seed)), -L * 0.7, W * 0.16 * Math.sin(time * 13 + seed), -L, W * 0.1 * Math.sin(time * 11 + seed)); ctx.bezierCurveTo(-L * 0.7, W * 0.2 + W * 0.16 * Math.sin(time * 13 + seed), -L * 0.35, W * (0.42 + 0.1 * Math.cos(time * 15 + seed)), -W * 0.3, W * 0.5);
    ctx.quadraticCurveTo(W * 0.4, W * 0.52, W * 0.5, 0); ctx.closePath(); ctx.fill();
  }
  for (let i = 0; i < 5; i++) { const q = (time * 1.6 + noise(seed, i)) % 1; ctx.globalAlpha = a0 * 0.8 * (1 - q); drawGlow(ctx, -len * (0.1 + 0.8 * q), (noise(seed, i + 7) - 0.5) * w * (1 + q), w * 0.14 * (1.2 - q), color); }
  ctx.restore();
}

/** Lingue di fuoco che salgono da un punto: `h` altezza, `w` mezza larghezza alla base. Otto pose preparate una volta, che si alternano sfumando. */
export function flames(ctx: Ctx, x: number, y: number, w: number, h: number, time: number, seed: number): void {
  if (h < 2) return; const a0 = ctx.globalAlpha, f = (time * 15 + noise(seed, 1) * 8) % 8, i = Math.floor(f), q = f - i, flip = noise(seed, 2) > 0.5 ? -1 : 1; ctx.save(); ctx.translate(x, y); ctx.globalCompositeOperation = 'lighter';
  for (const [k, al] of [[i, 1 - q], [(i + 1) % 8, q]] as const) { ctx.save(); ctx.globalAlpha = a0 * al; ctx.scale(flip * w * 1.35, h * 0.62); ctx.translate(0, -0.72); stamp(ctx, `fire${k}`, 1, (c, u) => { c.translate(0, u * 0.72); tongues(c, u / 1.35, u / 0.62 * 0.96, k / 8 * TAU); }); ctx.restore(); }
  for (let n = 0; n < 2; n++) { const z = (time * 1.3 + noise(seed, n + 20)) % 1; ctx.globalAlpha = a0 * (1 - z); drawGlow(ctx, (noise(seed, n + 25) - 0.5) * w * 1.6 + Math.sin(time * 5 + n) * 4, -h * (0.3 + 0.85 * z), 5 * (1.2 - z), '#ffb347'); }
  ctx.restore();
}
/** Una posa del fuoco; `ph` (0-2 pi) e' il momento del ciclo, che si chiude su se stesso. */
function tongues(ctx: Ctx, w: number, h: number, ph: number): void {
  ctx.globalCompositeOperation = 'lighter'; ctx.save(); ctx.scale(1, 0.27); ctx.globalAlpha = 0.8; drawGlow(ctx, 0, 0, w * 1.3, '#ff5a14', false); ctx.restore();
  const tongue = (cx: number, tw: number, th: number, o: number, c0: string, c1: string, al: number) => {
    const s1 = Math.sin(ph + o) * tw * 0.4, s2 = Math.sin(ph + o * 1.7 + 1) * tw * 0.65, g = ctx.createLinearGradient(0, tw * 0.3, 0, -th); g.addColorStop(0, rgba(c0, 0.95)); g.addColorStop(0.4, rgba(c0, 0.8)); g.addColorStop(0.75, rgba(c1, 0.55)); g.addColorStop(1, rgba(c1, 0));
    ctx.globalAlpha = al; ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(cx - tw, -tw * 0.1); ctx.bezierCurveTo(cx - tw * 1.15, -th * 0.34, cx - tw * 0.25 + s1, -th * 0.5, cx + s2, -th);
    ctx.bezierCurveTo(cx + tw * 0.35 + s1, -th * 0.55, cx + tw * 1.15, -th * 0.3, cx + tw, -tw * 0.1); ctx.quadraticCurveTo(cx, tw * 0.55, cx - tw, -tw * 0.1); ctx.closePath(); ctx.fill();
  };
  for (let i = 0; i < 4; i++) tongue((i - 1.5) * w * 0.42, w * 0.5, h * (0.6 + 0.32 * noise(7, i) + 0.08 * Math.sin(ph + i * 2)), i * 2.3, '#ff6a1a', '#d92a08', 0.75);
  tongue(-w * 0.16, w * 0.46, h * 0.82, 1, '#ffb02e', '#ff5a14', 0.8); tongue(w * 0.18, w * 0.4, h * 0.7, 4, '#ffb02e', '#ff5a14', 0.8); tongue(0, w * 0.28, h * 0.52, 6, '#fff3c4', '#ffb02e', 0.9);
}

/** Spuntone che esce dal suolo: una faccia in luce e una in ombra. */
export function spike(ctx: Ctx, x: number, y: number, w: number, h: number, low: string, tip: string): void {
  if (h < 1) return; const lean = Math.sin(x * 0.7 + y) * w * 0.35, g = ctx.createLinearGradient(0, y, 0, y - h); g.addColorStop(0, low); g.addColorStop(1, tip);
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x - w, y); ctx.lineTo(x + lean, y - h); ctx.lineTo(x + w, y); ctx.quadraticCurveTo(x, y + w * 0.5, x - w, y); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(4,20,46,0.34)'; ctx.beginPath(); ctx.moveTo(x + w * 0.12, y + w * 0.24); ctx.lineTo(x + lean, y - h); ctx.lineTo(x + w, y); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x - w * 0.78, y - h * 0.06); ctx.lineTo(x + lean, y - h); ctx.stroke();
}

/** Pacco regalo con volume, nastro e fiocco; `s` = lato. */
export function giftBox(ctx: Ctx, s: number, color: string): void { stamp(ctx, `gift${color}`, s * 0.85, (c, u) => paintGift(c, u / 0.85, color)); }
function paintGift(ctx: Ctx, s: number, color: string): void {
  const h = s / 2; ctx.save(); ctx.lineJoin = 'round';
  const face = ctx.createLinearGradient(-h, -h, h, h); face.addColorStop(0, shade(color, 0.32)); face.addColorStop(0.45, color); face.addColorStop(1, shade(color, -0.5));
  const gold = ctx.createLinearGradient(-h, -h, h, h); gold.addColorStop(0, '#fff6cf'); gold.addColorStop(0.5, '#ffd35a'); gold.addColorStop(1, '#b97a14');
  ctx.fillStyle = face; ctx.beginPath(); ctx.moveTo(-h * 0.92, -h * 0.52); ctx.lineTo(h * 0.92, -h * 0.52); ctx.lineTo(h * 0.84, h); ctx.lineTo(-h * 0.84, h); ctx.closePath(); ctx.fill();
  ctx.fillStyle = gold; ctx.fillRect(-s * 0.09, -h * 0.55, s * 0.18, s * 0.775);
  ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.fillRect(-h * 0.9, -h * 0.52, s * 0.9, s * 0.06);
  ctx.fillStyle = face; ctx.fillRect(-h * 1.04, -h * 0.86, s * 1.04, s * 0.19); ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fillRect(-h * 1.04, -h * 0.86, s * 1.04, s * 0.05); ctx.fillStyle = gold; ctx.fillRect(-s * 0.1, -h * 0.86, s * 0.2, s * 0.19);
  ctx.strokeStyle = 'rgba(60,24,0,0.5)'; ctx.lineWidth = Math.max(0.8, s * 0.03);
  for (const d of [-1, 1]) { ctx.fillStyle = gold; ctx.beginPath(); ctx.moveTo(0, -h * 0.86); ctx.bezierCurveTo(d * s * 0.12, -h * 1.5, d * s * 0.48, -h * 1.45, d * s * 0.3, -h * 1.02); ctx.quadraticCurveTo(d * s * 0.16, -h * 0.84, 0, -h * 0.86); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  ctx.fillStyle = '#fff1b8'; ctx.beginPath(); ctx.arc(0, -h * 0.92, s * 0.075, 0, TAU); ctx.fill(); ctx.restore();
}

/** Scoppio: lampo, luce colorata che sfuma, onda sottile e schegge. `k` va da 0 a 1. */
export function softBurst(ctx: Ctx, x: number, y: number, r: number, k: number, color: string, seed: number, shards: string[] = [color, '#ffffff']): void {
  const a = 1 - k, e = 1 - (1 - k) ** 3; ctx.save(); ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.85 * a; drawGlow(ctx, x, y, r * (1.05 + 0.35 * e), color, false); ctx.globalAlpha = Math.max(0, 1 - k * 2.2); drawGlow(ctx, x, y, r * (0.75 + 0.3 * e), shade(color, 0.6));
  ctx.globalAlpha = a; ctx.strokeStyle = shade(color, 0.45); ctx.lineWidth = 1 + 6 * a; ctx.beginPath(); ctx.arc(x, y, r * (0.5 + 0.55 * e), 0, TAU); ctx.stroke();
  ctx.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 9; i++) { const q = i / 9 * TAU + noise(seed, i) * 0.7, d = r * (0.25 + (0.75 + 0.35 * noise(seed, i + 11)) * e), z = r * (0.05 + 0.05 * noise(seed, i + 22)) * (0.5 + 0.5 * a); ctx.save(); ctx.translate(x + Math.cos(q) * d, y + Math.sin(q) * d); ctx.rotate(q + k * 7); ctx.globalAlpha = Math.min(1, a * 1.8); ctx.fillStyle = shards[i % shards.length]; ctx.beginPath(); ctx.moveTo(-z * 1.7, 0); ctx.lineTo(0, -z); ctx.lineTo(z * 1.5, z * 0.2); ctx.lineTo(-z * 0.2, z); ctx.closePath(); ctx.fill(); ctx.restore(); }
  ctx.restore();
}

/** Scatola a sorpresa: `pop` da 0 (chiusa) a 1 (pupazzo fuori), `bounce` fa oscillare la molla. */
export function jackBox(ctx: Ctx, s: number, color: string, pop: number, bounce: number, time: number): void {
  const h = s / 2; ctx.save(); ctx.lineJoin = 'round'; drawGlow(ctx, 0, 0, s * 1.15, color, false);
  const gold = ctx.createLinearGradient(-h, -h, h, h); gold.addColorStop(0, '#fff6cf'); gold.addColorStop(0.5, '#ffd35a'); gold.addColorStop(1, '#b97a14');
  const lid = () => { ctx.fillStyle = gold; ctx.fillRect(0, -s * 0.17, s, s * 0.17); ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(0, -s * 0.17, s, s * 0.045); };
  ctx.save(); ctx.translate(-h, -h); ctx.rotate(-1.9 * pop); if (pop > 0) lid(); ctx.restore();
  if (pop > 0) {
    // molla: spire disegnate dietro e davanti, poi la testa del pupazzo
    const top = -h - s * 1.15 * pop * (1 + bounce), sway = Math.sin(time * 16) * s * 0.07 * pop, turns = 6; ctx.lineCap = 'round';
    for (const [col, w, d] of [['#6d7484', s * 0.09, 1], ['#eef2fa', s * 0.05, 0]] as const) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); for (let i = 0; i <= turns * 10; i++) { const q = i / (turns * 10), y = -h + (top + h) * q + Math.cos(q * turns * TAU) * s * 0.05 + d; ctx.lineTo(Math.sin(q * turns * TAU) * s * 0.17 + sway * q, y); } ctx.stroke(); }
    const R = s * 0.33; ctx.translate(sway, top); ctx.rotate(Math.sin(time * 16) * 0.12 * pop);
    const skin = ctx.createRadialGradient(-R * 0.35, -R * 0.4, R * 0.1, 0, 0, R * 1.05); skin.addColorStop(0, '#fff3e0'); skin.addColorStop(0.6, '#ffd2a6'); skin.addColorStop(1, '#c98a58'); ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,90,90,0.45)'; for (const d of [-1, 1]) { ctx.beginPath(); ctx.arc(d * R * 0.55, R * 0.22, R * 0.2, 0, TAU); ctx.fill(); }
    for (const d of [-1, 1]) { ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(d * R * 0.34, -R * 0.14, R * 0.2, R * 0.27, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#1b1020'; ctx.beginPath(); ctx.arc(d * R * 0.32, -R * 0.08, R * 0.11, 0, TAU); ctx.fill(); }
    ctx.strokeStyle = '#7a1420'; ctx.lineWidth = R * 0.12; ctx.beginPath(); ctx.arc(0, R * 0.18, R * 0.46, 0.25, Math.PI - 0.25); ctx.stroke();
    const nose = ctx.createRadialGradient(-R * 0.06, R * 0.04, 1, 0, R * 0.1, R * 0.2); nose.addColorStop(0, '#ffd0d0'); nose.addColorStop(1, '#ff1f36'); ctx.fillStyle = nose; ctx.beginPath(); ctx.arc(0, R * 0.1, R * 0.19, 0, TAU); ctx.fill();
    const hat = ctx.createLinearGradient(-R, 0, R, 0); hat.addColorStop(0, '#7dffa6'); hat.addColorStop(0.5, '#2fd368'); hat.addColorStop(1, '#0f7a37'); ctx.fillStyle = hat; ctx.beginPath(); ctx.moveTo(-R * 0.94, -R * 0.44); ctx.quadraticCurveTo(-R * 0.4, -R * 1.2, R * 0.12, -R * 2.05); ctx.quadraticCurveTo(R * 0.5, -R * 1.1, R * 0.94, -R * 0.44); ctx.quadraticCurveTo(0, -R * 0.72, -R * 0.94, -R * 0.44); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff6d8'; ctx.beginPath(); ctx.arc(R * 0.12, -R * 2.05, R * 0.2, 0, TAU); ctx.fill(); ctx.rotate(-Math.sin(time * 16) * 0.12 * pop); ctx.translate(-sway, -top);
  }
  const face = ctx.createLinearGradient(-h, -h, h, h); face.addColorStop(0, shade(color, 0.3)); face.addColorStop(0.45, color); face.addColorStop(1, shade(color, -0.55)); ctx.fillStyle = face; ctx.fillRect(-h, -h, s, s);
  ctx.strokeStyle = gold; ctx.lineWidth = s * 0.07; ctx.strokeRect(-h + s * 0.035, -h + s * 0.035, s * 0.93, s * 0.93);
  ctx.fillStyle = gold; ctx.font = `900 ${Math.round(s * 0.58)}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('?', 0, s * 0.05);
  if (pop <= 0) { ctx.save(); ctx.translate(-h, -h); lid(); ctx.restore(); ctx.strokeStyle = '#d5dae6'; ctx.lineWidth = s * 0.06; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(h, 0); ctx.lineTo(h + s * 0.16, 0); ctx.lineTo(h + s * 0.16 + Math.cos(time * 14) * s * 0.13, Math.sin(time * 14) * s * 0.13); ctx.stroke(); }
  ctx.restore();
}

/** Lama a mezzaluna che spazza il ventaglio da `from` a `tip` (radianti) sul raggio `R`: spessa verso la punta, sfumata in coda e all'interno. */
export function crescent(ctx: Ctx, R: number, from: number, tip: number, color: string): void {
  if (tip - from < 0.02) return; const a0 = ctx.globalAlpha, n = 28; ctx.save(); ctx.globalCompositeOperation = 'lighter';
  // tanti veli quasi trasparenti: la lama sfuma verso l'interno senza fasce
  for (let j = 0; j < 14; j++) {
    const z = j / 13, inner = 0.5 + 0.45 * z, s = from + (tip - from) * 0.62 * z ** 1.3; ctx.globalAlpha = a0 * (0.1 + 0.16 * z * z); ctx.fillStyle = z < 0.75 ? shade(color, z * 0.6) : '#ffffff'; ctx.beginPath(); ctx.arc(0, 0, R, s, tip);
    for (let i = n; i >= 0; i--) { const t = i / n, q = s + (tip - s) * t, r = R * (1 - (1 - inner) * Math.sin(Math.PI * t ** 1.5)); ctx.lineTo(Math.cos(q) * r, Math.sin(q) * r); }
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

/** Coda corazzata lungo l'asse x fino a `L`, con il pungiglione in punta. */
export function stinger(ctx: Ctx, L: number, color: string): void {
  const n = 8, at = (q: number) => Math.sin(q * 3) * 16; ctx.save();
  for (let i = 0; i < n; i++) {
    const q = (i + 0.4) / n, x = L * q, y = at(q), w = L * 0.082, h = 18 - i * 1.35, tilt = Math.atan2(at(q + 0.05) - at(q - 0.05), L * 0.1), g = ctx.createLinearGradient(0, -h, 0, h);
    g.addColorStop(0, shade(color, 0.45)); g.addColorStop(0.35, shade(color, -0.12)); g.addColorStop(1, shade(color, -0.75)); ctx.save(); ctx.translate(x, y); ctx.rotate(tilt); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-w, -h * 0.72); ctx.quadraticCurveTo(0, -h * 1.12, w * 0.95, -h * 0.8); ctx.quadraticCurveTo(w * 1.3, 0, w * 0.95, h * 0.8); ctx.quadraticCurveTo(0, h * 1.12, -w, h * 0.72); ctx.quadraticCurveTo(-w * 0.6, 0, -w, -h * 0.72); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = rgba(shade(color, -0.85), 0.8); ctx.lineWidth = 1.4; ctx.stroke(); ctx.restore();
  }
  const y = at(0.95), g = ctx.createLinearGradient(L * 0.88, 0, L + 32, 0); g.addColorStop(0, shade(color, -0.35)); g.addColorStop(0.5, '#ffe2a0'); g.addColorStop(1, '#ffffff');
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(L * 0.88, y - 12); ctx.quadraticCurveTo(L + 6, y - 15, L + 32, 0); ctx.quadraticCurveTo(L + 4, y + 7, L * 0.88, y + 12); ctx.closePath(); ctx.fill(); ctx.restore();
}

/** Fila di denti ricurvi su una mascella lungo l'asse x fino a `R`; `side` = -1 sopra, 1 sotto. */
export function jaw(ctx: Ctx, R: number, side: number, gum: string): void {
  ctx.save(); ctx.scale(1, side); const n = 7;
  const g = ctx.createLinearGradient(0, 0, 0, R * 0.13); g.addColorStop(0, gum); g.addColorStop(1, rgba(shade(gum, -0.7), 0)); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(R * 0.12, 0); ctx.quadraticCurveTo(R * 0.55, -R * 0.05, R * 0.98, 0); ctx.quadraticCurveTo(R * 0.6, R * 0.16, R * 0.12, R * 0.05); ctx.closePath(); ctx.fill();
  for (let i = 0; i < n; i++) {
    const x = R * (0.18 + 0.7 * i / (n - 1) + (side > 0 ? 0.058 : 0)), w = R * 0.05, h = R * (0.1 + 0.07 * Math.sin((i + 1) / (n + 1) * Math.PI)) * (i % 2 ? 0.8 : 1.1), t = ctx.createLinearGradient(x - w, 0, x + w, 0);
    t.addColorStop(0, '#ffffff'); t.addColorStop(0.55, '#efe4d2'); t.addColorStop(1, '#8a7466'); ctx.fillStyle = t; ctx.beginPath(); ctx.moveTo(x - w, 0); ctx.quadraticCurveTo(x - w * 0.5, -h * 0.6, x - w * 0.25, -h); ctx.quadraticCurveTo(x + w * 0.9, -h * 0.55, x + w, 0); ctx.quadraticCurveTo(x, h * 0.12, x - w, 0); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}
