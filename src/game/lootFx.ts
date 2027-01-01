// Oggetti che si raccolgono (cuore, monete, bomba, clessidra, calamita, scrigno), disegnati con luce e volume.
// Ogni figura si prepara una volta sola e poi si copia: a terra ce ne possono essere decine.
import { drawGlow, rgba, shade } from './glow';
import { plate, stamp } from './matterFx';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const gold = (c: Ctx, x0: number, y0: number, x1: number, y1: number) => { const g = c.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, '#fff7cf'); g.addColorStop(0.35, '#ffd24a'); g.addColorStop(0.7, '#d98f14'); g.addColorStop(1, '#8a4f08'); return g; };
function star(c: Ctx, r: number): void { c.beginPath(); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU - TAU / 4, q = i % 2 ? r * 0.45 : r; c.lineTo(Math.cos(a) * q, Math.sin(a) * q); } c.closePath(); }

export function heart(ctx: Ctx, r: number): void {
  stamp(ctx, 'loot-heart', r * 1.15, (c, u) => {
    const R = u / 1.15, path = (k: number) => { c.beginPath(); c.moveTo(0, R * 0.92 * k); c.bezierCurveTo(-R * 1.45 * k, -R * 0.12 * k, -R * 0.86 * k, -R * 1.12 * k, 0, -R * 0.42 * k); c.bezierCurveTo(R * 0.86 * k, -R * 1.12 * k, R * 1.45 * k, -R * 0.12 * k, 0, R * 0.92 * k); c.closePath(); };
    const g = c.createRadialGradient(-R * 0.35, -R * 0.42, R * 0.05, 0, 0, R * 1.15); g.addColorStop(0, '#ffc2d2'); g.addColorStop(0.3, '#ff4d7c'); g.addColorStop(0.7, '#d9164a'); g.addColorStop(1, '#7a0628');
    path(1.04); c.fillStyle = '#4a0218'; c.fill(); path(0.95); c.fillStyle = g; c.fill(); c.strokeStyle = 'rgba(255,214,226,0.75)'; c.lineWidth = R * 0.07; path(0.88); c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.85)'; c.beginPath(); c.ellipse(-R * 0.42, -R * 0.4, R * 0.22, R * 0.12, -0.7, 0, TAU); c.fill(); c.globalAlpha = 0.5; c.beginPath(); c.arc(R * 0.42, R * 0.02, R * 0.07, 0, TAU); c.fill();
  });
}

/** Moneta che gira: `turn` va da -1 a 1 (di faccia, di taglio, di faccia). */
export function coin(ctx: Ctx, r: number, turn: number): void {
  const w = Math.max(0.12, Math.abs(turn)); ctx.save();
  ctx.fillStyle = '#8a4f08'; ctx.beginPath(); ctx.ellipse(r * 0.16 * (turn < 0 ? -1 : 1) * (1 - w * 0.6), 0, r * w, r, 0, 0, TAU); ctx.fill(); // spessore
  ctx.scale(w, 1); stamp(ctx, 'loot-coin', r, (c, u) => {
    const R = u * 0.98; c.fillStyle = gold(c, -R, -R, R, R); c.beginPath(); c.arc(0, 0, R, 0, TAU); c.fill(); const g = c.createRadialGradient(-R * 0.3, -R * 0.35, R * 0.05, 0, 0, R * 0.8); g.addColorStop(0, '#fff3b0'); g.addColorStop(0.6, '#ffc933'); g.addColorStop(1, '#c57c0e');
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, R * 0.76, 0, TAU); c.fill(); c.strokeStyle = 'rgba(122,66,4,0.7)'; c.lineWidth = R * 0.06; c.stroke();
    c.save(); c.translate(R * 0.03, R * 0.04); star(c, R * 0.48); c.fillStyle = '#a86208'; c.fill(); c.restore(); star(c, R * 0.46); c.fillStyle = '#fff2a8'; c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = R * 0.07; c.lineCap = 'round'; c.beginPath(); c.arc(0, 0, R * 0.88, -2.7, -1.7); c.stroke();
  }, 96); ctx.restore();
}

