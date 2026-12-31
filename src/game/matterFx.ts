// Oggetti e materie degli attacchi dei boss (gocce, rocce infuocate, fiamme, pacchi, spuntoni, scoppi) disegnati con luce e volume
// invece che con sagome piatte. Sono solo disegni: misure, tempi e aree dei colpi li decide chi chiama.
import { drawGlow, noise, rgba, shade } from './glow';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

const stamps = new Map<string, HTMLCanvasElement>();
/** Da chiamare quando il canvas perde o riprende il contesto: le figure preparate vanno rifatte. */
export function resetStamps(): void { stamps.clear(); }
/** Timbro: un oggetto che si ripete a decine sullo schermo si disegna una volta sola (in un quadrato di lato 2, centrato) e poi si copia. */
export function stamp(ctx: Ctx, key: string, size: number, paint: (c: Ctx, unit: number) => void, px = 160, box?: readonly [number, number, number, number]): void {
  // la copia pronta e' grande circa quanto serve: rimpicciolita di cinque volte farebbe bordi seghettati (size 1 = la scala la mette chi chiama)
  if (size > 1) { px = Math.min(px, 2 ** Math.ceil(Math.log2(size * 2.5))); key += px; }
  let img = stamps.get(key);
  if (!img) {
    const c = typeof document === 'undefined' ? null : document.createElement('canvas'), g = c?.getContext('2d'); if (!c || !g) { ctx.save(); paint(ctx, size); ctx.restore(); return; }
    c.width = c.height = px; g.translate(px / 2, px / 2); paint(g, px / 2); if (stamps.size > 160) stamps.clear(); stamps.set(key, c); img = c;
  }
  // `box` (sinistra, alto, destra, basso, da -1 a 1): si copia solo la parte disegnata, il vuoto intorno costa quanto il pieno
  if (box) { const [x0, y0, x1, y1] = box, h = img.width / 2; ctx.drawImage(img, (x0 + 1) * h, (y0 + 1) * h, (x1 - x0) * h, (y1 - y0) * h, x0 * size, y0 * size, (x1 - x0) * size, (y1 - y0) * size); return; }
  ctx.drawImage(img, -size, -size, size * 2, size * 2);
}

/** Pezzo di carbone acceso (raggio `r`), gia' orientato da chi chiama. */
export function coal(ctx: Ctx, r: number): void { stamp(ctx, 'coal', r * 1.25, (c, u) => rock(c, 0, 0, u / 1.25, 0, 5, '#2c2626', '#ff8a3d')); }

