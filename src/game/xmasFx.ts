// ---------------------------------------------------------------------------
// Proiettili dei boss di Natale: comportamenti speciali (boomerang, crescita,
// sospensione, serpentina, frammenti) e disegni fatti a mano (palle di neve,
// ghiaccioli, bastoncini di zucchero, regali, renne...).
// ---------------------------------------------------------------------------
import type { GameState, Projectile, ProjShape } from './types';
import { newId } from './engine';

const TAU = Math.PI * 2;

/** Proiettile nemico con forma ed effetti (usato dalle mosse dei boss di Natale). */
export function xmasBullet(
  state: GameState, x: number, y: number, a: number, speed: number, damage: number, color: string,
  shape: ProjShape, opts: { radius?: number; life?: number; fx?: Omit<NonNullable<Projectile['fx']>, 't'>; trail?: boolean } = {},
): Projectile {
  const life = opts.life ?? 4;
  const p: Projectile = {
    id: newId(), pos: { x, y }, vel: { x: Math.cos(a) * speed, y: Math.sin(a) * speed },
    radius: opts.radius ?? 8, hp: 1, maxHp: 1, damage, fromPlayer: false, lifetime: life, maxLifetime: life,
    type: 'boss_bolt', color, shape, fx: { t: 0, ...(opts.fx || {}) },
  };
  if (opts.trail) p.trail = [];
  state.projectiles.push(p);
  return p;
}

/** Aggiorna gli effetti di un proiettile (chiamata dal motore prima del movimento). */
export function updateXmasProjectile(state: GameState, p: Projectile, dt: number): void {
  const fx = p.fx;
  if (!fx) return;
  fx.t += dt;
  // sospeso: resta fermo (si "materializza"), poi parte
  if (fx.hold !== undefined) {
    if (fx.t < fx.hold && fx.drag) {
      // si sparge rallentando (come giocattoli rovesciati da un sacco), poi parte
    } else if (fx.t < fx.hold) {
      const a = fx.holdAim ? Math.atan2(state.player.pos.y - p.pos.y, state.player.pos.x - p.pos.x) : (fx.holdAngle ?? 0);
      p.vel.x = Math.cos(a) * 0.01; p.vel.y = Math.sin(a) * 0.01; // fermo ma orientato
      return;
    }
    if (fx.t >= fx.hold && fx.holdSpeed) {
      const a = fx.holdAim ? Math.atan2(state.player.pos.y - p.pos.y, state.player.pos.x - p.pos.x) : (fx.holdAngle ?? 0);
      p.vel.x = Math.cos(a) * fx.holdSpeed; p.vel.y = Math.sin(a) * fx.holdSpeed;
      fx.holdSpeed = 0; fx.drag = 0;
    }
  }
  if (fx.drag) { const k = Math.max(0, 1 - fx.drag * dt); p.vel.x *= k; p.vel.y *= k; }
  if (fx.grow && (!fx.growMax || p.radius < fx.growMax)) p.radius = Math.min(fx.growMax ?? 999, p.radius + fx.grow * dt);
  if (fx.waveAmp) {
    if (fx.baseAngle === undefined) fx.baseAngle = Math.atan2(p.vel.y, p.vel.x);
    const s = Math.hypot(p.vel.x, p.vel.y);
    const a = fx.baseAngle + Math.sin(fx.t * (fx.waveFreq ?? 6)) * fx.waveAmp;
    p.vel.x = Math.cos(a) * s; p.vel.y = Math.sin(a) * s;
  }
  if (fx.turnAt !== undefined && fx.t > fx.turnAt) {
    // boomerang: torna a casa (dal boss che l'ha lanciato, se e' ancora vivo)
    const home = fx.homeId ? state.enemies.find(e => e.id === fx.homeId) : undefined;
    const hx = home ? home.pos.x : fx.homeX ?? p.pos.x, hy = home ? home.pos.y : fx.homeY ?? p.pos.y;
    const want = Math.atan2(hy - p.pos.y, hx - p.pos.x);
    const cur = Math.atan2(p.vel.y, p.vel.x);
    const diff = Math.atan2(Math.sin(want - cur), Math.cos(want - cur));
    const s = Math.min(fx.speed ?? 400, Math.hypot(p.vel.x, p.vel.y) + 500 * dt);
    const na = cur + Math.max(-5 * dt, Math.min(5 * dt, diff));
    p.vel.x = Math.cos(na) * s; p.vel.y = Math.sin(na) * s;
    if (Math.hypot(hx - p.pos.x, hy - p.pos.y) < 40 && fx.t > fx.turnAt + 0.3) p.lifetime = 0;
  }
  // alla scadenza si rompe in frammenti
  if (fx.split && p.lifetime <= dt && p.lifetime > 0) {
    const sp = fx.split; const off = Math.random() * TAU;
    for (let i = 0; i < sp.count; i++) {
      xmasBullet(state, p.pos.x, p.pos.y, off + (i / sp.count) * TAU, sp.speed, sp.damage, sp.color, sp.shape ?? 'shard', { radius: 6, life: 2.2, fx: { spin: 6, drag: sp.drag } });
    }
    fx.split = undefined;
  }
}

