// Aspetto delle armi attive (versione base) e dei proiettili nemici. Le armi evolute aggiungono i loro
// effetti sopra a questi (evoFx.ts). Qui si disegna soltanto: danni e aree restano nel motore.
import type { Drone, GameState, GravityWave, NebulaPool, Projectile, StormHitbox, Vector2 } from './types';
import { boltPath, drawGlow, noise, rgba, shade } from './glow';
import { drawTurretShot } from './gadgets';

const TAU = Math.PI * 2;
type Ctx = CanvasRenderingContext2D;

/** Seme stabile di un oggetto, ricavato dal suo id ('e123'). */
const seedOf = (id: string): number => (parseInt(id.slice(1), 10) || id.length) % 9973;

function poly(ctx: Ctx, pts: number[]): void {
  ctx.beginPath(); ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
}

/** Raggio corto e affusolato, puntato lungo l'asse x. */
function capsule(ctx: Ctx, len: number, w: number, color: string): void {
  ctx.lineCap = 'round';
  ctx.strokeStyle = rgba(color, 0.35); ctx.lineWidth = w * 2.4; ctx.beginPath(); ctx.moveTo(-len, 0); ctx.lineTo(len * 0.5, 0); ctx.stroke();
  ctx.strokeStyle = color; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(-len, 0); ctx.lineTo(len * 0.7, 0); ctx.stroke();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = w * 0.42; ctx.beginPath(); ctx.moveTo(-len * 0.6, 0); ctx.lineTo(len * 0.7, 0); ctx.stroke();
}

function rock(ctx: Ctx, r: number, seed: number, color: string): void {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, q = r * (0.78 + 0.32 * noise(seed, i)); ctx.lineTo(Math.cos(a) * q, Math.sin(a) * q); }
  ctx.closePath(); ctx.fillStyle = shade(color, -0.45); ctx.fill();
  ctx.strokeStyle = shade(color, 0.25); ctx.lineWidth = Math.max(1, r * 0.12); ctx.stroke();
  ctx.fillStyle = shade(color, -0.1); ctx.beginPath(); ctx.arc(-r * 0.22, -r * 0.25, r * 0.42, 0, TAU); ctx.fill();
  ctx.fillStyle = shade(color, -0.7); ctx.beginPath(); ctx.arc(r * 0.3, r * 0.2, r * 0.2, 0, TAU); ctx.fill();
}