/** Rettangolo con gli angoli tondi: fatto a mano perche' i telefoni meno recenti non hanno quello del browser. */
export function plate(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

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
  ctx.save(); ctx.translate(x, y); ctx.rotate(dir); ctx.globalCompositeOperation = 'lighter'; const a0 = ctx.globalAlpha, sway = 0.94 + 0.06 * Math.sin(time * 23 + seed);
  ctx.save(); ctx.translate(-len * 0.5 + w * 0.17, 0); ctx.scale((len + w * 0.34) / 2, w * 0.62 * sway);
  // tanti veli sottili preparati una volta sola: ai lati la scia sfuma senza bordi ne' fasce
  stamp(ctx, `trail${color}`, 1, (c, u) => { c.globalCompositeOperation = 'lighter'; for (let i = 0; i < 26; i++) { const z = i / 25, h = u * 0.98 * (1 - z * 0.86), tip = -u * (0.98 - z * 0.95), nose = u * (0.97 - 0.14 * z), col = z < 0.6 ? shade(color, -0.35 + z * 0.75) : '#ffe9b8', g = c.createLinearGradient(tip, 0, u * 0.7, 0); g.addColorStop(0, rgba(col, 0)); g.addColorStop(0.6, rgba(col, 0.4)); g.addColorStop(1, rgba(col, 1)); c.globalAlpha = 0.05 + 0.07 * z; c.fillStyle = g; c.beginPath(); c.moveTo(tip, 0); c.bezierCurveTo(-u * 0.25, -h * 0.55, u * 0.45, -h, u * 0.72, -h * 0.9); c.quadraticCurveTo(nose, -h * 0.8, nose, 0); c.quadraticCurveTo(nose, h * 0.8, u * 0.72, h * 0.9); c.bezierCurveTo(u * 0.45, h, -u * 0.25, h * 0.55, tip, 0); c.closePath(); c.fill(); } }, 384);
  ctx.restore();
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
export function crescent(ctx: Ctx, R: number, from: number, tip: number, color: string, depth = 0.5): void {
  if (tip - from < 0.02) return; const a0 = ctx.globalAlpha, n = 28; ctx.save(); ctx.globalCompositeOperation = 'lighter';
  // tanti veli quasi trasparenti: la lama sfuma verso l'interno senza fasce
  for (let j = 0; j < 30; j++) {
    const z = j / 29, inner = 1 - depth * (1 - 0.9 * z), s = from + (tip - from) * 0.62 * z ** 1.3; ctx.globalAlpha = a0 * (0.045 + 0.08 * z * z); ctx.fillStyle = z < 0.75 ? shade(color, z * 0.6) : '#ffffff'; ctx.beginPath(); ctx.arc(0, 0, R, s, tip);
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

/** Tentacolo lungo l'asse x: corpo carnoso che ondeggia, si assottiglia in punta, luce sopra, ombra e ventose sotto. `soft` = tratto iniziale che sfuma (esce dal corpo del boss). */
export function tentacle(ctx: Ctx, L: number, W: number, color: string, wave: number, amp: number, curl = 0, soft = 0): void {
  if (L < 4) return; const n = Math.max(12, Math.min(40, Math.ceil(L / 36))), X: number[] = [], Y: number[] = [], H: number[] = [], long = Math.min(1, L / 500);
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = L * t, calm = Math.min(1, x / (W * 2.5)); X.push(L * (t - curl * t * t * 0.35));
    Y.push((Math.sin(wave + (curl ? t * 5.2 : x * 0.0125 + t * 1.4)) * amp + Math.sin(wave * 0.6 + x * 0.031) * amp * 0.35) * calm + curl * L * 0.42 * t * t * t); H.push(W * 0.5 * (1 - (0.45 + 0.13 * (1 - long)) * t - (0.5 - 0.13 * (1 - long)) * t ** 5));
  }
  const paint = (c: string, al = 1) => { if (soft <= 0) return rgba(c, al); const g = ctx.createLinearGradient(soft * 0.25, 0, soft, 0); g.addColorStop(0, rgba(c, 0)); g.addColorStop(1, rgba(c, al)); return g; };
  // striscia del corpo fra due quote della sezione (-1 bordo in luce, 1 bordo in ombra)
  const band = (u: number, d: number, g = 0) => {
    ctx.beginPath(); ctx.moveTo(X[0], Y[0] + H[0] * u - g);
    for (let i = 1; i < n; i++) ctx.quadraticCurveTo(X[i], Y[i] + H[i] * u - g, (X[i] + X[i + 1]) / 2, (Y[i] + Y[i + 1] + (H[i] + H[i + 1]) * u) / 2 - g);
    ctx.lineTo(X[n] + g, Y[n]);
    for (let i = n - 1; i > 0; i--) ctx.quadraticCurveTo(X[i], Y[i] + H[i] * d + g, (X[i] + X[i - 1]) / 2, (Y[i] + Y[i - 1] + (H[i] + H[i - 1]) * d) / 2 + g);
    ctx.lineTo(X[0], Y[0] + H[0] * d + g); if (soft <= 0 && u === -1 && d === 1) ctx.quadraticCurveTo(X[0] - W * 0.3, Y[0], X[0], Y[0] - H[0] - g); ctx.closePath();
  };
  ctx.save(); const a0 = ctx.globalAlpha; ctx.globalAlpha = a0 * 0.08; ctx.fillStyle = paint(color); for (const q of [0.26, 0.17, 0.08]) { band(-1, 1, W * q); ctx.fill(); } ctx.globalAlpha = a0; // alone che sfuma
  ctx.fillStyle = paint(shade(color, -0.86)); band(-1, 1, 2.5); ctx.fill();
  for (const [u, d, c] of [[-1, 1, -0.6], [-0.93, 0.62, -0.38], [-0.86, 0.2, -0.12], [-0.74, -0.3, 0.26]] as const) { ctx.fillStyle = paint(shade(color, c)); band(u, d); ctx.fill(); }
  // ventose: seguono la curva, piu' piccole verso la punta
  const S: [number, number, number][] = []; for (let x = Math.max(soft, W * 0.45), i = 0; x < L * 0.97; ) { const f = x / L * n; i = Math.min(n - 1, Math.floor(f)); const q = f - i, h = H[i] + (H[i + 1] - H[i]) * q; if (h < 2) break; S.push([X[i] + (X[i + 1] - X[i]) * q, Y[i] + (Y[i + 1] - Y[i]) * q + h * 0.56, h * 0.3]); x += Math.max(9, h * 0.95); }
  for (const [k, c] of [[1, shade(color, 0.55)], [0.62, shade(color, -0.35)], [0.34, shade(color, -0.85)]] as const) { ctx.fillStyle = c; ctx.beginPath(); for (const [x, y, r] of S) { ctx.moveTo(x + r * k * 1.15, y); ctx.ellipse(x, y, r * k * 1.15, r * k * 0.85, 0, 0, TAU); } ctx.fill(); }
  ctx.restore();
}

/** Varco scuro da cui esce un tentacolo, disposto di taglio all'asse x. */
export function burrow(ctx: Ctx, W: number, color: string): void {
  ctx.save(); ctx.scale(0.42, 1); drawGlow(ctx, 0, 0, W * 1.15, color, false); const g = ctx.createRadialGradient(0, 0, 0, 0, 0, W * 0.78); g.addColorStop(0, '#000000'); g.addColorStop(0.72, shade(color, -0.92)); g.addColorStop(0.9, shade(color, 0.1)); g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, W * 0.78, 0, TAU); ctx.fill(); ctx.restore();
}

/** Palla di neve: luce in alto a sinistra, conche morbide che girano con lei, brina sul bordo. */
export function snowball(ctx: Ctx, r: number, spin: number): void {
  stamp(ctx, 'snow', r * 1.12, (c, u) => { const R = u / 1.12, g = c.createRadialGradient(-R * 0.35, -R * 0.4, R * 0.08, 0, 0, R); g.addColorStop(0, '#ffffff'); g.addColorStop(0.55, '#e3f3ff'); g.addColorStop(0.86, '#a9cdec'); g.addColorStop(1, '#6f9fcb'); soft(c, R, 11, 0, 0.03, 22); c.fillStyle = g; c.fill(); });
  ctx.save(); ctx.rotate(spin); stamp(ctx, 'snowtex', r, (c, u) => {
    for (let i = 0; i < 15; i++) { const a = noise(3, i) * TAU, d = u * 0.8 * Math.sqrt(noise(5, i)), z = u * (0.09 + 0.12 * noise(7, i)), x = Math.cos(a) * d, y = Math.sin(a) * d; let g = c.createRadialGradient(x, y, 0, x, y, z); g.addColorStop(0, 'rgba(96,142,190,0.4)'); g.addColorStop(1, 'rgba(96,142,190,0)'); c.fillStyle = g; c.beginPath(); c.arc(x, y, z, 0, TAU); c.fill(); g = c.createRadialGradient(x + z * 0.7, y + z * 0.7, 0, x + z * 0.7, y + z * 0.7, z * 0.8); g.addColorStop(0, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.beginPath(); c.arc(x + z * 0.7, y + z * 0.7, z * 0.8, 0, TAU); c.fill(); }
  }); ctx.restore();
}

/** Ghiacciolo o scheggia lungo l'asse x: `L` punta, `W` mezza larghezza; faccia in luce, faccia in ombra e spigolo. */
export function icicle(ctx: Ctx, L: number, W: number, color: string): void {
  const g = ctx.createLinearGradient(-L, 0, L, 0); g.addColorStop(0, shade(color, -0.3)); g.addColorStop(0.55, shade(color, 0.25)); g.addColorStop(1, '#ffffff');
  const a0 = ctx.globalAlpha; ctx.globalAlpha = a0 * 0.45; drawGlow(ctx, 0, 0, L * 0.95, color, false); ctx.globalAlpha = a0; ctx.lineJoin = 'round'; ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(L, 0); ctx.lineTo(-L * 0.55, -W); ctx.lineTo(-L, -W * 0.25); ctx.lineTo(-L * 0.9, W * 0.35); ctx.lineTo(-L * 0.55, W); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(10,40,80,0.34)'; ctx.beginPath(); ctx.moveTo(L, 0); ctx.lineTo(-L * 0.62, W * 0.12); ctx.lineTo(-L * 0.9, W * 0.35); ctx.lineTo(-L * 0.55, W); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = Math.max(1, W * 0.14); ctx.beginPath(); ctx.moveTo(L * 0.9, -W * 0.04); ctx.lineTo(-L * 0.5, -W * 0.62); ctx.stroke();
}

/** Fascia luminosa ad arco: cuore pieno largo `w` e bagliore che sfuma ai lati. */
export function arcBand(ctx: Ctx, x: number, y: number, r: number, a0: number, a1: number, w: number, color: string): void {
  const al = ctx.globalAlpha; ctx.lineCap = 'round';
  for (const [k, c, a] of [[2.3, color, 0.07], [1.9, color, 0.08], [1.55, color, 0.11], [1.25, color, 0.2], [0.98, color, 0.6], [0.62, shade(color, 0.35), 0.55], [0.3, '#ffffff', 0.75]] as const) { ctx.globalAlpha = al * a; ctx.strokeStyle = c; ctx.lineWidth = w * k; ctx.beginPath(); ctx.arc(x, y, r, a0, a1); ctx.stroke(); }
  ctx.globalAlpha = al;
}

/** Dardo di luce lungo l'asse x: testa piena, coda che si assottiglia e si spegne. Va da -`back` a `front`, mezza larghezza `w`. */
export function bolt(ctx: Ctx, back: number, front: number, w: number, color: string): void {
  ctx.save(); ctx.translate((front - back) / 2, 0); ctx.scale((front + back) / 2, w);
  stamp(ctx, `bolt${color}`, 1, (c, u) => {
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 24; i++) {
      const z = i / 23, h = u * 0.97 * (1 - z * 0.86), tip = -u * (0.97 - 0.75 * z), nose = u * (0.97 - 0.12 * z), col = shade(color, Math.min(1, Math.max(0, z - 0.5) * 2.1)), g = c.createLinearGradient(tip, 0, u * 0.5, 0); g.addColorStop(0, rgba(col, 0)); g.addColorStop(1, rgba(col, 1));
      c.globalAlpha = 0.04 + 0.075 * z; c.fillStyle = g; c.beginPath(); c.moveTo(tip, 0); c.bezierCurveTo(-u * 0.2, -h * 0.5, u * 0.25, -h, u * 0.6, -h); c.quadraticCurveTo(nose, -h * 0.75, nose, 0); c.quadraticCurveTo(nose, h * 0.75, u * 0.6, h); c.bezierCurveTo(u * 0.25, h, -u * 0.2, h * 0.5, tip, 0); c.closePath(); c.fill();
    }
  }); ctx.restore();
}

/** Mezzaluna d'energia che vola lungo l'asse x: piena al centro, a punta alle estremita'. `r` = raggio dell'arco. */
export function slashWave(ctx: Ctx, r: number, color: string): void {
  stamp(ctx, `slash${color}`, r * 1.2, (c, u) => {
    const R = u / 1.2; c.translate(-R * 0.5, 0); c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 26; i++) {
      const z = i / 25, half = 1.16 * (1 - 0.3 * z), T = R * (0.5 * (1 - z) ** 1.3 + 0.05), out = R * (1 + 0.1 * (1 - z)); c.fillStyle = shade(color, Math.max(0, z - 0.6) * 2); c.globalAlpha = 0.035 + 0.06 * z; c.beginPath(); c.arc(0, 0, out, -half, half);
      for (let k = 20; k >= -20; k--) { const t = k / 20, q = half * t, d = out - T * Math.cos(t * Math.PI / 2) ** 0.75; c.lineTo(Math.cos(q) * d, Math.sin(q) * d); } c.closePath(); c.fill();
    }
  }, 256, [-0.12, -0.9, 0.56, 0.9]);
}

