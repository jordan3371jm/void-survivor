// Disegno degli attacchi dei boss e dei mini boss della modalita' normale: preavvisi, raggi, zone, fendenti.
// Gli attacchi di Natale restano in bosses.ts. Le aree colpite sono quelle di BossHazard: qui cambia solo l'aspetto.
import type { BossHazard, HazardStyle } from './bosses';
import { boltPath, drawGlow, noise, rgba, shade } from './glow';
import { blob } from './weaponFx';

const TAU = Math.PI * 2;
type Ctx = CanvasRenderingContext2D;

const BEAMS = new Set<HazardStyle>(['superlaser', 'turbolaser', 'grid', 'cosmic', 'void', 'rift', 'gaze', 'tractor', 'scan', 'tentacle', 'dash', 'web', 'comet', 'blade']);
const CIRCLES = new Set<HazardStyle>(['acid', 'ink', 'tail', 'tentacle', 'eye', 'star', 'nova', 'overload', 'sting', 'void', 'rift']);

const seedOf = (h: BossHazard) => (parseInt(h.id.slice(1), 10) || 1) % 9973;
const easeOut = (k: number) => 1 - (1 - k) ** 3;

/** Tentacolo solido lungo l'asse x: corpo affusolato che ondeggia, bordo scuro e ventose. */
function tentacle(ctx: Ctx, L: number, W: number, color: string, wave: number, amp: number, curl = 0): void {
  const N = 16, xs: number[] = [], ys: number[] = [], ws: number[] = [];
  for (let k = 0; k <= N; k++) {
    const t = k / N; xs.push(L * (t - curl * t * t * 0.35)); ys.push(Math.sin(wave + t * 5.2) * amp * t + curl * L * 0.42 * t * t * t); ws.push(W * 0.5 * (1 - t * 0.86));
  }
  const body = (g: number) => {
    ctx.beginPath(); ctx.moveTo(xs[0], ys[0] - ws[0] - g);
    for (let k = 1; k <= N; k++) ctx.lineTo(xs[k], ys[k] - ws[k] - g);
    for (let k = N; k >= 0; k--) ctx.lineTo(xs[k], ys[k] + ws[k] + g);
    ctx.closePath();
  };
  ctx.fillStyle = shade(color, -0.78); body(3); ctx.fill();
  ctx.fillStyle = shade(color, -0.3); body(0); ctx.fill();
  // lato illuminato
  ctx.strokeStyle = rgba(shade(color, 0.35), 0.85); ctx.lineCap = 'round'; ctx.lineWidth = Math.max(1.5, W * 0.1); ctx.beginPath();
  for (let k = 0; k <= N - 1; k++) ctx.lineTo(xs[k], ys[k] - ws[k] * 0.55);
  ctx.stroke();
  for (let k = 1; k < N; k++) { const r = ws[k] * 0.34; ctx.fillStyle = shade(color, 0.6); ctx.beginPath(); ctx.arc(xs[k], ys[k] + ws[k] * 0.42, r, 0, TAU); ctx.fill(); ctx.fillStyle = shade(color, -0.6); ctx.beginPath(); ctx.arc(xs[k], ys[k] + ws[k] * 0.42, r * 0.45, 0, TAU); ctx.fill(); }
}