function star(ctx: CanvasRenderingContext2D, r: number, points: number, inner: number) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) { const a = (i / (points * 2)) * TAU - Math.PI / 2; const rr = i % 2 ? r * inner : r; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  ctx.closePath();
}

/** Disegna un proiettile con forma speciale. Restituisce false se non e' una forma di Natale. */
export function drawXmasProjectile(ctx: CanvasRenderingContext2D, p: Projectile, time: number): boolean {
  if (!p.shape) return false;
  const r = p.radius; const fx = p.fx;
  const t = fx?.t ?? 0;
  const dir = Math.atan2(p.vel.y, p.vel.x);
  const spin = (fx?.spin ?? 0) * t;
  // comparsa: durante la sospensione il proiettile si "materializza"
  const appear = fx?.hold && !fx.drag ? Math.min(1, t / Math.min(0.35, fx.hold)) : 1;
  ctx.save();
  ctx.translate(p.pos.x, p.pos.y);
  ctx.globalAlpha = 0.35 + 0.65 * appear;
  if (appear < 1) ctx.scale(0.4 + 0.6 * appear, 0.4 + 0.6 * appear);
  switch (p.shape) {
    case 'snowball': {
      ctx.rotate(spin);
      const g = ctx.createRadialGradient(-r * 0.35, -r * 0.35, r * 0.1, 0, 0, r);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.7, '#dff3ff'); g.addColorStop(1, '#8fc4e8');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(140,190,230,0.55)';
      for (let k = 0; k < 4; k++) { const a = k * 1.7; ctx.beginPath(); ctx.arc(Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5, r * 0.12, 0, TAU); ctx.fill(); }
      break;
    }
    case 'icicle': case 'shard': {
      ctx.rotate(p.shape === 'shard' ? spin + dir : dir);
      const L = p.shape === 'shard' ? r * 1.6 : r * 2.6, W = p.shape === 'shard' ? r * 0.7 : r * 0.75;
      ctx.shadowColor = p.color; ctx.shadowBlur = 10;
      const g = ctx.createLinearGradient(-L, 0, L, 0); g.addColorStop(0, 'rgba(190,240,255,0.5)'); g.addColorStop(1, '#ffffff');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(L, 0); ctx.lineTo(-L * 0.6, -W); ctx.lineTo(-L, 0); ctx.lineTo(-L * 0.6, W); ctx.closePath(); ctx.fill();
      ctx.shadowBlur = 0; ctx.strokeStyle = p.color; ctx.lineWidth = 1.5; ctx.stroke();
      break;
    }
    case 'snowflake': {
      ctx.rotate(spin + time * 2);
      ctx.strokeStyle = '#ffffff'; ctx.shadowColor = p.color; ctx.shadowBlur = 8; ctx.lineWidth = Math.max(1.5, r * 0.22); ctx.lineCap = 'round';
      for (let k = 0; k < 6; k++) {
        ctx.save(); ctx.rotate((k / 6) * TAU);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(r, 0); ctx.moveTo(r * 0.55, 0); ctx.lineTo(r * 0.8, -r * 0.25); ctx.moveTo(r * 0.55, 0); ctx.lineTo(r * 0.8, r * 0.25); ctx.stroke();
        ctx.restore();
      }
      break;
    }
    case 'cork': {
      // tappo/pallottola del fucile giocattolo
      ctx.rotate(dir);
      ctx.fillStyle = '#c98b4a'; ctx.beginPath(); ctx.ellipse(0, 0, r * 1.3, r * 0.75, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffd76b'; ctx.beginPath(); ctx.ellipse(r * 0.7, 0, r * 0.5, r * 0.6, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(80,40,10,0.6)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-r * 0.5, -r * 0.6); ctx.lineTo(-r * 0.5, r * 0.6); ctx.stroke();
      break;
    }
    case 'nut': {
      ctx.rotate(spin);
      ctx.fillStyle = '#8a5a2b'; ctx.beginPath(); ctx.moveTo(0, -r); ctx.quadraticCurveTo(r, -r * 0.2, 0, r); ctx.quadraticCurveTo(-r, -r * 0.2, 0, -r); ctx.fill();
      ctx.strokeStyle = '#d9a066'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(0, -r * 0.8); ctx.lineTo(0, r * 0.8); ctx.stroke();
      break;
    }
    case 'ribbon': {
      // fiocco che gira
      ctx.rotate(spin);
      ctx.fillStyle = p.color; ctx.shadowColor = p.color; ctx.shadowBlur = 8;
      ctx.beginPath(); ctx.ellipse(-r * 0.65, 0, r * 0.75, r * 0.45, 0.35, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(r * 0.65, 0, r * 0.75, r * 0.45, -0.35, 0, TAU); ctx.fill();
      ctx.shadowBlur = 0; ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(0, 0, r * 0.3, 0, TAU); ctx.fill();
      break;
    }
    case 'bulb': {
      // lampadina che lampeggia cambiando colore
      const hues = ['#ff3b3b', '#3dff7a', '#ffd23d', '#4dabff', '#ff6bd6'];
      let seed = 0; for (let i = 0; i < p.id.length; i++) seed = (seed * 31 + p.id.charCodeAt(i)) % 997;
      const col = hues[(Math.floor(time * 5) + seed) % hues.length];
      ctx.rotate(dir + Math.PI / 2);
      ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = col; ctx.globalAlpha *= 0.35; ctx.beginPath(); ctx.arc(0, 0, r * 2, 0, TAU); ctx.fill();
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 0.35 + 0.65 * appear;
      ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(0, r * 0.15, r * 0.75, r, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#3a4a3a'; ctx.fillRect(-r * 0.4, -r * 1.25, r * 0.8, r * 0.45);
      ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.beginPath(); ctx.arc(-r * 0.25, 0, r * 0.2, 0, TAU); ctx.fill();
      break;
    }
    case 'ornament': {
      ctx.rotate(spin * 0.3);
      const g = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, p.color); g.addColorStop(1, '#2a0a14');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffd76b'; ctx.fillRect(-r * 0.3, -r * 1.2, r * 0.6, r * 0.35);
      ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.3, 0, 0, TAU); ctx.stroke();
      break;
    }
    case 'gift': {
      ctx.rotate(spin);
      const s = r * 1.5;
      ctx.fillStyle = p.color; ctx.fillRect(-s / 2, -s / 2, s, s);
      ctx.fillStyle = '#ffe9a0'; ctx.fillRect(-s * 0.09, -s / 2, s * 0.18, s); ctx.fillRect(-s / 2, -s * 0.09, s, s * 0.18);
      ctx.beginPath(); ctx.ellipse(-s * 0.16, -s / 2, s * 0.18, s * 0.11, -0.5, 0, TAU); ctx.ellipse(s * 0.16, -s / 2, s * 0.18, s * 0.11, 0.5, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1; ctx.strokeRect(-s / 2, -s / 2, s, s);
      break;
    }
    case 'candycane': {
      ctx.rotate(spin);
      ctx.lineCap = 'round'; ctx.lineWidth = r * 0.55;
      const path = () => { ctx.beginPath(); ctx.moveTo(0, r * 1.3); ctx.lineTo(0, -r * 0.4); ctx.arc(r * 0.5, -r * 0.4, r * 0.5, Math.PI, 0); };
      ctx.shadowColor = '#ff2d3d'; ctx.shadowBlur = 8; ctx.strokeStyle = '#ffffff'; path(); ctx.stroke();
      ctx.shadowBlur = 0; ctx.strokeStyle = '#ff2d3d'; ctx.setLineDash([r * 0.35, r * 0.35]); path(); ctx.stroke(); ctx.setLineDash([]);
      break;
    }
    case 'coal': {
      ctx.rotate(spin);
      ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = '#ff6a1f'; ctx.globalAlpha *= 0.4; ctx.beginPath(); ctx.arc(0, 0, r * 1.7, 0, TAU); ctx.fill();
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      ctx.fillStyle = '#1e1a1a'; ctx.beginPath();
      for (let k = 0; k < 7; k++) { const a = (k / 7) * TAU; const rr = r * (0.8 + 0.2 * Math.sin(k * 2.3)); ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#ff8a3d'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-r * 0.4, -r * 0.2); ctx.lineTo(r * 0.1, r * 0.1); ctx.lineTo(r * 0.35, -r * 0.3); ctx.stroke();
      break;
    }
    case 'reindeer': {
      // renna stilizzata vista dall'alto che corre (testa avanti, corna, naso rosso)
      ctx.rotate(dir);
      const bob = Math.sin(time * 22) * r * 0.08;
      ctx.fillStyle = '#7a4a26'; ctx.beginPath(); ctx.ellipse(-r * 0.3, bob, r * 0.95, r * 0.5, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#9a6236'; ctx.beginPath(); ctx.ellipse(r * 0.65, 0, r * 0.42, r * 0.34, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#e8d2a6'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(r * 0.55, s * r * 0.2); ctx.lineTo(r * 0.3, s * r * 0.75); ctx.lineTo(r * 0.05, s * r * 0.85); ctx.moveTo(r * 0.38, s * r * 0.55); ctx.lineTo(r * 0.6, s * r * 0.8); ctx.stroke(); }
      ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = '#ff2020'; ctx.shadowColor = '#ff2020'; ctx.shadowBlur = 14;
      ctx.beginPath(); ctx.arc(r * 1.05, 0, r * 0.16 * (1 + 0.25 * Math.sin(time * 12)), 0, TAU); ctx.fill();
      break;
    }
  }
  ctx.restore();
  return true;
}

/** Piccolo aiuto per disegnare una stella (usato anche dalle zone dei boss). */
export function drawStar(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  ctx.save(); ctx.translate(x, y); ctx.fillStyle = color; star(ctx, r, 5, 0.45); ctx.fill(); ctx.restore();
}
