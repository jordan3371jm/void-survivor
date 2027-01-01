// ---------------------------------------------------------------------------
// EFFETTI DI BREVE DURATA: scintille dei colpi, lampi di sparo, esplosioni dei nemici, entrata e morte
// dei boss. Sono semplici dati in state.fx: il motore li fa avanzare, qui si disegnano. La forma dipende
// solo da seme e tempo, quindi in pausa l'immagine resta ferma.
// ---------------------------------------------------------------------------
import type { EnemyType, Fx, FxKind, GameState, Matter } from './types';
import { drawGlow, noise, rgba, shade } from './glow';
import { chunk, glob } from './matterFx';

const TAU = Math.PI * 2;
export const FX_CAP = 120;
export const FX_CAP_LOW = 45;
const RICH_BURSTS = 14, RICH_BURSTS_LOW = 5;

const DURATION: Record<FxKind, number> = { hit: 0.2, crit: 0.32, muzzle: 0.1, burst: 0.5, ring: 0.45, impact: 0.7, block: 0.25, warp: 1.6, bossdeath: 2.4 };
/** effetti minuti: a lista piena non entrano; quelli grandi (entrata e morte dei boss) non vengono mai tolti */
const MINOR = new Set<FxKind>(['hit', 'muzzle', 'block']);
const MAJOR = new Set<FxKind>(['warp', 'bossdeath']);

let seedCounter = 0;

export function addFx(state: GameState, kind: FxKind, x: number, y: number, o: Partial<Fx> = {}): void {
  const list = state.fx || (state.fx = []);
  const cap = state.lowFx ? FX_CAP_LOW : FX_CAP;
  if (list.length >= cap) {
    if (MINOR.has(kind)) return;
    let i = list.findIndex(f => MINOR.has(f.kind));
    if (i < 0) i = list.findIndex(f => !MAJOR.has(f.kind));
    if (i < 0) return;
    list.splice(i, 1);
  }
  // il seme viene da un contatore, non da Math.random: gli effetti non cambiano l'andamento della partita
  seedCounter = (seedCounter + 1) % 9973;
  list.push({ kind, x, y, t: 0, dur: DURATION[kind], size: 12, color: '#ffffff', angle: 0, seed: seedCounter, ...o });
}

export function updateFx(state: GameState, dt: number): void {
  const list = state.fx; if (!list) return;
  let w = 0;
  for (const f of list) { f.t += dt; if (f.t < f.dur) list[w++] = f; }
  list.length = w;
}

const ROCK = /crystal|asteroid|gingerbread|candy|nutcracker/;
const METAL = /sniper|thief|drone|raider|destroyer|probe|kamikaze|guardian|sentinel|bauble|elf|reindeer|gift|death_star|borg/;
const ENERGY = /wraith|jelly|galaxy|emperor|frost/;
/** Di che materia e' fatto un nemico: decide come va in pezzi. */
export function matterOf(type: EnemyType): Matter {
  return ROCK.test(type) ? 'rock' : METAL.test(type) ? 'metal' : ENERGY.test(type) ? 'energy' : 'flesh';
}
/** Colore dell'esplosione: alcuni nemici hanno un colore di base troppo scuro per brillare. */
export function burstColor(type: EnemyType, color: string): string {
  if (type === 'boss_xenomorph') return '#8cff3a';
  if (type === 'boss_cthulhu') return '#2bd48a';
  if (type === 'boss_borg_cube') return '#5cff8c';
  if (type === 'boss_cosmic_horror') return '#3dd6ff';
  if (type === 'boss_space_kraken' || type === 'boss_galaxy_devourer' || type === 'boss_void_emperor') return '#c45cff';
  if (type === 'boss_death_star') return '#ff6a4d';
  if (type.startsWith('asteroid')) return '#d9a066';
  if (type === 'star_destroyer') return '#ffb45c';
  if (type === 'imperial_probe') return '#c08bff';
  return color;
}

const easeOut = (k: number) => 1 - (1 - k) * (1 - k) * (1 - k);

function ring(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, w: number, color: string, a: number): void {
  if (r <= 0 || a <= 0) return;
  // alone largo e tenue piu' bordo sottile: un'onda di luce, non un cerchio pieno
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.strokeStyle = color;
  if (w > 7) { ctx.globalAlpha = a * 0.07; for (const q of [1.5, 1.2, 0.95, 0.7, 0.48]) { ctx.lineWidth = w * q; ctx.stroke(); } } else { ctx.globalAlpha = a * 0.28; ctx.lineWidth = Math.max(0.5, w); ctx.stroke(); }
  ctx.globalAlpha = a; ctx.lineWidth = Math.max(0.5, w * 0.28); ctx.stroke();
}