/** Roccia gia' disegnata in quattro forme, da ruotare a piacere: per i frammenti, che sono tanti. */
export function chunk(ctx: Ctx, r: number, seed: number, base: string, hot: string): void { const n = Math.abs(Math.round(seed)) % 4; stamp(ctx, `chunk${n}${base}`, r * 1.25, (c, u) => rock(c, 0, 0, u / 1.25, n, n * 7 + 3, base, hot), 96); }

/** Nastro che segue i punti gia' percorsi: sottile e spento in coda, largo e vivo alla testa. Un riempimento solo, senza anelli dove i tratti si toccano. */
export function ribbon(ctx: Ctx, pts: { x: number; y: number }[], color: string, width: number, alpha: number): void {
  const n = pts.length; if (n < 2) return; const a = pts[0], b = pts[n - 1]; if (Math.hypot(b.x - a.x, b.y - a.y) < 1) return;
  const L: number[] = [], R: number[] = [];
  for (let i = 0; i < n; i++) { const p = pts[Math.max(0, i - 1)], q = pts[Math.min(n - 1, i + 1)], d = Math.hypot(q.x - p.x, q.y - p.y) || 1, nx = -(q.y - p.y) / d, ny = (q.x - p.x) / d, w = width * 0.5 * i / (n - 1); L.push(pts[i].x + nx * w, pts[i].y + ny * w); R.push(pts[i].x - nx * w, pts[i].y - ny * w); }
  const g = ctx.createLinearGradient(a.x, a.y, b.x, b.y); g.addColorStop(0, rgba(color, 0)); g.addColorStop(1, rgba(color, 1));
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g; ctx.globalAlpha *= alpha; ctx.beginPath(); ctx.moveTo(L[0], L[1]); for (let i = 2; i < L.length; i += 2) ctx.lineTo(L[i], L[i + 1]); for (let i = R.length - 2; i >= 0; i -= 2) ctx.lineTo(R[i], R[i + 1]); ctx.closePath(); ctx.fill(); ctx.restore();
}