/** Occhio a mandorla: open 0 (chiuso) .. 1 (spalancato). */
function eye(ctx: Ctx, x: number, y: number, r: number, open: number, color: string, look: number): void {
  const h = r * 0.62 * open; if (r < 1) return;
  ctx.save(); ctx.translate(x, y);
  const lid = () => { ctx.beginPath(); ctx.moveTo(-r, 0); ctx.quadraticCurveTo(0, -h * 2, r, 0); ctx.quadraticCurveTo(0, h * 2, -r, 0); ctx.closePath(); };
  lid(); ctx.fillStyle = '#1a0f05'; ctx.fill(); ctx.strokeStyle = shade(color, 0.3); ctx.lineWidth = Math.max(1.5, r * 0.07); ctx.stroke();
  if (h > 2) {
    ctx.save(); lid(); ctx.clip(); const ix = Math.cos(look) * r * 0.16, iy = Math.sin(look) * h * 0.2, R = r * 0.5;
    const g = ctx.createRadialGradient(ix, iy, 0, ix, iy, R); g.addColorStop(0, '#fff6c8'); g.addColorStop(0.45, color); g.addColorStop(1, shade(color, -0.75));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(ix, iy, R, 0, TAU); ctx.fill();
    ctx.fillStyle = '#000000'; ctx.beginPath(); ctx.ellipse(ix, iy, R * 0.2, R * 0.82, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.arc(ix - R * 0.3, iy - R * 0.32, R * 0.13, 0, TAU); ctx.fill(); ctx.restore();
  }
  ctx.restore();
}

/** Spada sospesa del cerchio di lame, puntata lungo l'asse x. */
function sword(ctx: Ctx, color: string): void {
  ctx.fillStyle = shade(color, -0.55); ctx.beginPath(); ctx.moveTo(62, 0); ctx.lineTo(40, -9); ctx.lineTo(-22, -6); ctx.lineTo(-22, 6); ctx.lineTo(40, 9); ctx.closePath(); ctx.fill();
  ctx.fillStyle = shade(color, 0.55); ctx.beginPath(); ctx.moveTo(62, 0); ctx.lineTo(40, -9); ctx.lineTo(-22, -6); ctx.lineTo(-22, 0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#2a0f33'; ctx.fillRect(-28, -17, 7, 34); ctx.fillRect(-48, -4, 20, 8);
  ctx.fillStyle = color; ctx.beginPath(); ctx.arc(-24, 0, 4.5, 0, TAU); ctx.fill();
}

function beamTelegraph(ctx: Ctx, h: BossHazard, time: number): void {
  const prog = Math.min(1, h.t / Math.max(0.01, h.telegraph)), w = h.width, L = h.length, last = prog > 0.8 && Math.sin(time * 50) > 0;
  const thin = h.style === 'web' || h.style === 'blade';
  // zona: bordi netti, riempimento che cresce dal centro verso i bordi
  ctx.fillStyle = rgba(h.color, thin ? 0.08 : 0.12); ctx.fillRect(0, -w / 2, L, w);
  ctx.fillStyle = rgba(h.color, thin ? 0.16 : 0.22); ctx.fillRect(0, -w / 2 * prog, L, w * prog);
  ctx.strokeStyle = last ? '#ffffff' : h.color; ctx.globalAlpha = 0.45 + 0.5 * prog; ctx.lineWidth = thin ? 1.2 : 2;
  ctx.beginPath(); ctx.moveTo(0, -w / 2); ctx.lineTo(L, -w / 2); ctx.moveTo(0, w / 2); ctx.lineTo(L, w / 2); ctx.stroke();
  // frecce che corrono nella direzione del colpo
  if (!thin && h.style !== 'tentacle') {
    ctx.fillStyle = h.color; ctx.globalAlpha = 0.2 + 0.3 * prog; const gap = 130, off = (time * 480) % gap, q = Math.min(w * 0.34, 26);
    ctx.beginPath(); for (let x = off; x < Math.min(L, 1700); x += gap) { ctx.moveTo(x + q, 0); ctx.lineTo(x - q * 0.5, -q); ctx.lineTo(x, 0); ctx.lineTo(x - q * 0.5, q); ctx.closePath(); } ctx.fill();
  }
  if (h.style === 'tentacle') {
    // crepe da cui sta per uscire il tentacolo
    ctx.globalAlpha = 0.3 + 0.6 * prog; ctx.strokeStyle = shade(h.color, 0.3); ctx.lineWidth = 2; boltPath(ctx, 0, 0, L * Math.min(1, prog * 1.3), 0, w * 0.45, seedOf(h), 14); ctx.stroke();
  } else if (h.style === 'blade') {
    ctx.globalAlpha = Math.min(1, prog * 3); ctx.save(); ctx.translate(-30 * Math.max(0, prog - 0.75) * 4, 0); drawGlow(ctx, 10, 0, 46, h.color, false); sword(ctx, h.color); ctx.restore();
  } else if (h.style === 'web') {
    ctx.globalAlpha = 0.5 + 0.4 * prog; ctx.strokeStyle = '#ffe3ec'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(L * easeOut(Math.min(1, prog * 2)), 0); ctx.stroke();
  } else if (h.style === 'dash') {
    ctx.globalAlpha = 0.75; ctx.fillStyle = h.color; const ax = L - 10; ctx.beginPath(); ctx.moveTo(ax, 0); ctx.lineTo(ax - 44, -w * 0.42); ctx.lineTo(ax - 30, 0); ctx.lineTo(ax - 44, w * 0.42); ctx.closePath(); ctx.fill();
  }
  if (h.followBoss && h.style !== 'dash') {
    // sfera di energia che si carica alla bocca del raggio, con scintille risucchiate
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.9; drawGlow(ctx, 0, 0, Math.max(18, w * (0.4 + 1.0 * prog)), h.color);
    ctx.strokeStyle = shade(h.color, 0.4); ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.beginPath();
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + seedOf(h), k = 1 - ((time * 1.9 + i * 0.37) % 1), r = 20 + w * 1.6 * k; ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r); ctx.lineTo(Math.cos(a) * (r + 16 * k), Math.sin(a) * (r + 16 * k)); }
    ctx.stroke();
  }
}