/** Scintille: tratti che partono dal centro e rallentano. spread = ampiezza del ventaglio intorno ad `angle`. */
function sparks(ctx: CanvasRenderingContext2D, f: Fx, n: number, reach: number, len: number, width: number, color: string, spread = TAU): void {
  const k = f.t / f.dur, e = easeOut(k);
  ctx.strokeStyle = color; ctx.lineCap = 'round'; ctx.lineWidth = Math.max(0.4, width * (1 - k)); ctx.globalAlpha = 1 - k * k;
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const a = f.angle + (spread >= TAU ? (i / n) * TAU + noise(f.seed, i) * 0.8 : (noise(f.seed, i) - 0.5) * spread);
    const d = reach * (0.45 + 0.55 * noise(f.seed, i + 40)) * e, l = len * (1 - k);
    const c = Math.cos(a), s = Math.sin(a);
    ctx.moveTo(f.x + c * d, f.y + s * d); ctx.lineTo(f.x + c * (d + l), f.y + s * (d + l));
  }
  ctx.stroke();
}

function drawBurst(ctx: CanvasRenderingContext2D, f: Fx, low: boolean, rich: boolean): void {
  const k = f.t / f.dur, e = easeOut(k), R = f.size;
  const n = Math.max(4, Math.min(low ? 5 : 10, Math.round(4 + R / 7)));
  // lampo iniziale e onda
  ctx.globalCompositeOperation = 'lighter';
  if (rich && k < 0.4) { ctx.globalAlpha = 1 - k / 0.4; drawGlow(ctx, f.x, f.y, R * (1.5 + e * 1.1), f.color); }
  if (rich) ring(ctx, f.x, f.y, R * (0.5 + e * 1.5), R * 0.24 * (1 - k), f.color, (1 - k) * 0.75);
  if (f.matter === 'metal' && rich) sparks(ctx, f, n + 2, R * 2.4, R * 0.7, 2.6, '#ffd58a');
  else if (f.matter === 'energy') {
    // filamenti che si srotolano
    ctx.strokeStyle = shade(f.color, 0.35); ctx.lineCap = 'round'; ctx.lineWidth = 3 * (1 - k); ctx.globalAlpha = 1 - k;
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU + f.seed + e * 2; const r = R * (0.4 + 1.5 * e); ctx.beginPath(); ctx.arc(f.x + Math.cos(a) * r * 0.4, f.y + Math.sin(a) * r * 0.4, r * 0.6, a, a + 0.9 * (1 - k) + 0.1); ctx.stroke(); }
  }
  ctx.globalCompositeOperation = 'source-over';
  if (f.matter === 'rock' || f.matter === 'metal') {
    // schegge che girano su se stesse
    const c1 = f.matter === 'rock' ? shade(f.color, -0.45) : '#4a5266', c2 = f.matter === 'rock' ? shade(f.color, -0.1) : '#aeb9d0';
    ctx.globalAlpha = Math.min(1, (1 - k) * 2);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + noise(f.seed, i + 9) * 0.9, d = R * (0.3 + (0.9 + noise(f.seed, i)) * e), s = Math.max(2.5, R * (0.14 + 0.14 * noise(f.seed, i + 20))) * (1 - k * 0.55), q = a + k * 9 * (noise(f.seed, i + 30) - 0.5);
      const x = f.x + Math.cos(a) * d, y = f.y + Math.sin(a) * d; const cq = Math.cos(q) * s, sq = Math.sin(q) * s;
      if (f.matter === 'rock') { ctx.save(); ctx.translate(x, y); ctx.rotate(q); chunk(ctx, s * 1.15, i, shade(f.color, -0.35), shade(f.color, -0.7)); ctx.restore(); continue; }
      ctx.fillStyle = i % 2 ? c1 : c2; ctx.beginPath(); ctx.moveTo(x + cq, y + sq); ctx.lineTo(x - sq * 0.8, y + cq * 0.8); ctx.lineTo(x - cq * 0.9, y - sq * 0.7); ctx.lineTo(x + sq * 0.6, y - cq * 0.9); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.moveTo(x + cq, y + sq); ctx.lineTo(x + sq * 0.6, y - cq * 0.9); ctx.lineTo(x - cq * 0.9, y - sq * 0.7); ctx.closePath(); ctx.fill(); // faccia in ombra
    }
  } else if (f.matter !== 'energy') {
    // gocce che schizzano
    ctx.globalAlpha = Math.min(1, (1 - k) * 1.8);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + noise(f.seed, i) * 1.2, d = R * (0.3 + 1.6 * e * (0.5 + 0.5 * noise(f.seed, i + 5))), s = Math.max(1.5, Math.min(9, R * 0.2) * (0.6 + noise(f.seed, i + 11))) * (1 - k);
      if (s < 0.6) continue; ctx.save(); ctx.translate(f.x + Math.cos(a) * d, f.y + Math.sin(a) * d); glob(ctx, s, f.color); ctx.restore();
    }
  }
}