/** Disegna un proiettile base. Ritorna true (ogni tipo ha un aspetto, anche i meno usati). */
export function drawBaseProjectile(ctx: Ctx, proj: Projectile, state: GameState): boolean {
  const { x, y } = proj.pos, r = proj.radius, time = state.time, c = proj.color, seed = seedOf(proj.id);
  const rot = Math.atan2(proj.vel.y, proj.vel.x);
  ctx.save();
  switch (proj.type) {
    case 'photon_shot': // sfera di plasma con stella a quattro punte
      ctx.globalCompositeOperation = 'lighter'; drawGlow(ctx, x, y, r * 2.5, c);
      ctx.translate(x, y); ctx.rotate(time * 5 + seed); ctx.fillStyle = shade(c, 0.6);
      poly(ctx, [r * 1.9, 0, r * 0.26, r * 0.26, 0, r * 1.9, -r * 0.26, r * 0.26, -r * 1.9, 0, -r * 0.26, -r * 0.26, 0, -r * 1.9, r * 0.26, -r * 0.26]); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(0, 0, r * 0.42, 0, TAU); ctx.fill();
      break;
    case 'turret_shot': drawTurretShot(ctx, x, y, rot, r, c); break;
    case 'sniper_shot': drawTurretShot(ctx, x, y, rot, r * 1.7, c); break;
    case 'ion_shot': { // globo elettrico avvolto da piccole scariche
      ctx.globalCompositeOperation = 'lighter'; drawGlow(ctx, x, y, r * 2.3, shade(c, 0.2));
      ctx.lineCap = 'round'; const f = Math.floor(time * 18) + seed;
      for (let i = 0; i < 3; i++) {
        const a = noise(f, i) * TAU, b = a + 1.6 + noise(f, i + 5), R = r * 1.55;
        boltPath(ctx, x + Math.cos(a) * R, y + Math.sin(a) * R, x + Math.cos(b) * R, y + Math.sin(b) * R, r * 0.8, f + i, 5);
        ctx.strokeStyle = i ? '#cfe4ff' : '#ffffff'; ctx.lineWidth = 1.7; ctx.stroke();
      }
      ctx.strokeStyle = rgba(shade(c, 0.5), 0.8); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, y, r * 0.95, 0, TAU); ctx.stroke();
      break;
    }
    case 'homing_laser_beam': // dardo di luce che curva verso il bersaglio
      ctx.globalCompositeOperation = 'lighter'; ctx.translate(x, y); ctx.rotate(rot);
      drawGlow(ctx, r, 0, r * 2.6, c); capsule(ctx, r * 2.8, r * 0.95, c);
      ctx.fillStyle = shade(c, 0.5); poly(ctx, [-r * 1.2, 0, -r * 3, -r * 1.3, -r * 2.2, 0, -r * 3, r * 1.3]); ctx.globalAlpha = 0.7; ctx.fill();
      break;
    case 'kinetic_dart': // freccetta di metallo con scia d'aria incandescente
      ctx.translate(x, y); ctx.rotate(rot); ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = rgba(c, 0.4); poly(ctx, [r, 0, -r * 7, -r * 0.55, -r * 7, r * 0.55]); ctx.fill();
      ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = shade(c, -0.55); poly(ctx, [-r * 1.4, -r * 1.1, -r * 0.4, 0, -r * 1.4, r * 1.1, -r * 2.4, 0]); ctx.fill();
      ctx.fillStyle = shade(c, 0.35); poly(ctx, [r * 2.6, 0, -r * 0.6, -r * 0.7, -r * 1.6, 0, -r * 0.6, r * 0.7]); ctx.fill();
      ctx.fillStyle = '#ffffff'; poly(ctx, [r * 2.6, 0, 0, -r * 0.3, 0, r * 0.1]); ctx.fill();
      break;
    case 'cryo_beam': { // cristallo di ghiaccio che gira in una nuvola di brina
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.8; drawGlow(ctx, x, y, r * 2, c, false);
      ctx.globalAlpha = 0.35; for (const p of proj.trail || []) drawGlow(ctx, p.x + (noise(seed, p.x) - 0.5) * r, p.y + (noise(seed, p.y) - 0.5) * r, r * 0.8, c, false);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.translate(x, y); ctx.rotate(time * 3 + seed);
      for (let i = 0; i < 6; i++) { ctx.rotate(TAU / 6); ctx.fillStyle = i % 2 ? '#d9fbff' : shade(c, 0.35); poly(ctx, [0, 0, r * 0.3, r * 0.55, 0, r * 1.25, -r * 0.3, r * 0.55]); ctx.fill(); }
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(0, 0, r * 0.28, 0, TAU); ctx.fill();
      break;
    }
    case 'asteroid_frag': // roccia vera con brace dietro
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.6; drawGlow(ctx, x - Math.cos(rot) * r * 0.9, y - Math.sin(rot) * r * 0.9, r * 1.9, '#ff8a3d', false);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.translate(x, y); ctx.rotate(time * 6 + seed); rock(ctx, r * 1.15, seed, '#b98a5a');
      break;
    case 'meteor_proj': { // meteora infuocata; a terra il segno di dove cadra'
      const r = Math.min(proj.radius, 40); // con tanti poteri cresceva fino a coprire mezzo schermo
      const left = Math.max(0, proj.lifetime - 0.5), ty = y + proj.vel.y * left, k = 1 - Math.min(1, left);
      ctx.globalAlpha = 0.25 + 0.5 * k; ctx.strokeStyle = c; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.ellipse(x, ty, (proj.aoeRadius || 60) * (1.5 - 0.5 * k), (proj.aoeRadius || 60) * (1.5 - 0.5 * k) * 0.7, 0, 0, TAU); ctx.stroke();
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 3; i++) {
        const w = r * (1.15 - i * 0.28), L = r * (8 - i * 1.8), wob = Math.sin(time * 30 + i * 2) * r * 0.35;
        const g = ctx.createLinearGradient(x, y - L, x, y); g.addColorStop(0, rgba(c, 0)); g.addColorStop(1, i === 0 ? rgba('#ff4a14', 0.6) : i === 1 ? rgba('#ff9a2e', 0.75) : 'rgba(255,240,190,0.9)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x - w, y); ctx.quadraticCurveTo(x - w * 0.8 + wob, y - L * 0.5, x + wob, y - L); ctx.quadraticCurveTo(x + w * 0.8 + wob, y - L * 0.5, x + w, y); ctx.arc(x, y, w, 0, Math.PI); ctx.closePath(); ctx.fill();
      }
      drawGlow(ctx, x, y, r * 2.2, '#ff7a1a'); ctx.globalCompositeOperation = 'source-over'; ctx.translate(x, y); ctx.rotate(time * 5); rock(ctx, r * 0.95, seed, '#9a4a22');
      ctx.strokeStyle = '#ffd27a'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(-r * 0.5, -r * 0.2); ctx.lineTo(0, r * 0.1); ctx.lineTo(r * 0.2, r * 0.6); ctx.moveTo(0, r * 0.1); ctx.lineTo(r * 0.5, -r * 0.3); ctx.stroke();
      break;
    }
    case 'boomerang_proj': { // lama a V che ruota lasciando due archi di luce
      const q = r * 1.5; ctx.translate(x, y); ctx.rotate(time * 16);
      ctx.globalCompositeOperation = 'lighter'; drawGlow(ctx, 0, 0, q * 1.5, c, false); ctx.lineCap = 'round';
      for (const s of [0, Math.PI]) { ctx.strokeStyle = rgba(shade(c, 0.4), 0.55); ctx.lineWidth = q * 0.22; ctx.beginPath(); ctx.arc(0, 0, q, s - 1.1, s); ctx.stroke(); }
      ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = shade(c, -0.35);
      poly(ctx, [q, q * 0.25, 0, -q * 0.55, -q, q * 0.25, -q * 0.7, q * 0.3, 0, -q * 0.12, q * 0.7, q * 0.3]); ctx.fill();
      ctx.strokeStyle = '#f2f5ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(q, q * 0.25); ctx.lineTo(0, -q * 0.55); ctx.lineTo(-q, q * 0.25); ctx.stroke();
      break;
    }
    case 'quantum_bounce_proj': { // cristallo con le sue copie sfasate; i puntini sono i rimbalzi rimasti
      ctx.globalCompositeOperation = 'lighter'; const tr = proj.trail || [];
      const gem = (k: number) => { poly(ctx, [r * 1.6 * k, 0, 0, -r * k, -r * 1.6 * k, 0, 0, r * k]); };
      for (let i = 1; i < tr.length; i += 3) { ctx.save(); ctx.translate(tr[i].x, tr[i].y); ctx.rotate(rot); ctx.globalAlpha = 0.12 + 0.3 * i / tr.length; ctx.strokeStyle = c; ctx.lineWidth = 2; gem(0.9); ctx.stroke(); ctx.restore(); }
      drawGlow(ctx, x, y, r * 2.2, c, false); ctx.translate(x, y); ctx.rotate(rot);
      ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = c; gem(1); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,0.75)'; poly(ctx, [r * 1.6, 0, 0, -r, -r * 0.3, 0]); ctx.fill();
      ctx.fillStyle = '#ffffff'; for (let i = 0; i < (proj.bouncesLeft || 0); i++) { const a = time * 7 + i / 5 * TAU; ctx.beginPath(); ctx.arc(Math.cos(a) * r * 1.9, Math.sin(a) * r * 1.9, 1.8, 0, TAU); ctx.fill(); }
      break;
    }
    case 'lightning_bolt': { // saetta che scende dal cielo, con un ramo laterale
      // tocca terra subito, insieme al danno (prima scendeva piano e arrivava un terzo di secondo dopo), poi si spegne sfumando
      const y = boltGround(proj), f = Math.floor(time * 14) + seed, top = y - 340; ctx.globalAlpha = Math.min(1, proj.lifetime / (proj.maxLifetime * 0.6));
      ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      boltPath(ctx, x + 30, top, x, y, 34, f, 9); ctx.strokeStyle = rgba(c, 0.35); ctx.lineWidth = 11; ctx.stroke(); ctx.strokeStyle = c; ctx.lineWidth = 4; ctx.stroke(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.8; ctx.stroke();
      boltPath(ctx, x + 14, y - 170, x + 60 * (noise(f, 9) - 0.5) * 2, y - 60, 16, f + 3, 5); ctx.strokeStyle = rgba(shade(c, 0.5), 0.8); ctx.lineWidth = 1.6; ctx.stroke();
      drawGlow(ctx, x, y, 26, c);
      break;
    }
    case 'probe_laser_red': case 'probe_laser_blue':
      ctx.globalCompositeOperation = 'lighter'; ctx.translate(x, y); ctx.rotate(rot); capsule(ctx, r * 2.4, r * 0.8, c);
      break;
    case 'enemy_bullet': { // colpo dei nemici: goccia rovente con bordo scuro, sempre leggibile
      const p = 1 + 0.12 * Math.sin(time * 22 + seed);
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.85; drawGlow(ctx, x, y, r * 2.7 * p, c, false);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.translate(x, y); ctx.rotate(rot);
      ctx.fillStyle = shade(c, -0.7); poly(ctx, [r * 1.35, 0, 0, -r * 1.25, -r * 2.8, 0, 0, r * 1.25]); ctx.fill();
      ctx.fillStyle = c; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill(); ctx.fillStyle = '#fff2d8'; ctx.beginPath(); ctx.arc(r * 0.15, 0, r * 0.5, 0, TAU); ctx.fill();
      break;
    }
    case 'boss_bolt': { // globo dei boss: nucleo acceso, bordo scuro e un anello che pulsa
      const p = 0.5 + 0.5 * Math.sin(time * 14 + seed);
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.8; drawGlow(ctx, x, y, r * 2.7, c, false);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = shade(c, -0.72); ctx.beginPath(); ctx.arc(x, y, r * 1.25, 0, TAU); ctx.fill();
      ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x, y, r * (0.4 + 0.12 * p), 0, TAU); ctx.fill();
      ctx.strokeStyle = rgba(shade(c, 0.4), 0.7 - 0.5 * p); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, y, r * (1.35 + 0.7 * p), 0, TAU); ctx.stroke();
      break;
    }
    default:
      ctx.globalCompositeOperation = 'lighter'; drawGlow(ctx, x, y, r * 2.2, c);
      if (proj.evolved) { ctx.strokeStyle = 'rgba(251, 191, 36, 0.75)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, r * (1.6 + Math.sin(time * 12 + x * 0.05) * 0.25), 0, TAU); ctx.stroke(); }
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x, y, r * 0.45, 0, TAU); ctx.fill();
  }
  ctx.restore();
  return true;
}