/** Corpo di un raggio: sfumatura ai lati, bordo che trema, nucleo bianco. */
function energyBeam(ctx: Ctx, L: number, w: number, color: string, time: number, fade: number, core: string, seed: number): void {
  ctx.globalCompositeOperation = 'lighter';
  const halo = ctx.createLinearGradient(0, -w, 0, w); halo.addColorStop(0, rgba(color, 0)); halo.addColorStop(0.5, rgba(color, 0.55 * fade)); halo.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = halo; ctx.fillRect(0, -w, L, w * 2);
  const step = 46, n = Math.ceil(L / step), edge = (k: number, s: number) => w * 0.5 * (0.9 + 0.1 * Math.sin(k * 1.9 + time * 26 * s + seed) + 0.05 * Math.sin(k * 4.3 - time * 41));
  const g = ctx.createLinearGradient(0, -w / 2, 0, w / 2); g.addColorStop(0, rgba(color, 0.25 * fade)); g.addColorStop(0.22, rgba(color, 0.95 * fade)); g.addColorStop(0.5, rgba(shade(color, 0.45), fade)); g.addColorStop(0.78, rgba(color, 0.95 * fade)); g.addColorStop(1, rgba(color, 0.25 * fade));
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, -w * 0.3);
  for (let k = 1; k <= n; k++) ctx.lineTo(Math.min(L, k * step), -edge(k, 1));
  for (let k = n; k >= 1; k--) ctx.lineTo(Math.min(L, k * step), edge(k, -1));
  ctx.lineTo(0, w * 0.3); ctx.closePath(); ctx.fill();
  ctx.globalAlpha = fade; ctx.fillStyle = core; const c = w * (0.13 + 0.03 * Math.sin(time * 60)); ctx.fillRect(0, -c, L, c * 2);
}