/** Morte di un boss: il corpo trema e si crepa di luce, poi esplode in due onde. */
function drawBossDeath(ctx: CanvasRenderingContext2D, f: Fx, low: boolean, drawBody: (f: Fx) => void): void {
  const R = f.size, build = f.dur * 0.46, t = f.t;
  if (t < build) {
    const k = t / build;
    ctx.save(); ctx.translate(f.x + Math.sin(t * 90) * 5 * k, f.y + Math.cos(t * 77) * 4 * k); ctx.scale(1 - 0.08 * k, 1 - 0.08 * k);
    drawBody(f); ctx.restore();
    ctx.globalCompositeOperation = 'lighter';
    // raggi di luce che escono dalle crepe
    const rays = low ? 5 : 9;
    for (let i = 0; i < rays; i++) {
      const on = Math.max(0, Math.min(1, k * rays * 0.9 - i * 0.7)); if (on <= 0) continue;
      const a = noise(f.seed, i) * TAU + t * 0.35, L = R * (1 + 1.6 * on), w = 0.05 + 0.07 * noise(f.seed, i + 7);
      // luce che esce dal corpo e si perde: due veli sfumati, non una barra piena
      const c = i % 2 ? '#ffffff' : f.color, g = ctx.createRadialGradient(f.x, f.y, R * 0.12, f.x, f.y, L); g.addColorStop(0, rgba(c, 0.8)); g.addColorStop(0.35, rgba(c, 0.4)); g.addColorStop(1, rgba(c, 0));
      ctx.fillStyle = g; ctx.globalAlpha = 0.5 * on;
      for (const q of low ? [0.8] : [1.25, 0.55]) { ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(f.x + Math.cos(a - w * q) * L, f.y + Math.sin(a - w * q) * L); ctx.lineTo(f.x + Math.cos(a + w * q) * L, f.y + Math.sin(a + w * q) * L); ctx.closePath(); ctx.fill(); }
    }
    // piccoli scoppi sul corpo
    for (let i = 0; i < 7; i++) {
      const s = t - i * build / 7; if (s < 0 || s > 0.28) continue; const q = s / 0.28;
      const a = noise(f.seed, i + 50) * TAU, d = R * 0.7 * noise(f.seed, i + 60);
      ctx.globalAlpha = 1 - q; drawGlow(ctx, f.x + Math.cos(a) * d, f.y + Math.sin(a) * d, R * (0.25 + 0.4 * q), f.color);
    }
    ctx.globalAlpha = 0.35 * k * k; drawGlow(ctx, f.x, f.y, R * 1.6 * (0.6 + k), '#ffffff', false);
    return;
  }
  const k = (t - build) / (f.dur - build), e = easeOut(k);
  ctx.globalCompositeOperation = 'lighter';
  if (k < 0.5) { ctx.globalAlpha = (1 - k / 0.5) * 0.95; drawGlow(ctx, f.x, f.y, R * (2.2 + 2.4 * e), f.color); }
  ring(ctx, f.x, f.y, R * (0.6 + 6 * e), R * 0.34 * (1 - k), f.color, (1 - k) * 0.85);
  ring(ctx, f.x, f.y, R * (0.4 + 3.8 * e), R * 0.16 * (1 - k), '#ffffff', (1 - k) * 0.9);
  const sub: Fx = { ...f, t: k, dur: 1, size: R * 0.9 };
  sparks(ctx, sub, low ? 10 : 22, R * 4.4, R * 0.7, 5, shade(f.color, 0.5));
  drawBurst(ctx, { ...sub, size: R * 1.15, seed: f.seed + 3 }, low, true);
}

/** Varco da cui entra il boss: vortice che si apre, resta un attimo e si richiude. */
function drawWarp(ctx: CanvasRenderingContext2D, f: Fx, low: boolean): void {
  const k = f.t / f.dur, open = Math.sin(Math.min(1, k * 1.15) * Math.PI) ** 0.6 || 0, R = f.size * 1.5 * open;
  if (R < 2) return;
  const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, R);
  g.addColorStop(0, 'rgba(0,0,0,0.95)'); g.addColorStop(0.55, rgba(shade(f.color, -0.7), 0.9)); g.addColorStop(0.86, rgba(f.color, 0.65)); g.addColorStop(1, rgba(f.color, 0));
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(f.x, f.y, R, 0, TAU); ctx.fill();
  ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  const arms = low ? 4 : 8;
  for (let i = 0; i < arms; i++) {
    const a = (i / arms) * TAU - f.t * 5; ctx.strokeStyle = i % 2 ? '#ffffff' : f.color; ctx.globalAlpha = 0.7 * open; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(f.x, f.y, R * (0.55 + 0.4 * noise(f.seed, i)), a, a + 0.8); ctx.stroke();
  }
}

