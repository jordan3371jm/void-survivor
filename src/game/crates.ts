// ---------------------------------------------------------------------------
// Contenitori da rompere sparsi nel mondo (come le fonti di luce dei giochi "survivor"):
// pacchi regalo nell'evento di Natale, capsule di rifornimenti altrove. Si rompono
// passandoci sopra o colpendoli con i proiettili e lasciano un oggetto: monete,
// sacchetto di monete, cuore, magnete, bomba (spazza via i nemici sullo schermo)
// o stasi (nemici normali bloccati e innocui per qualche secondo).
// ---------------------------------------------------------------------------
import type { Crate, GameState, Pickup } from './types';
import { spawnPickup } from './progression';
import { giftBox, plate } from './matterFx';
import { stageImage } from './stage';

let cid = 0;
const MAX_CRATES = 3;
const CRATE_R = 24;

function addParticles(state: GameState, x: number, y: number, color: string, n: number): void {
  if (state.particles.length > (state.lowFx ? 220 : 600)) return;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, sp = 80 + Math.random() * 220;
    state.particles.push({ pos: { x, y }, vel: { x: Math.cos(a) * sp, y: Math.sin(a) * sp }, life: 0.3 + Math.random() * 0.5, maxLife: 0.8, color, size: 2 + Math.random() * 4, type: 'explosion' });
  }
}

/** Cosa c'e' dentro: piu' cuori se si e' feriti. */
function rollDrop(state: GameState): Pickup['type'] {
  const p = state.player;
  const hurt = p.hp < p.maxHp * 0.7;
  const table: [Pickup['type'], number][] = [['coin', 30], ['coinbag', 10], ['heart', hurt ? 24 : 6], ['magnet', 12], ['bomb', 11], ['freeze', 11]];
  let r = Math.random() * table.reduce((s, t) => s + t[1], 0);
  for (const [t, w] of table) { if (r < w) return t; r -= w; }
  return 'coin';
}

function breakCrate(state: GameState, c: Crate, onSfx: (t: string) => void): void {
  const type = rollDrop(state);
  const before = state.pickups?.length || 0;
  spawnPickup(state, c.pos, type);
  const it = state.pickups && state.pickups.length > before ? state.pickups[state.pickups.length - 1] : null;
  if (it && (type === 'coin' || type === 'coinbag')) {
    const w = Math.max(0, state.wave - 1);
    it.value = Math.round((type === 'coin' ? 8 + Math.random() * 8 : 45 + Math.random() * 45) * (1 + w * 0.06));
  }
  addParticles(state, c.pos.x, c.pos.y, c.kind === 'gift' ? '#ffd166' : '#5ef2dc', 14);
  addParticles(state, c.pos.x, c.pos.y, c.kind === 'gift' ? '#ff4d6d' : '#c7d2fe', 8);
  onSfx('explosion');
}

/** Comparsa, rottura e pulizia dei contenitori (ogni frame, tempo di gioco). */
export function updateCrates(state: GameState, dt: number, onSfx: (t: string) => void): void {
  if (state.gameMode === 'boss_rush') return; // senza nemici normali renderebbero la Boss Rush troppo facile
  if (!state.crates) state.crates = [];
  const list = state.crates;
  const p = state.player;
  if (state.crateTimer === undefined) state.crateTimer = 9;
  state.crateTimer -= dt;
  if (state.crateTimer <= 0) {
    state.crateTimer = 13 + Math.random() * 9;
    if (list.length < MAX_CRATES) {
      const a = Math.random() * Math.PI * 2, d = 480 + Math.random() * 380;
      const maxHp = 25 + state.wave * 4;
      list.push({ id: `c${cid++}`, kind: state.gameMode === 'christmas' ? 'gift' : 'capsule', pos: { x: p.pos.x + Math.cos(a) * d, y: p.pos.y + Math.sin(a) * d }, hp: maxHp, maxHp, t: 0, hit: 0 });
    }
  }
  for (let i = list.length - 1; i >= 0; i--) {
    const c = list[i];
    c.t += dt; c.hit = Math.max(0, c.hit - dt);
    const dx = p.pos.x - c.pos.x, dy = p.pos.y - c.pos.y;
    const d = Math.hypot(dx, dy);
    if (d > 2200) { list.splice(i, 1); continue; } // rimasto troppo indietro
    let broken = d < p.radius + CRATE_R; // ci si passa sopra
    if (!broken) {
      for (const pr of state.projectiles) {
        if (!pr.fromPlayer) continue;
        if (Math.abs(pr.pos.x - c.pos.x) > CRATE_R + pr.radius || Math.abs(pr.pos.y - c.pos.y) > CRATE_R + pr.radius) continue;
        if (Math.hypot(pr.pos.x - c.pos.x, pr.pos.y - c.pos.y) > CRATE_R + pr.radius) continue;
        if (pr.hitIds && pr.hitIds.includes(c.id)) continue;
        (pr.hitIds ||= []).push(c.id);
        c.hp -= Math.max(1, pr.damage || 1); c.hit = 0.12;
        if (c.hp <= 0) { broken = true; break; }
      }
    }
    if (broken) { list.splice(i, 1); breakCrate(state, c, onSfx); }
  }
}

