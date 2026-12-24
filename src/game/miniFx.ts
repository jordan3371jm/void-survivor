// Aspetto proprio dei mini boss della modalita' normale: corazze, corone e lame di energia intorno al corpo.
// Le immagini sono quelle dei nemici da cui derivano; qui si aggiunge cio' che li rende riconoscibili.
import type { Enemy } from './types';
import { drawGlow, noise, rgba, shade } from './glow';

const TAU = Math.PI * 2;
type Ctx = CanvasRenderingContext2D;

/** Disegna l'equipaggiamento sull'origine: 'back' sotto al corpo, 'front' sopra. facing = direzione verso il giocatore. */
export function drawMiniGear(ctx: Ctx, enemy: Enemy, time: number, layer: 'back' | 'front', facing: number): void {
  const draw = GEAR[enemy.type]; if (!draw) return;
  ctx.save(); draw(ctx, enemy.radius, enemy.color, time, layer === 'back', facing); ctx.restore();
}

const GEAR: Partial<Record<Enemy['type'], (ctx: Ctx, R: number, c: string, time: number, back: boolean, facing: number) => void>> = {
  // Sentinella: anello esagonale di energia e tre piastre blindate che le girano intorno
  mini_sentinel(ctx, R, c, time, back) {
    if (back) {
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5; drawGlow(ctx, 0, 0, R * 2.1, c, false); ctx.globalAlpha = 0.8; ctx.rotate(-time * 0.5); ctx.strokeStyle = c; ctx.lineWidth = 2;
      ctx.beginPath(); for (let i = 0; i <= 6; i++) ctx.lineTo(Math.cos(i / 6 * TAU) * R * 1.75, Math.sin(i / 6 * TAU) * R * 1.75); ctx.stroke();
      for (let i = 0; i < 6; i++) drawGlow(ctx, Math.cos(i / 6 * TAU) * R * 1.75, Math.sin(i / 6 * TAU) * R * 1.75, 9, c);
      return;
    }
    ctx.rotate(time * 1.1);
    for (let i = 0; i < 3; i++) {
      ctx.rotate(TAU / 3); ctx.fillStyle = '#232c3d'; ctx.strokeStyle = shade(c, 0.2); ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(0, 0, R * 1.52, -0.42, 0.42); ctx.arc(0, 0, R * 1.24, 0.34, -0.34, true); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = rgba(c, 0.9); ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, R * 1.38, -0.2, 0.2); ctx.stroke();
    }
  },
  // Cacciatore: criniera di fiamme alle spalle e artigli di fuoco davanti
  mini_hunter(ctx, R, c, time, back, facing) {
    ctx.rotate(facing); ctx.globalCompositeOperation = 'lighter';
    if (back) {
      ctx.globalAlpha = 0.45; drawGlow(ctx, -R * 0.3, 0, R * 2, '#ff6a1f', false); ctx.globalAlpha = 0.8;
      for (let i = -4; i <= 4; i++) {
        const a = Math.PI + i * 0.27, L = R * (1.75 - Math.abs(i) * 0.1 + 0.22 * Math.sin(time * 11 + i * 2.3)), w = 0.13;
        const g = ctx.createRadialGradient(0, 0, R * 0.5, 0, 0, L); g.addColorStop(0, rgba('#ffe08a', 0.9)); g.addColorStop(0.5, rgba(c, 0.75)); g.addColorStop(1, rgba('#ff3a0a', 0));
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(Math.cos(a - w) * R * 0.6, Math.sin(a - w) * R * 0.6); ctx.quadraticCurveTo(Math.cos(a - w) * L * 0.8, Math.sin(a - w) * L * 0.8, Math.cos(a) * L, Math.sin(a) * L); ctx.quadraticCurveTo(Math.cos(a + w) * L * 0.8, Math.sin(a + w) * L * 0.8, Math.cos(a + w) * R * 0.6, Math.sin(a + w) * R * 0.6); ctx.closePath(); ctx.fill();
      }
      return;
    }
    const open = 0.5 + 0.12 * Math.sin(time * 4); ctx.lineCap = 'round';
    for (const s of [-1, 1]) { ctx.strokeStyle = rgba(c, 0.5); ctx.lineWidth = 9; ctx.beginPath(); ctx.arc(0, 0, R * 1.5, s > 0 ? open : -open - 0.55, s > 0 ? open + 0.55 : -open); ctx.stroke(); ctx.strokeStyle = '#fff0c4'; ctx.lineWidth = 3; ctx.stroke(); }
  },
  // Guardiano: nastri che ondeggiano dietro, corona sospesa e perle in orbita
  mini_warden(ctx, R, c, time, back, facing) {
    ctx.globalCompositeOperation = 'lighter';
    if (back) {
      ctx.globalAlpha = 0.5; drawGlow(ctx, 0, 0, R * 2.2, c, false); ctx.rotate(facing + Math.PI); ctx.lineCap = 'round';
      for (let i = -2; i <= 2; i++) { ctx.globalAlpha = 0.6 - Math.abs(i) * 0.1; ctx.strokeStyle = i % 2 ? shade(c, 0.4) : c; ctx.lineWidth = 6 - Math.abs(i); ctx.beginPath(); for (let k = 0; k <= 10; k++) { const t = k / 10; ctx.lineTo(R * (0.5 + 1.9 * t), i * R * (0.18 + 0.22 * t) + Math.sin(time * 4 - t * 5 + i) * R * 0.22 * t); } ctx.stroke(); }
      return;
    }
    for (let i = 0; i < 5; i++) { const a = time * 1.5 + i / 5 * TAU; ctx.globalAlpha = 1; drawGlow(ctx, Math.cos(a) * R * 1.55, Math.sin(a) * R * 1.55, 11, c); }
    // la corona resta dritta sopra la testa
    ctx.globalCompositeOperation = 'source-over'; ctx.translate(0, -R * 1.45 + Math.sin(time * 2.4) * 3); const w = R * 0.62, h = R * 0.5;
    ctx.fillStyle = '#ffd45c'; ctx.strokeStyle = '#7a4a10'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-w, h * 0.5); ctx.lineTo(-w * 1.05, -h * 0.35); ctx.lineTo(-w * 0.5, h * 0.05); ctx.lineTo(0, -h * 0.75); ctx.lineTo(w * 0.5, h * 0.05); ctx.lineTo(w * 1.05, -h * 0.35); ctx.lineTo(w, h * 0.5); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = shade(c, 0.2); for (const x of [-0.55, 0, 0.55]) { ctx.beginPath(); ctx.arc(x * w, h * 0.24, R * 0.075, 0, TAU); ctx.fill(); }
  },
  // Mietitore: due falci di energia incrociate e nebbia rossa
  mini_reaper(ctx, R, c, time, back) {
    if (!back) return;
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 7; i++) { const q = (time * 0.45 + noise(3, i)) % 1, a = noise(5, i) * TAU; ctx.globalAlpha = 0.4 * Math.sin(q * Math.PI); drawGlow(ctx, Math.cos(a) * R * (0.7 + q), Math.sin(a) * R * (0.7 + q), R * (0.4 + 0.5 * q), c, false); }
    ctx.globalAlpha = 1;
    for (const s of [-1, 1]) {
      ctx.save(); ctx.scale(s, 1); ctx.rotate(0.5 + Math.sin(time * 1.6) * 0.07); ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = '#2b1a26'; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(0, R * 1.7); ctx.lineTo(0, -R * 1.75); ctx.stroke(); ctx.strokeStyle = shade(c, -0.35); ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = rgba(c, 0.9); ctx.beginPath(); ctx.moveTo(0, -R * 1.8); ctx.quadraticCurveTo(R * 1.15, -R * 1.9, R * 1.55, -R * 0.75); ctx.quadraticCurveTo(R * 0.9, -R * 1.45, 0, -R * 1.42); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#ffe3ea'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, -R * 1.8); ctx.quadraticCurveTo(R * 1.15, -R * 1.9, R * 1.55, -R * 0.75); ctx.stroke(); ctx.restore();
    }
  },
};