/** Disegna gli effetti di un livello. drawBody disegna il corpo del boss che muore, centrato sull'origine. */
export function drawFx(ctx: CanvasRenderingContext2D, state: GameState, layer: 'ground' | 'top', inView: (x: number, y: number, m: number) => boolean, drawBody: (f: Fx) => void): void {
  const list = state.fx; if (!list || list.length === 0) return;
  const low = !!state.lowFx;
  // quando esplodono in tanti insieme, lampo e onda restano solo ai piu' recenti: gli altri mostrano solo i frammenti
  let plain = -(low ? RICH_BURSTS_LOW : RICH_BURSTS); if (layer === 'top') for (const f of list) if (f.kind === 'burst') plain++;
  for (const f of list) {
    const ground = f.kind === 'warp' || f.kind === 'impact';
    if (ground !== (layer === 'ground')) continue;
    const rich = f.kind !== 'burst' || plain-- <= 0;
    if (!inView(f.x, f.y, f.size * 5)) continue;
    const k = Math.min(1, f.t / f.dur), e = easeOut(k);
    ctx.save();
    switch (f.kind) {
      case 'hit':
        ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = (1 - k) * 0.9; drawGlow(ctx, f.x, f.y, f.size * (0.8 + 0.5 * e), f.color);
        if (!low) sparks(ctx, f, 5, f.size * 2, f.size * 0.7, 2.2, shade(f.color, 0.45), 2.2);
        break;
      case 'crit': {
        ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 1 - k; drawGlow(ctx, f.x, f.y, f.size * 1.6, '#ffc93d');
        // stella a quattro punte
        const L = f.size * (1.2 + 1.8 * e), w = f.size * 0.22 * (1 - k); ctx.fillStyle = '#fff3c4'; ctx.beginPath();
        for (let i = 0; i < 8; i++) { const a = f.seed + (i / 8) * TAU, r = i % 2 ? w : L; ctx.lineTo(f.x + Math.cos(a) * r, f.y + Math.sin(a) * r); }
        ctx.closePath(); ctx.fill(); break;
      }
      case 'muzzle': {
        ctx.globalCompositeOperation = 'lighter'; ctx.translate(f.x, f.y); ctx.rotate(f.angle); ctx.globalAlpha = 1 - k;
        drawGlow(ctx, f.size * 0.6, 0, f.size * 1.1, f.color);
        ctx.fillStyle = shade(f.color, 0.6); ctx.beginPath(); ctx.moveTo(f.size * (1.6 + e), 0); ctx.lineTo(f.size * 0.2, -f.size * 0.32); ctx.lineTo(0, 0); ctx.lineTo(f.size * 0.2, f.size * 0.32); ctx.closePath(); ctx.fill();
        break;
      }
      case 'burst': drawBurst(ctx, f, low, rich); break;
      case 'ring':
        ctx.globalCompositeOperation = 'lighter';
        ring(ctx, f.x, f.y, f.size * e, f.size * 0.09 * (1 - k), f.color, (1 - k) * 0.9);
        ring(ctx, f.x, f.y, f.size * e * 0.94, f.size * 0.03 * (1 - k), '#ffffff', (1 - k) * 0.7); break;
      case 'impact': {
        // bruciatura che si spegne + onda a terra
        ctx.globalAlpha = (1 - k) * 0.6; const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.size);
        g.addColorStop(0, rgba(shade(f.color, 0.3), 0.9)); g.addColorStop(0.5, rgba(shade(f.color, -0.5), 0.7)); g.addColorStop(1, 'rgba(10,4,0,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(f.x, f.y, f.size, 0, TAU); ctx.fill();
        ctx.globalCompositeOperation = 'lighter'; if (k < 0.35) { ctx.globalAlpha = 1 - k / 0.35; drawGlow(ctx, f.x, f.y, f.size * (0.9 + 0.6 * e), f.color); }
        ring(ctx, f.x, f.y, f.size * (0.3 + 1.1 * e), f.size * 0.24 * (1 - k), f.color, 1 - k);
        sparks(ctx, f, low ? 6 : 14, f.size * 1.5, f.size * 0.3, 2.6, shade(f.color, 0.4)); break;
      }
      case 'block':
        // lampo ad arco sulla corazza che para il colpo
        ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round'; ctx.strokeStyle = f.color; ctx.globalAlpha = 1 - k; ctx.lineWidth = 5 * (1 - k) + 1;
        ctx.beginPath(); ctx.arc(f.x, f.y, f.size * (1 + 0.15 * e), f.angle - 0.8, f.angle + 0.8); ctx.stroke(); break;
      case 'warp': drawWarp(ctx, f, low); break;
      case 'bossdeath': drawBossDeath(ctx, f, low, drawBody); break;
    }
    ctx.restore();
  }
}