/** Raggi e linee. Ritorna false per gli stili di Natale, disegnati altrove. */
export function drawStyledBeam(ctx: Ctx, h: BossHazard, L: number, time: number): boolean {
  if (!BEAMS.has(h.style)) return false;
  ctx.save(); ctx.translate(h.x, h.y); ctx.rotate(h.angle);
  if (h.t < h.telegraph) { beamTelegraph(ctx, h, time); ctx.restore(); return true; }
  if (h.harmless) { ctx.restore(); return true; }
  // il raggio cosmico ha un colore chiaro (serve ai preavvisi): acceso diventerebbe tutto bianco
  // si accende aprendosi in un decimo di secondo: prima cinque raggi pieni nello stesso fotogramma erano un lampo a tutto schermo
  const at = h.t - h.telegraph, k = Math.min(1, at / Math.max(0.01, h.active)), open = Math.min(1, at / (h.active > 0.4 ? 0.12 : 0.05)), w = h.width * (h.style === 'tentacle' ? 1 : 0.25 + 0.75 * open), seed = seedOf(h), c = h.style === 'cosmic' ? '#9a4dff' : h.color;
  const fade = Math.max(0, h.active > 0.4 ? Math.min(1, (h.active - at) / 0.15) : 1 - k * k) * (h.style === 'tentacle' ? 1 : 0.35 + 0.65 * open);
  switch (h.style) {
    case 'tentacle': {
      // esce di scatto e si ritira: il colpo pieno coincide con la zona segnata
      const out = Math.min(1, at / 0.06) * (h.active > 0.4 ? 1 : 1 - Math.max(0, k - 0.55) * 1.6);
      ctx.globalAlpha = Math.min(1, fade * 1.6); tentacle(ctx, L * Math.max(0.05, out), w * 1.15, c, time * 9 + seed, w * 0.2);
      break;
    }
    case 'web': {
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = fade; ctx.strokeStyle = rgba(c, 0.45); ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(L, 0); ctx.stroke();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.stroke(); ctx.lineWidth = 1.6; ctx.strokeStyle = shade(c, 0.6); // trama tra un filo e l'altro
      for (let i = 1; i <= 5; i++) { const r = L * i / 5.4; ctx.beginPath(); ctx.moveTo(r, 0); ctx.quadraticCurveTo(r * 0.78, r * 0.45, r * 0.5, r * 0.866); ctx.stroke(); }
      break;
    }
    case 'blade':
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = fade; { const g = ctx.createLinearGradient(0, 0, Math.max(1, L), 0); g.addColorStop(0, rgba(c, 0)); g.addColorStop(1, rgba(shade(c, 0.4), 0.95)); ctx.fillStyle = g; }
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(L, -w * 0.5); ctx.lineTo(L, w * 0.5); ctx.closePath(); ctx.fill();
      ctx.globalCompositeOperation = 'source-over'; ctx.translate(L - 40, 0); sword(ctx, c); break;
    case 'comet': {
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = fade;
      const tail = Math.min(L, 620), g = ctx.createLinearGradient(L - tail, 0, L, 0); g.addColorStop(0, rgba(c, 0)); g.addColorStop(0.7, rgba('#ff7a2e', 0.6)); g.addColorStop(1, '#fff3cf');
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(L - tail, 0); ctx.quadraticCurveTo(L - tail * 0.4, -w * 0.62, L, -w * 0.46); ctx.lineTo(L, w * 0.46); ctx.quadraticCurveTo(L - tail * 0.4, w * 0.62, L - tail, 0); ctx.closePath(); ctx.fill();
      if (k < 0.85) { drawGlow(ctx, L, 0, w * 1.25, '#ff9a3d'); ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = '#5a2c14'; ctx.beginPath(); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + time * 7, r = w * 0.36 * (0.8 + 0.3 * noise(seed, i)); ctx.lineTo(L + Math.cos(a) * r, Math.sin(a) * r); } ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#ffcf7a'; ctx.lineWidth = 3; ctx.stroke(); }
      break;
    }
    case 'tractor': {
      // cono di luce trasparente: la nave intrappolata resta visibile
      ctx.globalCompositeOperation = 'lighter'; const g = ctx.createLinearGradient(0, -w / 2, 0, w / 2); g.addColorStop(0, rgba(c, 0.75 * fade)); g.addColorStop(0.18, rgba(c, 0.26 * fade)); g.addColorStop(0.82, rgba(c, 0.26 * fade)); g.addColorStop(1, rgba(c, 0.75 * fade));
      ctx.fillStyle = g; ctx.fillRect(0, -w / 2, L, w); ctx.strokeStyle = '#eafff0'; ctx.lineWidth = 2.5; ctx.globalAlpha = 0.6 * fade; ctx.beginPath();
      for (let x = L - ((time * 300) % 70); x > 0; x -= 70) { ctx.moveTo(x, -w / 2); ctx.quadraticCurveTo(x - 26, 0, x, w / 2); } ctx.stroke();
      ctx.globalAlpha = fade; drawGlow(ctx, 0, 0, w * 0.9, c); break;
    }
    case 'scan':
      energyBeam(ctx, L, w, c, time, fade * 0.8, '#ffffff', seed); break;
    case 'void': case 'rift': {
      // squarcio: nucleo nero con i bordi accesi e scariche
      energyBeam(ctx, L, w * 1.15, c, time, fade, '#ffffff', seed); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = fade * 0.92; ctx.fillStyle = shade(c, -0.92); ctx.beginPath(); ctx.moveTo(0, 0);
      const n = Math.ceil(L / 60), f = h.style === 'rift' ? seed : Math.floor(time * 20) + seed;
      for (let i = 1; i <= n; i++) ctx.lineTo(Math.min(L, i * 60), -w * (0.08 + 0.17 * noise(f, i))); for (let i = n; i >= 1; i--) ctx.lineTo(Math.min(L, i * 60), w * (0.08 + 0.17 * noise(f, i + 50)));
      ctx.closePath(); ctx.fill(); break;
    }
    default: {
      energyBeam(ctx, L, w, c, time, fade, '#ffffff', seed); ctx.globalAlpha = fade * 0.75; ctx.lineWidth = 2.4;
      if (h.style === 'superlaser' || h.style === 'cosmic') {
        // eliche di energia intorno al raggio
        for (const s of [0, Math.PI]) { ctx.strokeStyle = h.style === 'cosmic' ? (s ? '#7fd8ff' : '#ff9ae6') : '#fff0d8'; ctx.beginPath(); for (let x = 0; x <= L; x += 22) ctx.lineTo(x, Math.sin(x * 0.021 - time * 22 + s) * w * 0.52); ctx.stroke(); }
        for (let i = 0; i < 4; i++) { const x = ((time * 1500 + i * L / 4) % L); ctx.globalAlpha = fade * 0.6; drawGlow(ctx, x, 0, w * 0.85, shade(c, 0.4)); }
      } else if (h.style === 'gaze') {
        ctx.strokeStyle = '#fff6c0'; for (let x = (time * 520) % 90; x < L; x += 90) { ctx.beginPath(); ctx.ellipse(x, 0, w * 0.22, w * 0.62, 0, 0, TAU); ctx.stroke(); }
      } else if (h.style === 'grid') {
        for (let x = 60 + (time * 340) % 120; x < L; x += 120) drawGlow(ctx, x, 0, w * 0.75, shade(c, 0.5));
      }
    }
  }
  if (h.followBoss && h.style !== 'tentacle' && h.style !== 'tractor') { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = fade; drawGlow(ctx, 0, 0, w * (1.35 + 0.15 * Math.sin(time * 40)), c); if (h.style === 'gaze') { ctx.globalCompositeOperation = 'source-over'; eye(ctx, 0, 0, w * 1.1, 1, c, 0); } }
  ctx.restore(); return true;
}