/** Disegno dei contenitori (coordinate del mondo): ombra, bagliore, oscillazione, lampo quando colpiti. */
export function drawCrates(ctx: CanvasRenderingContext2D, state: GameState): void {
  const list = state.crates;
  if (!list || !list.length) return;
  for (const c of list) {
    const im = stageImage(c.kind === 'gift' ? 'container_gift' : 'container_capsule');
    const bob = Math.sin(state.time * 3 + c.pos.x * 0.01) * 3;
    const shake = c.hit > 0 ? Math.sin(state.time * 80) * 3 : 0;
    const x = c.pos.x + shake, y = c.pos.y + bob;
    ctx.save();
    ctx.fillStyle = 'rgba(8, 10, 30, 0.35)';
    ctx.beginPath(); ctx.ellipse(c.pos.x + 4, c.pos.y + 22, 22, 7, 0, 0, Math.PI * 2); ctx.fill();
    // bagliore che pulsa: si vede che si puo' rompere
    ctx.globalCompositeOperation = 'lighter';
    const pulse = 0.6 + 0.4 * Math.sin(state.time * 4 + c.pos.y * 0.01);
    const col = c.kind === 'gift' ? '255, 200, 110' : '90, 230, 255';
    const g = ctx.createRadialGradient(x, y, 4, x, y, 46);
    g.addColorStop(0, `rgba(${col}, ${0.35 * pulse})`); g.addColorStop(1, `rgba(${col}, 0)`);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 46, 0, Math.PI * 2); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    if (im) ctx.drawImage(im, x - 27, y - 30, 54, 54);
    else if (c.kind === 'gift') { ctx.save(); ctx.translate(x, y - 2); giftBox(ctx, 38, '#e11d48'); ctx.restore(); } // immagine non ancora arrivata: un pacco vero, non un quadrato
    else { const m = ctx.createLinearGradient(x - 20, y - 20, x + 20, y + 20); m.addColorStop(0, '#dbe4f3'); m.addColorStop(0.5, '#7f8ca6'); m.addColorStop(1, '#3a4358'); ctx.fillStyle = m; plate(ctx, x - 20, y - 20, 40, 36, 6); ctx.fill(); ctx.strokeStyle = '#5ee7ff'; ctx.lineWidth = 2; ctx.stroke(); }
    if (c.hit > 0) {
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = c.hit / 0.12 * 0.7;
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x, y - 3, 24, 0, Math.PI * 2); ctx.fill();
    }
    // scintilla che gira attorno
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.9;
    const sa = state.time * 2.2 + c.pos.x;
    const sx = x + Math.cos(sa) * 26, sy = y - 4 + Math.sin(sa) * 14;
    ctx.fillStyle = '#ffffff'; ctx.beginPath();
    ctx.moveTo(sx, sy - 5); ctx.lineTo(sx + 1.4, sy - 1.4); ctx.lineTo(sx + 5, sy); ctx.lineTo(sx + 1.4, sy + 1.4);
    ctx.lineTo(sx, sy + 5); ctx.lineTo(sx - 1.4, sy + 1.4); ctx.lineTo(sx - 5, sy); ctx.lineTo(sx - 1.4, sy - 1.4); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
}