/** Droni: piccoli caccia con motore acceso e una scarica verso il nemico che stanno colpendo. */
export function drawDrones(ctx: Ctx, state: GameState): void {
  const time = state.time, hive = state.player.abilities.some(a => a.type === 'drone_swarm' && a.evolved);
  // Sciame dell'Alveare: ogni drone e' una cella d'ambra con ali che battono e pungiglione
  const bee = (d: Drone) => {
    const r = d.radius * 1.3, beat = Math.sin(time * 55 + d.angle * 3);
    ctx.save(); ctx.translate(d.pos.x, d.pos.y); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5; drawGlow(ctx, 0, 0, r * 2, '#ffb52e', false);
    ctx.rotate(d.angle); ctx.globalAlpha = 0.45; ctx.fillStyle = '#d8f2ff';
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(-r * 0.25, s * r * 1.05, r * 0.42, r * (0.75 + 0.25 * beat), s * 0.35, 0, TAU); ctx.fill(); }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.lineJoin = 'round';
    ctx.fillStyle = '#ffd98a'; poly(ctx, [-r * 0.8, -r * 0.22, -r * 1.55, 0, -r * 0.8, r * 0.22]); ctx.fill();
    ctx.beginPath(); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.closePath();
    ctx.fillStyle = '#f0a020'; ctx.fill(); ctx.strokeStyle = '#5a3208'; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.strokeStyle = '#4a2a08'; ctx.lineWidth = r * 0.24; ctx.beginPath(); ctx.moveTo(-r * 0.45, -r * 0.66); ctx.lineTo(-r * 0.45, r * 0.66); ctx.moveTo(r * 0.1, -r * 0.76); ctx.lineTo(r * 0.1, r * 0.76); ctx.stroke();
    ctx.fillStyle = '#fff4c8'; ctx.beginPath(); ctx.arc(r * 0.58, 0, r * 0.2, 0, TAU); ctx.fill();
    ctx.restore();
  };
  const hull = (d: Drone) => {
    const r = d.radius * 1.35, fl = 0.7 + 0.3 * Math.sin(time * 40 + d.angle);
    ctx.save(); ctx.translate(d.pos.x, d.pos.y);
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.55; drawGlow(ctx, 0, 0, r * 2, d.color, false); ctx.globalAlpha = 1; ctx.rotate(d.angle);
    ctx.fillStyle = '#ffb35c'; poly(ctx, [-r * 0.7, -r * 0.3, -r * (1.3 + fl), 0, -r * 0.7, r * 0.3]); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#2b3040'; poly(ctx, [r * 1.3, 0, -r * 0.5, -r, -r * 0.9, -r * 0.9, -r * 0.6, 0, -r * 0.9, r * 0.9, -r * 0.5, r]); ctx.fill();
    ctx.strokeStyle = d.color; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = shade(d.color, 0.5); ctx.beginPath(); ctx.arc(r * 0.15, 0, r * 0.28, 0, TAU); ctx.fill();
    ctx.restore();
  };
  for (const d of state.drones) {
    const e = state.enemies.find(q => Math.hypot(q.pos.x - d.pos.x, q.pos.y - d.pos.y) < d.radius + q.radius + 6);
    if (e) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      boltPath(ctx, d.pos.x, d.pos.y, e.pos.x, e.pos.y, 9, Math.floor(time * 20) + d.angle, 5); ctx.strokeStyle = d.color; ctx.lineWidth = 3; ctx.stroke(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.restore();
    }
    if (hive) bee(d); else hull(d);
  }
}