/** Oggetto lanciato in arco dal boss alla zona (sputo, inchiostro, mina). */
function thrown(ctx: Ctx, h: BossHazard, prog: number, time: number): void {
  const x = h.fromX! + (h.x - h.fromX!) * prog, y = h.fromY! + (h.y - h.fromY!) * prog - Math.sin(prog * Math.PI) * 130, r = Math.max(10, h.radius * 0.24);
  ctx.globalAlpha = 0.3; ctx.fillStyle = '#000000'; ctx.beginPath(); ctx.ellipse(h.fromX! + (h.x - h.fromX!) * prog, h.fromY! + (h.y - h.fromY!) * prog, r, r * 0.5, 0, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
  if (h.style === 'star') { // mina con la spia che lampeggia sempre piu' in fretta
    ctx.fillStyle = '#3a2a18'; ctx.beginPath(); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU + time * 5, q = i % 2 ? r * 0.75 : r * 1.25; ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } ctx.closePath(); ctx.fill(); ctx.strokeStyle = h.color; ctx.lineWidth = 2; ctx.stroke();
    if (Math.sin(prog * prog * 60) > 0) { ctx.globalCompositeOperation = 'lighter'; drawGlow(ctx, x, y, r * 1.6, '#ff5a2e'); ctx.globalCompositeOperation = 'source-over'; }
  } else { blob(ctx, x, y, r * 1.35, seedOf(h), time * 4); ctx.fillStyle = shade(h.color, -0.25); ctx.fill(); ctx.strokeStyle = shade(h.color, 0.4); ctx.lineWidth = 2; ctx.stroke(); }
}

function circleTelegraph(ctx: Ctx, h: BossHazard, time: number): void {
  const prog = Math.min(1, h.t / Math.max(0.01, h.telegraph)), { x, y, radius: r, color: c } = h, last = prog > 0.8 && Math.sin(time * 50) > 0;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, rgba(c, 0.08 + 0.2 * prog)); g.addColorStop(0.75, rgba(c, 0.12 + 0.12 * prog)); g.addColorStop(1, rgba(c, 0.38));
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  ctx.strokeStyle = last ? '#ffffff' : c; ctx.lineWidth = 2.5; ctx.globalAlpha = 0.95; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
  // cerchio esterno che si chiude: quando tocca il bordo il colpo parte
  ctx.lineWidth = 2; ctx.globalAlpha = 0.25 + 0.6 * prog; ctx.beginPath(); ctx.arc(x, y, r * (1.55 - 0.55 * prog), 0, TAU); ctx.stroke();
  ctx.globalAlpha = 0.6; ctx.setLineDash([r * 0.3, r * 0.22]); ctx.lineDashOffset = -time * 60; ctx.beginPath(); ctx.arc(x, y, r * 0.82, 0, TAU); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
  if (h.fromX !== undefined) { thrown(ctx, h, prog, time); return; }
  const seed = seedOf(h);
  if (h.style === 'star') {
    // meteora in arrivo da lontano, con la coda
    const q = 1 - prog, mx = x + 190 * q, my = y - 330 * q, s = r * (0.2 + 0.16 * prog); ctx.globalCompositeOperation = 'lighter';
    const t = ctx.createLinearGradient(mx + 60, my - 104, mx, my); t.addColorStop(0, rgba('#ff7a2e', 0)); t.addColorStop(1, rgba('#ffd27a', 0.9)); ctx.strokeStyle = t; ctx.lineWidth = s * 1.6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(mx + 60, my - 104); ctx.lineTo(mx, my); ctx.stroke(); drawGlow(ctx, mx, my, s * 2.4, '#ff9a3d');
    ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = '#6b3a1c'; ctx.beginPath(); ctx.arc(mx, my, s * 0.8, 0, TAU); ctx.fill();
  } else if (h.style === 'eye') eye(ctx, x, y, r * 0.74, prog * prog, c, time * 2 + seed);
  else if (h.style === 'tentacle') { ctx.strokeStyle = shade(c, 0.3); ctx.lineWidth = 2; ctx.globalAlpha = 0.35 + 0.6 * prog; for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + seed; boltPath(ctx, x, y, x + Math.cos(a) * r * 0.85 * prog, y + Math.sin(a) * r * 0.85 * prog, r * 0.16, seed + i, 5); ctx.stroke(); } }
  else if (h.style === 'sting') { ctx.fillStyle = shade(c, 0.3); for (let i = 0; i < 4; i++) { const q = (time * 1.5 + i * 0.27) % 1; ctx.globalAlpha = 1 - q; ctx.beginPath(); ctx.arc(x + (noise(seed, i) - 0.5) * r, y + (noise(seed, i + 4) - 0.5) * r - q * 14, 3 + 2 * q, 0, TAU); ctx.fill(); } }
  else {
    // energia risucchiata verso il centro
    ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = shade(c, 0.4); ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.globalAlpha = 0.75; ctx.beginPath();
    for (let i = 0; i < 14; i++) { const a = i / 14 * TAU + seed, q = 1 - ((time * 1.5 + noise(seed, i)) % 1), d = r * q; ctx.moveTo(x + Math.cos(a) * d, y + Math.sin(a) * d); ctx.lineTo(x + Math.cos(a) * (d + 24 * q), y + Math.sin(a) * (d + 24 * q)); } ctx.stroke();
    if (h.style === 'overload') for (let i = 0; i < 3; i++) { const f = Math.floor(time * 16) + i * 7, a = noise(f, 1) * TAU; boltPath(ctx, x, y, x + Math.cos(a) * r * prog, y + Math.sin(a) * r * prog, 14, f, 7); ctx.stroke(); }
  }
}