/** Lama di sega circolare di metallo, da ruotare. */
export function sawBlade(ctx: Ctx, r: number, color: string): void {
  stamp(ctx, `saw${color}`, r * 1.2, (c, u) => {
    const R = u / 1.2, teeth = (k: number) => { c.beginPath(); for (let i = 0; i < 12; i++) { const q = i / 12 * TAU; c.lineTo(Math.cos(q) * R * 0.8 * k, Math.sin(q) * R * 0.8 * k); c.quadraticCurveTo(Math.cos(q + 0.16) * R * 0.92 * k, Math.sin(q + 0.16) * R * 0.92 * k, Math.cos(q + 0.4) * R * 1.14 * k, Math.sin(q + 0.4) * R * 1.14 * k); } c.closePath(); };
    const m = c.createRadialGradient(0, 0, R * 0.5, 0, 0, R * 1.14); m.addColorStop(0, '#7d88a4'); m.addColorStop(0.35, '#dfe6f5'); m.addColorStop(0.6, '#9aa6c2'); m.addColorStop(1, '#ffffff'); teeth(1); c.fillStyle = m; c.fill(); c.strokeStyle = '#2b3148'; c.lineWidth = R * 0.045; c.stroke();
    for (let i = 0; i < 12; i++) { const q = i / 12 * TAU; c.fillStyle = 'rgba(20,28,52,0.35)'; c.beginPath(); c.moveTo(Math.cos(q + 0.4) * R * 1.12, Math.sin(q + 0.4) * R * 1.12); c.lineTo(Math.cos(q + 0.52) * R * 0.8, Math.sin(q + 0.52) * R * 0.8); c.lineTo(Math.cos(q + 0.3) * R * 0.74, Math.sin(q + 0.3) * R * 0.74); c.closePath(); c.fill(); }
    const d = c.createRadialGradient(-R * 0.18, -R * 0.2, R * 0.05, 0, 0, R * 0.62); d.addColorStop(0, '#8b97b6'); d.addColorStop(0.6, '#465070'); d.addColorStop(1, '#262d44'); c.fillStyle = d; c.beginPath(); c.arc(0, 0, R * 0.6, 0, TAU); c.fill(); c.strokeStyle = color; c.lineWidth = R * 0.075; c.stroke(); c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = R * 0.03; c.beginPath(); c.arc(0, 0, R * 0.68, 0, TAU); c.stroke();
    for (let i = 0; i < 4; i++) { const q = i / 4 * TAU, x = Math.cos(q) * R * 0.38, y = Math.sin(q) * R * 0.38; c.fillStyle = '#0c101d'; c.beginPath(); c.arc(x, y, R * 0.1, 0, TAU); c.fill(); c.strokeStyle = 'rgba(255,255,255,0.3)'; c.lineWidth = R * 0.02; c.stroke(); }
  }, 224);
}