export function coinBag(ctx: Ctx, r: number): void {
  stamp(ctx, 'loot-bag', r * 1.2, (c, u) => {
    const R = u / 1.2, body = () => { c.beginPath(); c.moveTo(-R * 0.3, -R * 0.52); c.bezierCurveTo(-R * 1.0, -R * 0.1, -R * 1.12, R * 0.95, -R * 0.5, R * 0.98); c.quadraticCurveTo(0, R * 1.08, R * 0.5, R * 0.98); c.bezierCurveTo(R * 1.12, R * 0.95, R * 1.0, -R * 0.1, R * 0.3, -R * 0.52); c.closePath(); };
    for (const [x, y, q] of [[-0.34, -0.72, 0.3], [0.32, -0.74, 0.3], [0, -0.88, 0.32]]) { c.save(); c.translate(R * x, R * y); c.fillStyle = gold(c, -R * q, -R * q, R * q, R * q); c.beginPath(); c.arc(0, 0, R * q, 0, TAU); c.fill(); c.strokeStyle = '#7a4204'; c.lineWidth = R * 0.05; c.stroke(); c.restore(); }
    const g = c.createRadialGradient(-R * 0.35, -R * 0.02, R * 0.08, 0, R * 0.3, R * 1.1); g.addColorStop(0, '#e2a866'); g.addColorStop(0.45, '#a86a2e'); g.addColorStop(1, '#4a260a'); body(); c.fillStyle = g; c.fill(); c.strokeStyle = '#34190a'; c.lineWidth = R * 0.07; c.stroke();
    c.save(); body(); c.clip(); c.strokeStyle = 'rgba(52,25,10,0.45)'; c.lineWidth = R * 0.06; for (const q of [-0.45, 0.05, 0.5]) { c.beginPath(); c.moveTo(R * q * 0.35, -R * 0.5); c.quadraticCurveTo(R * q * 1.3, R * 0.05, R * q * 1.5, R * 0.5); c.stroke(); } c.restore();
    c.fillStyle = '#6b3d16'; c.beginPath(); c.moveTo(-R * 0.46, -R * 0.62); c.quadraticCurveTo(0, -R * 0.4, R * 0.46, -R * 0.62); c.lineTo(R * 0.34, -R * 0.4); c.quadraticCurveTo(0, -R * 0.24, -R * 0.34, -R * 0.4); c.closePath(); c.fill(); c.strokeStyle = gold(c, -R * 0.4, 0, R * 0.4, 0); c.lineWidth = R * 0.12; c.beginPath(); c.moveTo(-R * 0.36, -R * 0.48); c.quadraticCurveTo(0, -R * 0.3, R * 0.36, -R * 0.48); c.stroke();
    c.save(); c.translate(0, R * 0.36); c.fillStyle = '#5a2f08'; star(c, R * 0.42); c.fill(); c.translate(-R * 0.02, -R * 0.03); c.fillStyle = gold(c, -R * 0.3, -R * 0.3, R * 0.3, R * 0.3); star(c, R * 0.37); c.fill(); c.restore();
  });
}