/** Zone tonde. Ritorna false per gli stili di Natale. */
export function drawStyledCircle(ctx: Ctx, h: BossHazard, time: number): boolean {
  if (!CIRCLES.has(h.style)) return false;
  ctx.save();
  if (h.t < h.telegraph) { circleTelegraph(ctx, h, time); ctx.restore(); return true; }
  const at = h.t - h.telegraph, { x, y, radius: r, color: c } = h, seed = seedOf(h);
  if (h.continuous) {
    // pozza che resta a terra: acido che ribolle o inchiostro che vortica
    const life = Math.max(0, Math.min(1, (h.active - at) / 0.4, at / 0.12)), ink = h.style === 'ink'; ctx.globalAlpha = life;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, rgba(ink ? '#0a0418' : shade(c, 0.2), ink ? 0.94 : 0.62)); g.addColorStop(0.7, rgba(shade(c, ink ? -0.7 : -0.3), ink ? 0.86 : 0.55)); g.addColorStop(1, rgba(shade(c, -0.6), 0.45));
    blob(ctx, x, y, r * 1.08, seed, time); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = rgba(shade(c, 0.25), 0.85); ctx.lineWidth = 2.5; ctx.stroke();
    if (ink) { ctx.strokeStyle = rgba(c, 0.55); ctx.lineCap = 'round'; ctx.lineWidth = 3; for (let i = 0; i < 4; i++) { const st = time * (0.8 + i * 0.2) + i * 1.7; ctx.beginPath(); ctx.arc(x, y, r * (0.25 + 0.17 * i), st, st + 1.3); ctx.stroke(); } }
    else { ctx.globalCompositeOperation = 'lighter'; for (let i = 0; i < 7; i++) { const q = (time * (0.8 + 0.4 * noise(seed, i)) + noise(seed, i + 9)) % 1, a = noise(seed, i + 3) * TAU, d = r * 0.7 * noise(seed, i + 6); ctx.globalAlpha = life * (1 - q); ctx.strokeStyle = shade(c, 0.6); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d - q * 9, (3 + 5 * noise(seed, i + 12)) * (0.4 + q), 0, TAU); ctx.stroke(); } }
    ctx.restore(); return true;
  }
  const k = Math.min(1, at / Math.max(0.01, h.active)), e = easeOut(k), a = 1 - k;
  const wave = (R: number, w: number, col: string, al: number) => { ctx.globalAlpha = al; ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.arc(x, y, R, 0, TAU); ctx.stroke(); };
  ctx.globalCompositeOperation = 'lighter';
  if (h.style === 'eye') {
    // l'occhio si spalanca in un lampo e si richiude
    ctx.globalAlpha = a; drawGlow(ctx, x, y, r * 1.35, c, false); wave(r * (0.8 + 0.25 * e), 7 * a, shade(c, 0.5), a); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = Math.min(1, a * 2); eye(ctx, x, y, r * 0.95, 1.1 * a, c, 0);
  } else if (h.style === 'tentacle') {
    // esce dal suolo, si arriccia e si ritira
    ctx.globalAlpha = a * 0.7; drawGlow(ctx, x, y, r * 1.2, c, false); wave(r * (0.5 + 0.55 * e), 5 * a + 1, shade(c, 0.4), a); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = Math.min(1, a * 2.2);
    ctx.save(); ctx.translate(x, y + r * 0.3); ctx.rotate(-Math.PI / 2 + (noise(seed, 1) - 0.5) * 0.7); tentacle(ctx, r * 2.5 * Math.sin(Math.min(1, k * 1.25 + 0.25) * Math.PI * 0.72), r * 0.7, c, time * 8 + seed, r * 0.16, noise(seed, 2) > 0.5 ? 0.9 : -0.9); ctx.restore();
  } else if (h.style === 'tail') {
    // coda che sferza tutto intorno
    ctx.lineCap = 'round'; const st = seed + e * TAU * 1.1; for (let i = 0; i < 5; i++) { ctx.globalAlpha = a * (0.85 - i * 0.15); ctx.strokeStyle = i ? c : '#ffffff'; ctx.lineWidth = r * (0.05 + 0.05 * i); ctx.beginPath(); ctx.arc(x, y, r * 0.86, st - 0.4 - i * 0.5, st - i * 0.45); ctx.stroke(); }
    wave(r, 4 * a, c, a); ctx.globalAlpha = a * 0.35; drawGlow(ctx, x, y, r * 1.05, c, false);
  } else if (h.style === 'sting') {
    // spuntone velenoso
    ctx.globalAlpha = a * 0.6; drawGlow(ctx, x, y, r * 1.3, c, false); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = Math.min(1, a * 2); const H = r * 2.1 * Math.sin(Math.min(1, k * 1.4 + 0.2) * Math.PI * 0.75);
    ctx.fillStyle = shade(c, -0.55); ctx.beginPath(); ctx.moveTo(x - r * 0.36, y + r * 0.3); ctx.quadraticCurveTo(x - r * 0.2, y - H * 0.4, x + r * 0.2, y - H); ctx.quadraticCurveTo(x + r * 0.1, y - H * 0.35, x + r * 0.4, y + r * 0.3); ctx.closePath(); ctx.fill(); ctx.strokeStyle = shade(c, 0.35); ctx.lineWidth = 2.5; ctx.stroke();
  } else {
    // esplosione: lampo, onda, raggi irregolari
    ctx.globalAlpha = a; drawGlow(ctx, x, y, r * (1.0 + 0.35 * e), c); wave(r * (0.45 + 0.6 * e), r * 0.13 * a, c, a * 0.8); wave(r * (0.45 + 0.6 * e), r * 0.04 * a + 0.5, '#ffffff', a);
    ctx.strokeStyle = shade(c, 0.5); ctx.lineWidth = 3 * a + 0.5; ctx.lineCap = 'round'; ctx.beginPath(); for (let i = 0; i < 11; i++) { const q = i / 11 * TAU + noise(seed, i), d = r * (0.25 + 0.7 * e * (0.6 + 0.4 * noise(seed, i + 5))); ctx.moveTo(x + Math.cos(q) * d, y + Math.sin(q) * d); ctx.lineTo(x + Math.cos(q) * (d + r * 0.24 * a), y + Math.sin(q) * (d + r * 0.24 * a)); } ctx.stroke();
    if (h.style === 'overload' || h.style === 'nova') { ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.8; for (let i = 0; i < 6; i++) { const q = i / 6 * TAU + seed; boltPath(ctx, x, y, x + Math.cos(q) * r, y + Math.sin(q) * r, 18, seed + i, 7); ctx.globalAlpha = a; ctx.stroke(); } }
  }
  ctx.restore(); return true;
}