/** Onda gravitazionale: fronte luminoso con lo spazio che si increspa dietro. */
export function drawGravityWaves(ctx: Ctx, waves: GravityWave[], time: number): void {
  for (const w of waves) {
    if (w.radius < 4) continue;
    const a = 1 - w.lifetime / w.maxLifetime, { x, y } = w.pos, R = w.radius, c = shade(w.color, 0.3);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(x, y, R * 0.55, x, y, R); g.addColorStop(0, rgba(c, 0)); g.addColorStop(0.75, rgba(c, 0.14 * a)); g.addColorStop(1, rgba(c, 0.5 * a));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, R, 0, TAU); ctx.fill();
    ctx.globalAlpha = a; ctx.strokeStyle = c; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(x, y, R, 0, TAU); ctx.stroke();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.6; ctx.stroke();
    // increspature: anelli ondulati piu' interni
    ctx.strokeStyle = c;
    for (let k = 1; k <= 2; k++) {
      const rr = R * (1 - k * 0.16); ctx.globalAlpha = a * (0.55 - k * 0.16); ctx.lineWidth = 2; ctx.beginPath();
      for (let i = 0; i <= 48; i++) { const an = i / 48 * TAU, q = rr + Math.sin(an * 12 + time * 9 * (k % 2 ? 1 : -1)) * R * 0.018; ctx.lineTo(x + Math.cos(an) * q, y + Math.sin(an) * q); }
      ctx.stroke();
    }
    ctx.restore();
  }
}