/** Goccia di materia organica che schizza da un nemico colpito: lucida sopra, scura sotto. */
export function glob(ctx: Ctx, r: number, color: string): void {
  stamp(ctx, `glob${color}`, r * 1.1, (c, u) => { const R = u / 1.1, g = c.createRadialGradient(-R * 0.35, -R * 0.4, R * 0.05, 0, 0, R); g.addColorStop(0, shade(color, 0.6)); g.addColorStop(0.4, color); g.addColorStop(1, shade(color, -0.55)); c.fillStyle = g; c.beginPath(); c.arc(0, 0, R, 0, TAU); c.fill(); c.fillStyle = 'rgba(255,255,255,0.7)'; c.beginPath(); c.ellipse(-R * 0.35, -R * 0.45, R * 0.22, R * 0.12, -0.7, 0, TAU); c.fill(); }, 48);
}

/** Mina spinata di metallo con la spia al centro; `lit` accende la spia. */
export function spikeMine(ctx: Ctx, r: number, color: string, lit: boolean): void {
  stamp(ctx, `mine${color}`, r * 1.35, (c, u) => {
    const R = u / 1.35, g = c.createRadialGradient(-R * 0.3, -R * 0.35, R * 0.05, 0, 0, R * 0.85); g.addColorStop(0, '#c9b48e'); g.addColorStop(0.4, '#6d5434'); g.addColorStop(1, '#1f1409');
    for (let i = 0; i < 8; i++) { c.save(); c.rotate(i / 8 * TAU); const s = c.createLinearGradient(0, -R * 0.2, 0, R * 0.2); s.addColorStop(0, '#fff0cc'); s.addColorStop(0.5, shade(color, -0.1)); s.addColorStop(1, '#3a2408'); c.fillStyle = s; c.beginPath(); c.moveTo(R * 0.6, -R * 0.2); c.lineTo(R * 1.3, 0); c.lineTo(R * 0.6, R * 0.2); c.closePath(); c.fill(); c.restore(); }
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, R * 0.78, 0, TAU); c.fill(); c.strokeStyle = shade(color, -0.25); c.lineWidth = R * 0.08; c.stroke(); c.fillStyle = '#120a04'; c.beginPath(); c.arc(0, 0, R * 0.3, 0, TAU); c.fill(); c.fillStyle = '#8a2a12'; c.beginPath(); c.arc(0, 0, R * 0.21, 0, TAU); c.fill();
  });
  if (lit) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; drawGlow(ctx, 0, 0, r * 0.95, '#ff5a2e'); ctx.restore(); }
}