/** Fendente di falce e colpo di pungiglione. Ritorna false per gli altri ventagli. */
export function drawStyledCone(ctx: Ctx, h: BossHazard): boolean {
  if ((h.style !== 'slash' && h.style !== 'sting') || h.t < h.telegraph) return false;
  const k = Math.min(1, (h.t - h.telegraph) / Math.max(0.01, h.active)), a = 1 - k, R = h.radius, half = h.spread / 2, c = h.color;
  ctx.save(); ctx.translate(h.x, h.y); ctx.rotate(h.angle); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'butt';
  const tip = -half + h.spread * Math.min(1, k * 2.2);
  if (h.style === 'slash') {
    // lama a mezzaluna: spessa in punta, sottile in coda
    const from = Math.max(-half, tip - h.spread * 0.85);
    for (const [inner, col, al] of [[0.58, c, 0.8], [0.82, '#ffffff', 0.85]] as const) {
      ctx.globalAlpha = a * al; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(0, 0, R, from, tip);
      for (let i = 10; i >= 0; i--) { const t = i / 10, q = from + (tip - from) * t, r = R * (1 - (1 - inner) * Math.sin(Math.min(1, t * 1.12) * Math.PI * 0.62)); ctx.lineTo(Math.cos(q) * r, Math.sin(q) * r); }
      ctx.closePath(); ctx.fill();
    }
    const g = ctx.createRadialGradient(0, 0, R * 0.2, 0, 0, R); g.addColorStop(0, rgba(c, 0)); g.addColorStop(1, rgba(c, 0.4 * a)); ctx.globalAlpha = 1; ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, R, -half, Math.max(-half + 0.01, tip)); ctx.closePath(); ctx.fill();
  } else {
    // coda segmentata che scatta in avanti con il pungiglione acceso
    const L = R * Math.sin(Math.min(1, k * 1.5 + 0.25) * Math.PI * 0.6); const g = ctx.createRadialGradient(0, 0, 0, 0, 0, R); g.addColorStop(0, rgba(c, 0.1 * a)); g.addColorStop(1, rgba(c, 0.5 * a)); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, R, -half, half); ctx.closePath(); ctx.fill();
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = Math.min(1, a * 2); for (let i = 0; i < 7; i++) { const q = i / 7; ctx.fillStyle = i % 2 ? '#a85a1c' : '#d98432'; ctx.beginPath(); ctx.ellipse(L * q, Math.sin(q * 3) * 16, L * 0.09, 17 - i * 1.5, 0, 0, TAU); ctx.fill(); }
    ctx.fillStyle = '#fff0c4'; ctx.beginPath(); ctx.moveTo(L + 30, 0); ctx.lineTo(L * 0.92, -13); ctx.lineTo(L * 0.92, 15); ctx.closePath(); ctx.fill(); ctx.globalCompositeOperation = 'lighter'; drawGlow(ctx, L, 0, 34, c);
  }
  ctx.restore(); return true;
}