/** Contorno irregolare che respira (pozze di acido). */
export function blob(ctx: Ctx, x: number, y: number, r: number, seed: number, time: number): void {
  const N = 10, px: number[] = [], py: number[] = [];
  for (let i = 0; i < N; i++) { const a = i / N * TAU, q = r * (0.86 + 0.16 * noise(seed, i) + 0.05 * Math.sin(time * 3 + i * 1.7)); px.push(x + Math.cos(a) * q); py.push(y + Math.sin(a) * q); }
  // curve morbide: ogni punto fa da controllo, si passa per i punti di mezzo
  ctx.beginPath(); ctx.moveTo((px[N - 1] + px[0]) / 2, (py[N - 1] + py[0]) / 2);
  for (let i = 0; i < N; i++) { const j = (i + 1) % N; ctx.quadraticCurveTo(px[i], py[i], (px[i] + px[j]) / 2, (py[i] + py[j]) / 2); }
  ctx.closePath();
}

/** Pozze a terra: nebulosa corrosiva che ribolle e bomba di antimateria (implode, esplode, poi arde). */
export function drawPool(ctx: Ctx, pool: NebulaPool, state: GameState): void {
  const { x, y } = pool.pos, R = pool.radius, c = pool.color, t = pool.lifetime, time = state.time, seed = seedOf(pool.id);
  const fade = Math.min(1, (pool.maxLifetime - t) / 0.6);
  ctx.save();
  if (pool.source === 'antimatter_bomb') {
    const IMPLODE = 0.28;
    if (t < IMPLODE) {
      const k = t / IMPLODE; ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round'; ctx.strokeStyle = shade(c, 0.4);
      for (let i = 0; i < 18; i++) { const a = i / 18 * TAU + noise(seed, i), d = R * (1.05 - k * (0.8 + 0.2 * noise(seed, i + 20))); ctx.globalAlpha = 0.3 + 0.6 * k; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * d, y + Math.sin(a) * d); ctx.lineTo(x + Math.cos(a) * (d + R * 0.2 * (1 - k)), y + Math.sin(a) * (d + R * 0.2 * (1 - k))); ctx.stroke(); }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = '#08000c'; ctx.beginPath(); ctx.arc(x, y, R * 0.14 * k + 3, 0, TAU); ctx.fill(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.stroke();
      ctx.restore(); return;
    }
    const b = Math.min(1, (t - IMPLODE) / 0.4), rr = R * (1 - (1 - b) * (1 - b) * (1 - b));
    const g = ctx.createRadialGradient(x, y, 0, x, y, rr); g.addColorStop(0, rgba(shade(c, -0.85), 0.55 * fade)); g.addColorStop(0.5, rgba(shade(c, -0.5), 0.26 * fade)); g.addColorStop(0.9, rgba(c, 0.24 * fade)); g.addColorStop(1, rgba(c, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rr, 0, TAU); ctx.fill();
    ctx.globalCompositeOperation = 'lighter';
    if (b < 1) { ctx.globalAlpha = (1 - b) * 0.5; drawGlow(ctx, x, y, Math.max(R * 0.2, rr * 0.9), c); ctx.globalAlpha = (1 - b) * 0.8; /* il bagliore si allarga con l'onda: prima schiariva di colpo tutto lo schermo */ ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 9 * (1 - b); ctx.beginPath(); ctx.arc(x, y, rr, 0, TAU); ctx.stroke(); }
    // correnti di energia che girano nel campo, in due versi
    ctx.lineCap = 'round';
    for (let i = 0; i < 7; i++) { const q = rr * (0.3 + 0.1 * i), st = time * (i % 2 ? 1.6 : -1.3) + i * 1.9; ctx.globalAlpha = fade * 0.5; ctx.strokeStyle = i % 3 ? c : shade(c, 0.6); ctx.lineWidth = 2.6; ctx.beginPath(); ctx.arc(x, y, q, st, st + 1.1); ctx.stroke(); }
    const p = (time * 1.4 + seed) % 1; ctx.globalAlpha = fade * (1 - p) * 0.55; ctx.strokeStyle = shade(c, 0.4); ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, rr * p, 0, TAU); ctx.stroke();
  } else {
    const grow = Math.min(1, t * 5), r = R * grow;
    const evo = (pool as { evo?: boolean }).evo; // evolute: tante e una sull'altra, piu' leggere per non nascondere chi c'e' sotto
    ctx.globalAlpha = (evo ? 0.24 : 0.55) * fade; const g = ctx.createRadialGradient(x, y, 0, x, y, r + 1);
    g.addColorStop(0, rgba(shade(c, 0.25), 0.55)); g.addColorStop(0.6, rgba(shade(c, -0.25), 0.55)); g.addColorStop(1, rgba(shade(c, -0.6), 0.35));
    ctx.fillStyle = g; blob(ctx, x, y, r, seed, time); ctx.fill(); ctx.strokeStyle = rgba(shade(c, 0.3), 0.7); ctx.lineWidth = 2; ctx.stroke();
    // bolle che salgono e scoppiano
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < (evo ? 2 : 5); i++) { const q = (time * (0.7 + 0.3 * noise(seed, i)) + noise(seed, i + 9)) % 1, a = noise(seed, i + 3) * TAU, d = r * 0.65 * noise(seed, i + 6), s = (2 + 5 * noise(seed, i + 12)) * (0.4 + q); ctx.globalAlpha = fade * (q < 0.8 ? 0.75 : (1 - q) * 3.5); ctx.strokeStyle = shade(c, 0.5); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d - q * 7, s, 0, TAU); ctx.stroke(); }
  }
  ctx.restore();
}