export function bomb(ctx: Ctx, r: number, time: number): void {
  stamp(ctx, 'loot-bomb', r * 1.55, (c, u) => {
    const R = u / 1.55; c.translate(0, R * 0.3); c.strokeStyle = '#3a2a1a'; c.lineCap = 'round'; c.lineWidth = R * 0.2; const fuse = () => { c.beginPath(); c.moveTo(0, -R * 1.1); c.quadraticCurveTo(R * 0.45, -R * 1.65, R * 0.8, -R * 1.42); c.stroke(); }; fuse(); c.strokeStyle = '#d8c2a0'; c.lineWidth = R * 0.1; fuse();
    const m = c.createLinearGradient(-R * 0.34, 0, R * 0.34, 0); m.addColorStop(0, '#59647c'); m.addColorStop(0.4, '#c6cfe2'); m.addColorStop(1, '#2a3146'); c.fillStyle = m; c.fillRect(-R * 0.32, -R * 1.16, R * 0.64, R * 0.34);
    const g = c.createRadialGradient(-R * 0.35, -R * 0.4, R * 0.05, 0, 0, R); g.addColorStop(0, '#a9b6d0'); g.addColorStop(0.28, '#4c5872'); g.addColorStop(0.75, '#1a2133'); g.addColorStop(1, '#070a14'); c.fillStyle = g; c.beginPath(); c.arc(0, 0, R, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(255,140,60,0.9)'; c.lineWidth = R * 0.11; c.beginPath(); c.arc(0, 0, R * 0.94, 0.35, 2.4); c.stroke(); star(c, R * 0.46); c.fillStyle = '#ff7a26'; c.fill(); c.strokeStyle = '#ffd08a'; c.lineWidth = R * 0.05; c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.75)'; c.beginPath(); c.ellipse(-R * 0.42, -R * 0.5, R * 0.2, R * 0.11, -0.7, 0, TAU); c.fill();
  });
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; drawGlow(ctx, r * 0.8, -r * 1.12, r * (0.5 + 0.16 * Math.sin(time * 20)), '#ffb03a'); ctx.restore();
}

export function hourglass(ctx: Ctx, r: number): void {
  stamp(ctx, 'loot-freeze', r * 1.12, (c, u) => {
    const R = u / 1.12, glass = () => { c.beginPath(); c.moveTo(-R * 0.62, -R * 0.82); c.bezierCurveTo(-R * 0.6, -R * 0.25, -R * 0.14, -R * 0.2, -R * 0.12, 0); c.bezierCurveTo(-R * 0.14, R * 0.2, -R * 0.6, R * 0.25, -R * 0.62, R * 0.82); c.lineTo(R * 0.62, R * 0.82); c.bezierCurveTo(R * 0.6, R * 0.25, R * 0.14, R * 0.2, R * 0.12, 0); c.bezierCurveTo(R * 0.14, -R * 0.2, R * 0.6, -R * 0.25, R * 0.62, -R * 0.82); c.closePath(); };
    const g = c.createLinearGradient(-R * 0.6, 0, R * 0.6, 0); g.addColorStop(0, 'rgba(160,240,255,0.95)'); g.addColorStop(0.35, 'rgba(40,140,190,0.85)'); g.addColorStop(0.7, 'rgba(20,90,140,0.9)'); g.addColorStop(1, 'rgba(120,225,255,0.95)'); glass(); c.fillStyle = g; c.fill();
    c.save(); glass(); c.clip(); c.fillStyle = '#f2fdff'; c.beginPath(); c.moveTo(-R * 0.6, R * 0.85); c.quadraticCurveTo(0, R * 0.1, R * 0.6, R * 0.85); c.closePath(); c.fill(); c.beginPath(); c.moveTo(-R * 0.45, -R * 0.45); c.quadraticCurveTo(0, -R * 0.34, R * 0.45, -R * 0.45); c.lineTo(R * 0.05, -R * 0.02); c.lineTo(-R * 0.05, -R * 0.02); c.closePath(); c.fill(); c.fillRect(-R * 0.025, -R * 0.05, R * 0.05, R * 0.6); c.restore();
    c.strokeStyle = '#e6fbff'; c.lineWidth = R * 0.07; glass(); c.stroke(); c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineCap = 'round'; c.beginPath(); c.moveTo(-R * 0.44, -R * 0.66); c.quadraticCurveTo(-R * 0.42, -R * 0.36, -R * 0.24, -R * 0.24); c.stroke();
    for (const y of [-1, 0.8]) { const m = c.createLinearGradient(0, R * y, 0, R * (y + 0.2)); m.addColorStop(0, '#dff8ff'); m.addColorStop(0.45, '#4aa9cf'); m.addColorStop(1, '#0c4a66'); c.fillStyle = m; plate(c, -R * 0.82, R * y, R * 1.64, R * 0.2, R * 0.08); c.fill(); }
  });
}

export function magnet(ctx: Ctx, r: number): void {
  stamp(ctx, 'loot-magnet', r * 1.2, (c, u) => {
    const R = u / 1.2, U = (to: number) => { c.beginPath(); c.moveTo(-R * 0.62, to); c.lineTo(-R * 0.62, -R * 0.2); c.arc(0, -R * 0.2, R * 0.62, Math.PI, TAU); c.lineTo(R * 0.62, to); };
    c.lineCap = 'butt'; c.strokeStyle = '#3a0410'; c.lineWidth = R * 0.62; U(R * 0.94); c.stroke(); const g = c.createLinearGradient(0, -R, 0, R * 0.5); g.addColorStop(0, '#ff8a93'); g.addColorStop(0.35, '#f0263d'); g.addColorStop(1, '#96091f'); c.strokeStyle = g; c.lineWidth = R * 0.5; U(R * 0.42); c.stroke();
    for (const s of [-1, 1]) { const m = c.createLinearGradient(s * R * 0.62 - R * 0.25, 0, s * R * 0.62 + R * 0.25, 0); m.addColorStop(0, '#8f9ab2'); m.addColorStop(0.35, '#ffffff'); m.addColorStop(1, '#76819b'); c.fillStyle = m; c.fillRect(s * R * 0.62 - R * 0.25, R * 0.4, R * 0.5, R * 0.48); }
    c.lineCap = 'round'; c.strokeStyle = 'rgba(255,255,255,0.75)'; c.lineWidth = R * 0.1; c.beginPath(); c.arc(0, -R * 0.2, R * 0.74, -2.75, -1.75); c.stroke();
  });
}

/** Raggi di luce dietro allo scrigno: sfumano lontano dal centro. */
export function lightRays(ctx: Ctx, R: number, color: string, time: number): void {
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, R); g.addColorStop(0, rgba(color, 0.5)); g.addColorStop(1, rgba(color, 0)); ctx.fillStyle = g; ctx.beginPath();
  for (let k = 0; k < 8; k++) { const a = time * 0.8 + k * TAU / 8, w = k % 2 ? 0.15 : 0.09; ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a - w) * R, Math.sin(a - w) * R); ctx.lineTo(Math.cos(a + w) * R, Math.sin(a + w) * R); ctx.closePath(); } ctx.fill();
}