/** Buchi neri e gorghi: disco che gira e materia che cade verso il centro. Ritorna false per quelli di Natale. */
export function drawStyledWell(ctx: Ctx, h: BossHazard, time: number): boolean {
  if (h.style !== 'blackhole' && h.style !== 'whirlpool') return false;
  const charging = h.t < h.telegraph, life = Math.max(0, charging ? h.t / Math.max(0.01, h.telegraph) * 0.55 : Math.min(1, (h.telegraph + h.active - h.t) / 0.4)), { x, y, radius: R, color: c } = h, hole = h.style === 'blackhole', seed = seedOf(h);
  ctx.save(); ctx.globalAlpha = life; const g = ctx.createRadialGradient(x, y, 0, x, y, R);
  g.addColorStop(0, 'rgba(0,0,0,0.95)'); g.addColorStop(0.17, rgba(shade(c, -0.85), 0.9)); g.addColorStop(0.42, rgba(c, 0.24)); g.addColorStop(1, rgba(c, 0));
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, R, 0, TAU); ctx.fill(); ctx.globalCompositeOperation = 'lighter';
  // bracci larghi che si assottigliano verso il centro
  for (let arm = 0; arm < 4; arm++) for (const [w, al] of [[13, 0.13], [3, 0.5]]) {
    ctx.globalAlpha = life * al; ctx.strokeStyle = arm % 2 ? shade(c, 0.4) : c; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.beginPath();
    for (let i = 0; i <= 24; i++) { const t = i / 24, r = (R - 40) * (1 - t) ** 1.25 + 46, a = arm * TAU / 4 + t * 3.8 + time * 2.4; ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } ctx.stroke();
  }
  ctx.fillStyle = '#ffffff'; for (let i = 0; i < 16; i++) { const q = 1 - ((time * 0.7 + noise(seed, i)) % 1), a = noise(seed, i + 20) * TAU + (1 - q) * 5 + time, r = 46 + (R - 46) * q; ctx.globalAlpha = life * (1 - q * 0.8); ctx.beginPath(); ctx.arc(x + Math.cos(a) * r, y + Math.sin(a) * r, 1.6 + 1.6 * (1 - q), 0, TAU); ctx.fill(); }
  if (hole) {
    ctx.globalAlpha = life; ctx.strokeStyle = shade(c, 0.35); ctx.lineWidth = 7; ctx.beginPath(); ctx.ellipse(x, y, 92, 24, 0.35, 0, TAU); ctx.stroke(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.stroke();
    ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = '#000000'; ctx.beginPath(); ctx.arc(x, y, 40, 0, TAU); ctx.fill(); ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = shade(c, 0.6); ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, 41, 0, TAU); ctx.stroke();
    if (!h.harmless && !charging) { ctx.strokeStyle = '#ff4d6d'; ctx.globalAlpha = life * (0.6 + 0.3 * Math.sin(time * 9)); ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(x, y, 60, 0, TAU); ctx.stroke(); } // dentro questo cerchio si subisce danno
  }
  ctx.restore(); return true;
}

/** Dettagli sulle onde ad anello: rune, spine, increspature. */
export function drawRingDetail(ctx: Ctx, h: BossHazard, time: number): void {
  if (h.style !== 'eldritch' && h.style !== 'nova' && h.style !== 'screech') return;
  const step = TAU / h.gapCount; ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = shade(h.color, 0.4); ctx.lineCap = 'round';
  for (let g = 0; g < h.gapCount; g++) {
    const a0 = h.gapAngle + g * step + h.gapSize / 2, a1 = h.gapAngle + (g + 1) * step - h.gapSize / 2;
    if (h.style === 'screech') { for (let i = 1; i <= 3; i++) { const r = h.radius - i * 15; if (r <= 0) break; ctx.globalAlpha = 0.5 - i * 0.13; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(h.x, h.y, r, a0 + i * 0.05, a1 - i * 0.05); ctx.stroke(); } continue; }
    const n = Math.max(3, Math.min(14, Math.floor((a1 - a0) * h.radius / 46))); ctx.globalAlpha = 0.85; ctx.lineWidth = 2.2; ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const a = a0 + (i + 0.5) / n * (a1 - a0), c = Math.cos(a), s = Math.sin(a), out = h.radius + h.width * 0.55;
      if (h.style === 'nova') { ctx.moveTo(h.x + c * out, h.y + s * out); ctx.lineTo(h.x + c * (out + 16 + 6 * Math.sin(time * 20 + i)), h.y + s * (out + 16 + 6 * Math.sin(time * 20 + i))); }
      else { const q = 7, x = h.x + c * (out + 9), y = h.y + s * (out + 9); ctx.moveTo(x - s * q, y + c * q); ctx.lineTo(x + c * q, y + s * q); ctx.lineTo(x + s * q, y - c * q); ctx.moveTo(x, y); ctx.lineTo(x - c * q, y - s * q); }
    }
    ctx.stroke();
  }
}