/** Zona della Tempesta Ionica: suolo elettrificato con scariche che saltano da un punto all'altro. */
export function drawStormZone(ctx: Ctx, z: StormHitbox, time: number, layer: 'ground' | 'top', count = 1): void {
  const a = Math.min(1, (z.maxLifetime - z.lifetime) / 0.4), { x, y } = z.pos, R = z.radius, seed = seedOf(z.id), f = Math.floor(time * 13) + seed;
  const soft = Math.min(1, 2.4 / Math.sqrt(count || 1)); // tante zone una sull'altra: ognuna piu' leggera, o diventa tutto bianco
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (layer === 'ground') {
    ctx.globalAlpha = a * 0.3 * soft; drawGlow(ctx, x, y, R * 1.15, z.color, false);
    if (z.lifetime < 0.16) { ctx.globalAlpha = 0.6 * soft * (1 - z.lifetime / 0.16); drawGlow(ctx, x, y, R * 1.15, z.color); }
    // bordo della zona: archi che girano, cosi' si capisce fin dove colpisce
    ctx.strokeStyle = shade(z.color, 0.3); ctx.lineWidth = 1.6; ctx.globalAlpha = a * 0.55 * soft;
    for (let i = 0; i < 3; i++) { const st = z.rotation + i * TAU / 3; ctx.beginPath(); ctx.arc(x, y, R, st, st + 1.2); ctx.stroke(); }
    ctx.restore(); return;
  }
  for (let i = 0; i < (soft < 0.7 ? 1 : 2); i++) {
    const p = noise(f, i) * TAU, q = p + 1.4 + 1.6 * noise(f, i + 4);
    boltPath(ctx, x + Math.cos(p) * R * 0.9, y + Math.sin(p) * R * 0.9, x + Math.cos(q) * R * 0.9, y + Math.sin(q) * R * 0.9, R * 0.3, f + i, 6);
    ctx.globalAlpha = a * 0.4 * soft; ctx.strokeStyle = z.color; ctx.lineWidth = 3.5; ctx.stroke(); ctx.globalAlpha = a * 0.85 * soft; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.2; ctx.stroke();
  }
  ctx.restore();
}