export function chest(ctx: Ctx, r: number): void {
  stamp(ctx, 'loot-chest', r * 1.08, (c, u) => {
    const R = u / 1.08, W = R * 0.98, trim = gold(c, -W, -R * 0.6, W, R * 0.8); c.lineJoin = 'round';
    const wood = c.createLinearGradient(0, -R * 0.1, 0, R * 0.82); wood.addColorStop(0, '#a5591f'); wood.addColorStop(1, '#4a200a'); c.fillStyle = wood; plate(c, -W * 0.92, -R * 0.12, W * 1.84, R * 0.9, R * 0.08); c.fill(); c.strokeStyle = 'rgba(40,14,2,0.6)'; c.lineWidth = R * 0.035; for (const y of [0.2, 0.48]) { c.beginPath(); c.moveTo(-W * 0.9, R * y); c.lineTo(W * 0.9, R * y); c.stroke(); }
    const lid = c.createLinearGradient(0, -R * 0.8, 0, -R * 0.1); lid.addColorStop(0, '#e08b45'); lid.addColorStop(0.5, '#a8551d'); lid.addColorStop(1, '#642d0c'); const dome = () => { c.beginPath(); c.moveTo(-W, -R * 0.12); c.bezierCurveTo(-W, -R * 0.98, W, -R * 0.98, W, -R * 0.12); c.closePath(); }; dome(); c.fillStyle = lid; c.fill();
    c.save(); dome(); c.clip(); c.strokeStyle = 'rgba(255,220,170,0.35)'; c.lineWidth = R * 0.06; c.beginPath(); c.moveTo(-W * 0.8, -R * 0.42); c.bezierCurveTo(-W * 0.6, -R * 0.84, W * 0.6, -R * 0.84, W * 0.8, -R * 0.42); c.stroke(); c.restore();
    c.strokeStyle = trim; c.lineWidth = R * 0.12; dome(); c.stroke(); c.strokeRect(-W * 0.92, -R * 0.12, W * 1.84, R * 0.9); c.fillStyle = trim; for (const x of [-0.62, 0.62]) c.fillRect(W * x - R * 0.07, -R * 0.62, R * 0.14, R * 1.4);
    const seam = c.createLinearGradient(0, -R * 0.2, 0, 0); seam.addColorStop(0, 'rgba(255,240,170,0)'); seam.addColorStop(0.5, '#fff6cc'); seam.addColorStop(1, 'rgba(255,200,80,0)'); c.fillStyle = seam; c.fillRect(-W * 0.95, -R * 0.2, W * 1.9, R * 0.2);
    c.fillStyle = trim; c.strokeStyle = '#5a3204'; c.lineWidth = R * 0.04; plate(c, -R * 0.2, -R * 0.26, R * 0.4, R * 0.46, R * 0.08); c.fill(); c.stroke(); c.fillStyle = '#3a1c02'; c.beginPath(); c.arc(0, -R * 0.07, R * 0.07, 0, TAU); c.fill(); c.fillRect(-R * 0.03, -R * 0.06, R * 0.06, R * 0.16);
    c.fillStyle = shade('#ffd24a', 0.6); for (const x of [-0.8, 0.8]) for (const y of [0.04, 0.62]) { c.beginPath(); c.arc(W * x, R * y, R * 0.045, 0, TAU); c.fill(); }
  });
}