/** Corona d'oro con gemme: `w` mezza larghezza, `h` altezza. */
export function crownArt(ctx: Ctx, w: number, h: number, gemColor: string): void {
  stamp(ctx, `crown${gemColor}`, w * 1.25, (c, u) => {
    const W = u / 1.25, H = W * h / w, g = c.createLinearGradient(-W, 0, W, 0); g.addColorStop(0, '#8a5208'); g.addColorStop(0.2, '#ffd45c'); g.addColorStop(0.38, '#fff6c8'); g.addColorStop(0.6, '#f0ac2a'); g.addColorStop(1, '#7a4506');
    c.lineJoin = 'round'; c.fillStyle = '#6a3c06'; c.beginPath(); c.ellipse(0, H * 0.42, W * 0.98, H * 0.2, 0, 0, TAU); c.fill(); // interno
    c.fillStyle = g; c.beginPath(); c.moveTo(-W, H * 0.45); c.lineTo(-W * 1.05, -H * 0.4); c.quadraticCurveTo(-W * 0.72, -H * 0.02, -W * 0.5, H * 0.02); c.quadraticCurveTo(-W * 0.2, -H * 0.2, 0, -H * 0.8); c.quadraticCurveTo(W * 0.2, -H * 0.2, W * 0.5, H * 0.02); c.quadraticCurveTo(W * 0.72, -H * 0.02, W * 1.05, -H * 0.4); c.lineTo(W, H * 0.45); c.quadraticCurveTo(0, H * 0.82, -W, H * 0.45); c.closePath(); c.fill(); c.strokeStyle = '#5a3204'; c.lineWidth = W * 0.045; c.stroke();
    c.strokeStyle = 'rgba(255,250,215,0.85)'; c.lineWidth = W * 0.05; c.beginPath(); c.moveTo(-W * 0.94, H * 0.2); c.quadraticCurveTo(0, H * 0.52, W * 0.94, H * 0.2); c.stroke();
    const jewel = (x: number, y: number, r: number, col: string) => { const j = c.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r); j.addColorStop(0, '#ffffff'); j.addColorStop(0.4, col); j.addColorStop(1, shade(col, -0.6)); c.fillStyle = j; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); };
    for (const x of [-0.6, 0, 0.6]) jewel(x * W, H * (x ? 0.42 : 0.5), W * 0.12, gemColor); jewel(-W * 1.05, -H * 0.42, W * 0.09, '#fff2b0'); jewel(W * 1.05, -H * 0.42, W * 0.09, '#fff2b0'); jewel(0, -H * 0.82, W * 0.11, '#fff2b0');
  });
}