/** Punto a terra dove cade un fulmine della tempesta: 300 pixel sotto il punto di partenza. */
export function boltGround(p: Projectile): number { return p.pos.y - p.vel.y * (p.maxLifetime - p.lifetime) + 300; }

/** Spade: lame di luce con nucleo bianco e la scia del fendente. */
export function drawSwords(ctx: Ctx, state: GameState): void {
  const p = state.player.pos;
  ctx.save(); ctx.lineCap = 'round';
  for (const s of state.laserSwords) {
    const cos = Math.cos(s.angle), sin = Math.sin(s.angle);
    const sx = p.x + cos * s.distance, sy = p.y + sin * s.distance, ex = sx - sin * s.length, ey = sy + cos * s.length;
    const R = Math.hypot(s.distance, s.length), tip = s.angle + Math.atan2(s.length, s.distance);
    ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = s.color; ctx.lineCap = 'butt';
    for (let i = 0; i < 4; i++) { ctx.globalAlpha = 0.22 - i * 0.05; ctx.lineWidth = Math.max(4, (R - s.distance) * 0.9 + 4 - i * 2); const a1 = tip - i * 0.2; ctx.beginPath(); ctx.arc(p.x, p.y, (R + s.distance) / 2, a1 - 0.2, a1); ctx.stroke(); }
    ctx.lineCap = 'round'; ctx.globalAlpha = 0.3; ctx.lineWidth = 13; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.globalAlpha = 0.95; ctx.lineWidth = 5.5; ctx.stroke(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.strokeStyle = '#39404f'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(sx + sin * 9, sy - cos * 9); ctx.lineTo(sx, sy); ctx.stroke();
  }
  ctx.restore();
}

/** Satelliti con pannelli solari, la loro orbita e una scia corta. */
export function drawSatellites(ctx: Ctx, center: Vector2, o: { count: number; speed: number; distance: number; radius: number; color: string }, time: number): void {
  const { x, y } = center, { distance: D, radius: r, color: c } = o;
  ctx.save(); ctx.lineCap = 'round';
  ctx.strokeStyle = rgba(c, 0.22); ctx.lineWidth = 1.5; ctx.setLineDash([3, 9]); ctx.beginPath(); ctx.arc(x, y, D, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
  for (let i = 0; i < o.count; i++) {
    const a = time * o.speed + i * TAU / o.count;
    ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = c;
    for (let k = 0; k < 3; k++) { ctx.globalAlpha = 0.34 - k * 0.1; ctx.lineWidth = r * (0.8 - k * 0.2); ctx.beginPath(); ctx.arc(x, y, D, a - 0.13 * (k + 1), a - 0.13 * k); ctx.stroke(); }
    ctx.globalAlpha = 0.8; ctx.save(); ctx.translate(x + Math.cos(a) * D, y + Math.sin(a) * D); drawGlow(ctx, 0, 0, r * 1.7, c, false);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.rotate(a);
    // pannelli
    ctx.fillStyle = '#1c2c58'; ctx.strokeStyle = shade(c, 0.35); ctx.lineWidth = 1.2;
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.rect(s > 0 ? r * 0.5 : -r * 1.35, -r * 0.42, r * 0.85, r * 0.84); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(s * r * 0.92, -r * 0.42); ctx.lineTo(s * r * 0.92, r * 0.42); ctx.stroke(); }
    ctx.fillStyle = '#c9d2ea'; ctx.beginPath(); for (let k = 0; k < 6; k++) ctx.lineTo(Math.cos(k / 6 * TAU) * r * 0.55, Math.sin(k / 6 * TAU) * r * 0.55); ctx.closePath(); ctx.fill();
    ctx.fillStyle = Math.sin(time * 9 + i) > 0 ? '#ffffff' : c; ctx.beginPath(); ctx.arc(0, 0, r * 0.27, 0, TAU); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

/** Campo gravitazionale: cerchi che si stringono verso la nave e linee dello spazio che si piegano. */
export function drawGravityField(ctx: Ctx, center: Vector2, R: number, color: string, time: number, low: boolean): void {
  const { x, y } = center, c = shade(color, 0.15);
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(x, y, R * 0.35, x, y, R); g.addColorStop(0, rgba(c, 0)); g.addColorStop(0.82, rgba(c, 0.13)); g.addColorStop(0.96, rgba(c, 0.26)); g.addColorStop(1, rgba(c, 0));
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, R, 0, TAU); ctx.fill();
  ctx.strokeStyle = c;
  for (let i = 0; i < 3; i++) { const k = 1 - ((time * 0.45 + i / 3) % 1); ctx.globalAlpha = 0.42 * Math.sin(k * Math.PI); ctx.lineWidth = 1 + 2 * k; ctx.beginPath(); ctx.arc(x, y, R * (0.2 + 0.8 * k), 0, TAU); ctx.stroke(); }
  const arms = low ? 5 : 10; ctx.globalAlpha = 0.3; ctx.lineWidth = 1.6;
  for (let i = 0; i < arms; i++) { const a = i / arms * TAU - time * 0.7; ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * R * 0.97, y + Math.sin(a) * R * 0.97); ctx.quadraticCurveTo(x + Math.cos(a + 0.45) * R * 0.75, y + Math.sin(a + 0.45) * R * 0.75, x + Math.cos(a + 1.1) * R * 0.5, y + Math.sin(a + 1.1) * R * 0.5); ctx.stroke(); }
  ctx.restore();
}

/** Scudo: bolla a celle esagonali con un riflesso che gira; i puntini sono i colpi che puo' ancora parare. */
export function drawShield(ctx: Ctx, center: Vector2, hits: number, color: string, time: number): void {
  const { x, y } = center, R = 40 + Math.sin(time * 3) * 2;
  ctx.save(); ctx.translate(x, y); ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(0, 0, R * 0.5, 0, 0, R); g.addColorStop(0, rgba(color, 0)); g.addColorStop(0.8, rgba(color, 0.12)); g.addColorStop(1, rgba(color, 0.4));
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill();
  ctx.strokeStyle = color; ctx.lineWidth = 1.1;
  const h = R * 0.27;
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * TAU + time * 0.25, q = R * 0.78; ctx.globalAlpha = 0.18 + 0.5 * Math.max(0, Math.cos(a - time * 2.4)) ** 3; ctx.beginPath();
    for (let k = 0; k < 6; k++) { const b = k / 6 * TAU + a; ctx.lineTo(Math.cos(a) * q + Math.cos(b) * h, Math.sin(a) * q + Math.sin(b) * h); }
    ctx.closePath(); ctx.stroke();
  }
  ctx.globalAlpha = 0.75; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.stroke();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.6; ctx.globalAlpha = 0.65; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(0, 0, R, time * 2.4 - 0.35, time * 2.4 + 0.35); ctx.stroke();
  ctx.fillStyle = shade(color, 0.6); ctx.globalAlpha = 1;
  for (let i = 0; i < Math.min(hits, 10); i++) { const a = -Math.PI / 2 + (i - (Math.min(hits, 10) - 1) / 2) * 0.26; ctx.beginPath(); ctx.arc(Math.cos(a) * (R + 7), Math.sin(a) * (R + 7), 2.4, 0, TAU); ctx.fill(); }
  ctx.restore();
}