/** Cristallo di esperienza con il suo alone: quattro facce, una luce in alto. */
export function gem(ctx: Ctx, r: number, fill: string, halo: string): void {
  stamp(ctx, `loot-gem${fill}`, r * 2.3, (c, u) => {
    const R = u / 2.3, g = c.createRadialGradient(0, 0, R * 0.3, 0, 0, R * 2.25); g.addColorStop(0, `rgba(${halo},0.55)`); g.addColorStop(0.45, `rgba(${halo},0.2)`); g.addColorStop(1, `rgba(${halo},0)`); c.fillStyle = g; c.fillRect(-u, -u, u * 2, u * 2);
    const T = [0, -R * 1.35], D = [0, R * 1.35], l = [-R, -R * 0.12], q = [R, -R * 0.12], m = [R * 0.12, R * 0.08], tri = (a: number[], b: number[], col: string) => { c.fillStyle = col; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.lineTo(m[0], m[1]); c.closePath(); c.fill(); };
    tri(T, l, shade(fill, 0.55)); tri(T, q, shade(fill, 0.12)); tri(l, D, shade(fill, -0.18)); tri(q, D, shade(fill, -0.5));
    c.strokeStyle = shade(fill, 0.7); c.lineWidth = R * 0.09; c.lineJoin = 'round'; c.beginPath(); c.moveTo(T[0], T[1]); c.lineTo(q[0], q[1]); c.lineTo(D[0], D[1]); c.lineTo(l[0], l[1]); c.closePath(); c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.9)'; c.beginPath(); c.moveTo(-R * 0.08, -R * 0.98); c.lineTo(-R * 0.08, -R * 0.3); c.lineTo(-R * 0.5, -R * 0.24); c.closePath(); c.fill();
  }, 128);
}