/** Scia di qualcosa che gira intorno all'origine: settore di raggio `R` che va dal verso x all'indietro per `span` radianti, dal raggio interno `hole` (0-1). Viva davanti, spenta in coda, senza gradini. */
export function sweepTrail(ctx: Ctx, R: number, hole: number, span: number, color: string): void {
  const h = Math.round(hole * 20) / 20;
  stamp(ctx, `sweep${color}${h}${span}`, R, (c, u) => {
    const n = 48, g = c.createRadialGradient(0, 0, u * h, 0, 0, u); g.addColorStop(0, rgba(color, h > 0 ? 0 : 1)); if (h > 0) g.addColorStop(0.12, rgba(color, 1)); g.addColorStop(0.8, rgba(color, 0.85)); g.addColorStop(1, rgba(color, 0)); c.fillStyle = g;
    c.globalAlpha = 0.05; for (let i = 0; i < n; i++) { const a = -span * (1 - i / n) ** 1.4; c.beginPath(); c.arc(0, 0, u, a, 0); c.arc(0, 0, u * h, 0, a, true); c.closePath(); c.fill(); } // settori sovrapposti che partono tutti dal davanti: niente giunture
  }, 512, [h * Math.cos(span) - 0.02, -Math.min(1, Math.sin(Math.min(span, Math.PI / 2)) + 0.02), 1, 0.02]);
}
