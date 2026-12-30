// ---------------------------------------------------------------------------
// ARMI DELLA 1.22: Arco Voltaico, Mine Stellari, Torretta d'Assedio, Faro Solare, Sega Rimbalzante.
// Qui stanno il loro stato, i danni e il disegno. Il motore le chiama in tre punti: ricarica pronta (castGadget),
// ogni frame (updateGadgets) e disegno (sotto e sopra i nemici).
// ---------------------------------------------------------------------------
import type { Ability, AbilityType, Enemy, GameState, Player } from './types';
import { getWorldZoom, newId, spawnDamageNumber, spawnParticles } from './engine';
import { copies, powerLevel } from './progression';
import { playShoot } from './audio';
import { addFx } from './fx';
import { boltPath, drawGlow, noise, rgba, shade } from './glow';

export const NEW_WEAPONS: AbilityType[] = ['volt_arc', 'star_mines', 'siege_turret', 'solar_beacon', 'edge_saw'];

interface Arc { pts: number[]; t: number; dur: number; color: string; seed: number; w: number }
interface Mine { x: number; y: number; vx: number; vy: number; t: number; life: number; r: number; dmg: number; color: string; evolved: boolean; seed: number }
interface Turret { x: number; y: number; t: number; life: number; dmg: number; every: number; shootT: number; angle: number; kick: number; shots: number; /** colpi in piu' del Replicatore (0..1) */ bonus: number; speed: number; pierce: number; color: string; evolved: boolean }
interface Saw { x: number; y: number; vx: number; vy: number; r: number; max: number; dmg: number; t: number; life: number; spin: number; color: string; evolved: boolean; hits: Map<string, number> }
export interface Gadgets {
  arcs: Arc[]; mines: Mine[]; turrets: Turret[]; saws: Saw[];
  /** frazione della prossima mina gia' pronta (0..1) */
  mineLoad: number;
  /** Faro Solare: angolo, numero di raggi, lunghezza, mezza larghezza (0 raggi = arma assente) */
  beamAngle: number; beams: number; beamLen: number; beamHalf: number; beamHits: Map<string, number>;
}

const TAU = Math.PI * 2;
const MAX_MINES = 14, MAX_MINES_EVO = 22, MAX_TURRETS = 4, MAX_SAWS = 5, MAX_ARCS = 8;
/** Distanza a cui una mina sente un nemico e gli va incontro. */
const MINE_SENSE = 170, MINE_SENSE_EVO = 260;
const TURRET_RANGE = 480;

const gadgets = (s: GameState): Gadgets => (s.gadgets ||= { arcs: [], mines: [], turrets: [], saws: [], mineLoad: 0, beamAngle: -Math.PI / 2, beams: 0, beamLen: 0, beamHalf: 0, beamHits: new Map() });
const ready = (e: Enemy): boolean => e.hp > 0 && !(e as { __intangible?: boolean }).__intangible;
const cdMul = (p: Player): number => 1 - Math.min(p.cooldownReduction, 0.8);
const damageOf = (p: Player, a: Ability): number => (a.damage + (p.abilityAttackBonuses[a.type] || 0)) * (1 + (p.damage - 10) * 0.05) * p.weaponPower;

/** Un colpo a segno, con le stesse probabilita' di critico dei proiettili. */
function strike(state: GameState, e: Enemy, dmg: number, color: string, type: AbilityType): void {
  const crit = Math.random() * 100 < state.player.critChance;
  if (crit) dmg *= state.player.critDamage / 100;
  e.hp -= dmg; spawnDamageNumber(state, e.pos, dmg, color, crit, type);
}

function closest(state: GameState, x: number, y: number, reach: number, skip?: Set<string>): Enemy | null {
  let best: Enemy | null = null, min = reach;
  for (const e of state.enemies) {
    if (!ready(e) || skip?.has(e.id)) continue;
    const d = Math.hypot(e.pos.x - x, e.pos.y - y) - e.radius;
    if (d < min) { min = d; best = e; }
  }
  return best;
}

// --- Arco Voltaico: la scarica passa da un nemico al piu' vicino non ancora colpito ---
function castArc(state: GameState, a: Ability, dmg: number, lvl: number): boolean {
  const p = state.player, g = gadgets(state), reach = (165 + Math.min(lvl, 10) * 5) * (1 + p.areaBonus);
  const jumps = Math.min(16, copies((3 + Math.floor(lvl / 2)) * (1 + p.projectileCountBonus))), used = new Set<string>();
  for (let c = 0; c < (a.evolved ? 2 : 1); c++) {
    const other = closest(state, p.pos.x, p.pos.y, 430, used); let at = other || closest(state, p.pos.x, p.pos.y, 430);
    if (!at) return c > 0;
    const pts = [p.pos.x, p.pos.y]; let power = other ? 1 : 0.4, echoes = 0; // seconda scarica sullo stesso bersaglio: piu' debole
    for (let j = 0; j < jumps && at; j++) {
      pts.push(at.pos.x, at.pos.y); strike(state, at, dmg * power, a.color, 'volt_arc');
      addFx(state, 'hit', at.pos.x, at.pos.y, { color: a.color, size: 12, angle: j });
      used.add(at.id); power *= 0.93;
      const next: Enemy | null = closest(state, at.pos.x, at.pos.y, reach, used);
      // nessun altro a portata: la carica rimasta torna sullo stesso bersaglio, piu' debole (utile contro un boss da solo)
      if (!next && ++echoes > 3) break;
      if (!next) { power *= 0.7; const e: Enemy = at, q = j * 2.4; pts.push(e.pos.x + Math.cos(q) * (e.radius + 34), e.pos.y + Math.sin(q) * (e.radius + 34)); if (e.hp <= 0) break; }
      else at = next;
    }
    if (a.evolved && at) { // Tempesta a Catena: due scariche, e l'ultimo colpito esplode
      const R = 90 * (1 + p.areaBonus); addFx(state, 'ring', at.pos.x, at.pos.y, { color: a.color, size: R, dur: 0.35 });
      for (const e of state.enemies) if (ready(e) && Math.hypot(e.pos.x - at.pos.x, e.pos.y - at.pos.y) < R + e.radius) strike(state, e, dmg * 0.45, a.color, 'volt_arc');
    }
    g.arcs.push({ pts, t: 0, dur: 0.26, color: a.color, seed: (state.time * 60 | 0) + c * 31, w: a.evolved ? 4.2 : 3 });
  }
  if (g.arcs.length > MAX_ARCS) g.arcs.splice(0, g.arcs.length - MAX_ARCS);
  return true;
}

// --- Torretta d'Assedio: si pianta dove passa la nave e spara da sola ---
function castTurret(state: GameState, a: Ability, dmg: number, lvl: number): boolean {
  const p = state.player, g = gadgets(state), n = a.evolved ? 2 : 1, side = Math.atan2(p.vel.y, p.vel.x) + Math.PI / 2;
  for (let i = 0; i < n; i++) {
    const off = n > 1 ? (i ? 46 : -46) : 0;
    g.turrets.push({ x: p.pos.x + Math.cos(side) * off, y: p.pos.y + Math.sin(side) * off, t: 0, life: 6.5 * (1 + p.durationBonus), dmg: a.evolved ? dmg * 0.62 : dmg, every: Math.max(0.16, 0.36 - lvl * 0.008), shootT: 0.25 + i * 0.1, angle: 0, kick: 0,
      shots: a.evolved ? 2 : 1, bonus: p.projectileCountBonus, speed: 640 * (1 + p.projectileSpeedBonus), pierce: 1 + Math.floor(lvl / 4), color: a.color, evolved: !!a.evolved });
  }
  if (g.turrets.length > MAX_TURRETS) g.turrets.splice(0, g.turrets.length - MAX_TURRETS);
  return true;
}

// --- Sega Rimbalzante: attraversa i nemici e rimbalza sui bordi dello schermo ---
function castSaw(state: GameState, a: Ability, dmg: number, lvl: number): boolean {
  const p = state.player, g = gadgets(state), near = closest(state, p.pos.x, p.pos.y, 900);
  const n = Math.min(4, copies((1 + (lvl >= 6 ? 1 : 0)) * (1 + p.projectileCountBonus))), r = (20 + Math.min(lvl, 10) * 1.5) * (1 + p.areaBonus * 0.7), sp = 440 * (1 + p.projectileSpeedBonus);
  const aim = near ? Math.atan2(near.pos.y - p.pos.y, near.pos.x - p.pos.x) : 0;
  for (let i = 0; i < n; i++) {
    const q = aim + (i - (n - 1) / 2) * 0.8;
    g.saws.push({ x: p.pos.x, y: p.pos.y, vx: Math.cos(q) * sp, vy: Math.sin(q) * sp, r, max: r * 1.6, dmg, t: 0, life: 4 * (1 + p.durationBonus), spin: q, color: a.color, evolved: !!a.evolved, hits: new Map() });
  }
  if (g.saws.length > MAX_SAWS) g.saws.splice(0, g.saws.length - MAX_SAWS);
  return true;
}

/** Ricarica pronta: fa partire l'arma. Ritorna false se non e' una di queste (o se lavora da sola, come mine e faro). */
export function castGadget(state: GameState, a: Ability, dmg: number, lvl: number): boolean {
  const go = a.type === 'volt_arc' ? castArc : a.type === 'siege_turret' ? castTurret : a.type === 'edge_saw' ? castSaw : null;
  if (!go || !go(state, a, dmg, lvl)) return false;
  playShoot(a.type); return true;
}
/** Mine e faro non aspettano un bersaglio: li aggiorna updateGadgets a ogni frame. */
export const isSelfRunning = (type: AbilityType): boolean => type === 'star_mines' || type === 'solar_beacon';

// --- Mine Stellari ---
function layMines(state: GameState, a: Ability, dt: number): void {
  const p = state.player, g = gadgets(state), lvl = powerLevel(a), size = Math.min(lvl, 10), v = Math.hypot(p.vel.x, p.vel.y);
  g.mineLoad += dt / Math.max(0.12, a.cooldown * cdMul(p)) * (0.3 + 0.7 * Math.min(1.5, v / 200));
  if (g.mineLoad < 1) return;
  g.mineLoad = 0;
  const n = Math.min(4, copies((1 + (lvl >= 6 ? 1 : 0)) * (1 + p.projectileCountBonus))), back = v > 20 ? Math.atan2(-p.vel.y, -p.vel.x) : g.beamAngle + state.time * 2.4, cap = a.evolved ? MAX_MINES_EVO : MAX_MINES;
  for (let i = 0; i < n; i++) {
    const q = back + (i - (n - 1) / 2) * 1.1;
    g.mines.push({ x: p.pos.x + Math.cos(q) * 18, y: p.pos.y + Math.sin(q) * 18, vx: Math.cos(q) * 70, vy: Math.sin(q) * 70, t: 0, life: 11 * (1 + p.durationBonus), r: (64 + size * 5) * (1 + p.areaBonus), dmg: damageOf(p, a), color: a.color, evolved: !!a.evolved, seed: (g.mines.length * 7 + (state.time * 10 | 0)) % 97 });
  }
  if (g.mines.length > cap) g.mines.splice(0, g.mines.length - cap);
  playShoot('star_mines');
}

function blowMine(state: GameState, m: Mine): void {
  addFx(state, 'ring', m.x, m.y, { color: m.color, size: m.r, dur: 0.34 }); addFx(state, 'burst', m.x, m.y, { color: m.color, matter: 'metal', size: 16 }); spawnParticles(state, { x: m.x, y: m.y }, m.color, 5);
  for (const e of state.enemies) if (ready(e) && Math.hypot(e.pos.x - m.x, e.pos.y - m.y) < m.r + e.radius) strike(state, e, m.dmg, m.color, 'star_mines');
  // Campo Nova: lo scoppio fa partire anche le mine vicine, una dopo l'altra
  if (m.evolved) for (const o of state.gadgets!.mines) if (o !== m && o.life > o.t + 0.12 && Math.hypot(o.x - m.x, o.y - m.y) < m.r * 1.25) o.life = o.t + 0.05 + Math.hypot(o.x - m.x, o.y - m.y) * 0.0006;
  playShoot('mine_blast');
}

function updateMines(state: GameState, g: Gadgets, dt: number): void {
  for (let i = g.mines.length - 1; i >= 0; i--) {
    const m = g.mines[i]; m.t += dt; m.x += m.vx * dt; m.y += m.vy * dt; const k = Math.exp(-3.2 * dt); m.vx *= k; m.vy *= k;
    let blow = m.t >= m.life;
    if (!blow && m.t > 0.35) {
      const e = closest(state, m.x, m.y, m.evolved ? MINE_SENSE_EVO : MINE_SENSE);
      if (e) {
        const dx = e.pos.x - m.x, dy = e.pos.y - m.y, d = Math.hypot(dx, dy) || 1, pull = (m.evolved ? 620 : 420) * dt;
        m.vx += dx / d * pull; m.vy += dy / d * pull; blow = d < e.radius + 16;
      }
    }
    if (blow) { g.mines.splice(i, 1); blowMine(state, m); }
  }
}

function updateTurrets(state: GameState, g: Gadgets, dt: number): void {
  for (let i = g.turrets.length - 1; i >= 0; i--) {
    const w = g.turrets[i]; w.t += dt; w.kick = Math.max(0, w.kick - dt * 7); w.shootT -= dt;
    if (w.t >= w.life) {
      g.turrets.splice(i, 1); addFx(state, 'burst', w.x, w.y, { color: w.color, matter: 'metal', size: 18 });
      if (w.evolved) { // Doppia Fortezza: finito il lavoro la torretta salta in aria
        addFx(state, 'ring', w.x, w.y, { color: w.color, size: 130, dur: 0.4 }); playShoot('mine_blast');
        for (const e of state.enemies) if (ready(e) && Math.hypot(e.pos.x - w.x, e.pos.y - w.y) < 130 + e.radius) strike(state, e, w.dmg * 4, w.color, 'siege_turret');
      }
      continue;
    }
    const e = closest(state, w.x, w.y, TURRET_RANGE); if (!e) continue;
    const want = Math.atan2(e.pos.y - w.y, e.pos.x - w.x), diff = Math.atan2(Math.sin(want - w.angle), Math.cos(want - w.angle)); w.angle += diff * Math.min(1, 14 * dt);
    if (w.shootT > 0 || Math.abs(diff) > 0.5) continue;
    w.shootT = w.every; w.kick = 1; const shots = copies(w.shots * (1 + w.bonus));
    for (let k = 0; k < shots; k++) {
      const q = want + (k - (shots - 1) / 2) * 0.13;
      state.projectiles.push({ id: newId(), pos: { x: w.x + Math.cos(q) * 20, y: w.y + Math.sin(q) * 20 }, vel: { x: Math.cos(q) * w.speed, y: Math.sin(q) * w.speed }, radius: w.evolved ? 8 : 6, hp: 1, maxHp: 1, damage: w.dmg, fromPlayer: true, evolved: w.evolved, lifetime: 0.9, maxLifetime: 0.9, type: 'turret_shot', piercing: w.pierce, color: w.color });
    }
    addFx(state, 'muzzle', w.x + Math.cos(want) * 24, w.y + Math.sin(want) * 24, { angle: want, color: w.color, size: 10 }); playShoot('turret_shot');
  }
}

function updateBeacon(state: GameState, a: Ability, g: Gadgets, dt: number): void {
  const p = state.player, lvl = powerLevel(a), size = Math.min(lvl, 10), again = Math.max(0.05, a.cooldown * cdMul(p));
  // raggi interi; quello che avanza dal Replicatore (es. 1,6 raggi) diventa danno
  const want = (a.evolved ? 2 : 1) * (1 + p.projectileCountBonus); g.beams = Math.floor(want + 1e-9); const dmg = damageOf(p, a) * want / g.beams;
  g.beamLen = (230 + size * 14) * (1 + p.areaBonus * 0.8); g.beamHalf = (9 + size * 0.7) * (1 + p.areaBonus * 0.5);
  g.beamAngle = (g.beamAngle + (1.9 + lvl * 0.05) * (1 + p.projectileSpeedBonus * 0.6) * dt) % TAU;
  if (g.beamHits.size > 400) g.beamHits.clear();
  for (let b = 0; b < g.beams; b++) {
    const q = g.beamAngle + b / g.beams * TAU, c = Math.cos(q), s = Math.sin(q);
    for (const e of state.enemies) {
      const dx = e.pos.x - p.pos.x, dy = e.pos.y - p.pos.y, along = dx * c + dy * s;
      if (along < 0 || along > g.beamLen + e.radius || Math.abs(dy * c - dx * s) > g.beamHalf + e.radius || !ready(e)) continue;
      if (state.waveTimer - (g.beamHits.get(e.id) ?? -9) < again) continue;
      g.beamHits.set(e.id, state.waveTimer); strike(state, e, dmg, a.color, 'solar_beacon'); addFx(state, 'hit', e.pos.x, e.pos.y, { color: a.color, size: 11, angle: q });
    }
    // Alba Gemella: i raggi bruciano i proiettili nemici che incontrano (non le armi pesanti dei boss)
    if (a.evolved) for (const pr of state.projectiles) {
      if (pr.fromPlayer || pr.type !== 'enemy_bullet' || pr.lifetime <= 0) continue;
      const dx = pr.pos.x - p.pos.x, dy = pr.pos.y - p.pos.y, along = dx * c + dy * s;
      if (along > 0 && along < g.beamLen && Math.abs(dy * c - dx * s) < g.beamHalf + pr.radius) { pr.lifetime = 0; addFx(state, 'hit', pr.pos.x, pr.pos.y, { color: a.color, size: 9 }); }
    }
  }
}

function updateSaws(state: GameState, g: Gadgets, dt: number): void {
  const z = getWorldZoom(window.innerWidth), hw = window.innerWidth / 2 / z, hh = window.innerHeight / 2 / z, cx = state.camera.x, cy = state.camera.y;
  for (let i = g.saws.length - 1; i >= 0; i--) {
    const w = g.saws[i]; w.t += dt; w.spin += 15 * dt; w.x += w.vx * dt; w.y += w.vy * dt;
    if (w.t >= w.life) { g.saws.splice(i, 1); addFx(state, 'burst', w.x, w.y, { color: w.color, matter: 'metal', size: w.r * 0.8 }); continue; }
    let bounced = false;
    if (Math.abs(w.x - cx) > hw) { const side = Math.sign(w.x - cx); w.x = cx + side * hw; if (w.vx * side > 0) { w.vx *= -1; bounced = true; } }
    if (Math.abs(w.y - cy) > hh) { const side = Math.sign(w.y - cy); w.y = cy + side * hh; if (w.vy * side > 0) { w.vy *= -1; bounced = true; } }
    if (bounced) {
      w.hits.clear(); addFx(state, 'crit', w.x, w.y, { color: w.color, size: 18 }); playShoot('saw_bounce');
      if (w.evolved) { // Tritastelle: a ogni rimbalzo cresce e punta il nemico piu' vicino
        w.r = Math.min(w.max, w.r * 1.12); const e = closest(state, w.x, w.y, 900), sp = Math.hypot(w.vx, w.vy);
        if (e) { const q = Math.atan2(e.pos.y - w.y, e.pos.x - w.x); w.vx = Math.cos(q) * sp; w.vy = Math.sin(q) * sp; }
      }
    }
    for (const e of state.enemies) {
      if (!ready(e) || Math.hypot(e.pos.x - w.x, e.pos.y - w.y) > w.r + e.radius || w.t - (w.hits.get(e.id) ?? -9) < 0.3) continue;
      w.hits.set(e.id, w.t); strike(state, e, w.dmg, w.color, 'edge_saw'); addFx(state, 'hit', (e.pos.x + w.x) / 2, (e.pos.y + w.y) / 2, { color: w.color, size: 12, angle: w.spin });
    }
  }
}

export function updateGadgets(state: GameState, dt: number): void {
  const g = state.gadgets; let mines: Ability | undefined, beacon: Ability | undefined;
  for (const a of state.player.abilities) { if (a.type === 'star_mines') mines = a; else if (a.type === 'solar_beacon') beacon = a; }
  if (!g && !mines && !beacon) return;
  const G = gadgets(state);
  if (mines) layMines(state, mines, dt);
  if (beacon) updateBeacon(state, beacon, G, dt); else G.beams = 0;
  let k = 0; for (const a of G.arcs) { a.t += dt; if (a.t < a.dur) G.arcs[k++] = a; } G.arcs.length = k;
  if (G.mines.length) updateMines(state, G, dt);
  if (G.turrets.length) updateTurrets(state, G, dt);
  if (G.saws.length) updateSaws(state, G, dt);
}

// ---------------------------------------------------------------------------
// Disegno
// ---------------------------------------------------------------------------
type Ctx = CanvasRenderingContext2D;
type InView = (x: number, y: number, r: number) => boolean;

/** A terra, sotto ai nemici: mine e torrette. */
export function drawGadgetsGround(ctx: Ctx, state: GameState, inView: InView): void {
  const g = state.gadgets; if (!g) return;
  for (const m of g.mines) {
    if (!inView(m.x, m.y, 30)) continue;
    const s = Math.min(1, m.t * 5) * (m.evolved ? 12 : 10), blink = Math.sin(state.time * (m.life - m.t < 1.5 ? 26 : 7) + m.seed) > 0, spin = m.t * 0.8 + m.seed;
    ctx.save(); ctx.translate(m.x, m.y); ctx.rotate(spin);
    ctx.strokeStyle = '#8d93a8'; ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.beginPath();
    for (let i = 0; i < 6; i++) { const q = i / 6 * TAU; ctx.moveTo(Math.cos(q) * s * 0.8, Math.sin(q) * s * 0.8); ctx.lineTo(Math.cos(q) * s * 1.4, Math.sin(q) * s * 1.4); } ctx.stroke();
    ctx.fillStyle = '#2a2d3d'; ctx.beginPath(); ctx.arc(0, 0, s, 0, TAU); ctx.fill(); ctx.strokeStyle = rgba(m.color, 0.9); ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.beginPath(); ctx.arc(-s * 0.3, -s * 0.35, s * 0.36, 0, TAU); ctx.fill(); ctx.restore();
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = blink ? 1 : 0.4; drawGlow(ctx, m.x, m.y, s * (m.evolved ? 1.7 : 1.3), m.color); ctx.restore();
  }
  for (const w of g.turrets) {
    if (!inView(w.x, w.y, 40)) continue;
    const up = Math.min(1, w.t * 4), left = 1 - w.t / w.life, s = 20 * (0.6 + 0.4 * up), c = w.color;
    ctx.save(); ctx.translate(w.x, w.y);
    ctx.strokeStyle = 'rgba(8,12,24,0.7)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, 0, s * 1.35, 0, TAU); ctx.stroke();
    ctx.strokeStyle = rgba(c, 0.95); ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(0, 0, s * 1.35, -Math.PI / 2, -Math.PI / 2 + TAU * left); ctx.stroke(); // tempo che le resta
    ctx.fillStyle = '#39435a'; ctx.beginPath(); for (let i = 0; i < 8; i++) { const q = i / 8 * TAU + Math.PI / 8; ctx.lineTo(Math.cos(q) * s, Math.sin(q) * s); } ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#8fa3c4'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.rotate(w.angle); const bk = -w.kick * 5;
    for (const y of w.evolved ? [-6, 6] : [0]) { ctx.fillStyle = '#141a2a'; ctx.fillRect(2 + bk, y - 4, s * 1.35, 8); ctx.fillStyle = '#9db3d6'; ctx.fillRect(2 + bk, y - 4, s * 1.35, 2.4); ctx.fillStyle = c; ctx.fillRect(s * 1.35 - 4 + bk, y - 4, 4, 8); }
    ctx.fillStyle = '#55688c'; ctx.beginPath(); ctx.arc(0, 0, s * 0.52, 0, TAU); ctx.fill(); ctx.strokeStyle = '#c7d8f5'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.globalCompositeOperation = 'lighter'; drawGlow(ctx, 0, 0, s * 0.62, c); ctx.restore();
  }
}

/** Sopra ai nemici: raggi del faro, seghe e scariche. */
export function drawGadgetsTop(ctx: Ctx, state: GameState): void {
  const g = state.gadgets; if (!g) return;
  const { x, y } = state.player.pos, low = !!state.lowFx;
  if (g.beams > 0) {
    const a = state.player.abilities.find(q => q.type === 'solar_beacon'), c = a?.color || '#ffc247', L = g.beamLen, W = g.beamHalf, pulse = 1 + 0.12 * Math.sin(state.time * 21);
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.translate(x, y);
    for (let b = 0; b < g.beams; b++) {
      ctx.save(); ctx.rotate(g.beamAngle + b / g.beams * TAU);
      // scia: due spicchi sempre piu' deboli dietro al raggio, si capisce da che parte gira
      if (!low) for (let k = 2; k > 0; k--) { ctx.fillStyle = rgba(c, 0.10 / k); ctx.beginPath(); ctx.moveTo(18, 0); ctx.arc(0, 0, L * 0.94, -0.17 * k, 0); ctx.closePath(); ctx.fill(); }
      const cone = (w0: number, w1: number, color: string) => { ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(16, -w0); ctx.lineTo(L, -w1); ctx.lineTo(L + w1, 0); ctx.lineTo(L, w1); ctx.lineTo(16, w0); ctx.closePath(); ctx.fill(); };
      cone(W * 0.5, W * 1.25 * pulse, rgba(c, 0.26)); cone(W * 0.32, W * 0.72, rgba(shade(c, 0.25), 0.55)); cone(W * 0.16, W * 0.3 * pulse, 'rgba(255,255,255,0.92)');
      drawGlow(ctx, L, 0, W * 2, c); ctx.restore();
    }
    drawGlow(ctx, 0, 0, 34, c, false); ctx.restore();
  }
  for (const w of g.saws) {
    const out = Math.min(1, (w.life - w.t) * 4), v = Math.atan2(w.vy, w.vx), r = w.r;
    ctx.save(); ctx.globalAlpha = out; ctx.translate(w.x, w.y);
    if (!low) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.rotate(v); ctx.fillStyle = rgba(w.color, 0.2); ctx.beginPath(); ctx.moveTo(0, -r * 0.9); ctx.lineTo(-r * 3.4, 0); ctx.lineTo(0, r * 0.9); ctx.closePath(); ctx.fill(); ctx.restore(); }
    ctx.rotate(w.spin); ctx.beginPath();
    for (let i = 0; i < 12; i++) { const q = i / 12 * TAU; ctx.lineTo(Math.cos(q) * r * 0.78, Math.sin(q) * r * 0.78); ctx.lineTo(Math.cos(q + 0.36) * r * 1.14, Math.sin(q + 0.36) * r * 1.14); }
    ctx.closePath(); ctx.fillStyle = '#c3cbdd'; ctx.fill(); ctx.strokeStyle = '#3a4157'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = '#4d566f'; ctx.beginPath(); ctx.arc(0, 0, r * 0.6, 0, TAU); ctx.fill(); ctx.strokeStyle = w.color; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.fillStyle = '#1b2031'; for (let i = 0; i < 4; i++) { const q = i / 4 * TAU; ctx.beginPath(); ctx.arc(Math.cos(q) * r * 0.38, Math.sin(q) * r * 0.38, r * 0.1, 0, TAU); ctx.fill(); }
    ctx.globalCompositeOperation = 'lighter'; drawGlow(ctx, 0, 0, r * 0.4, w.color); ctx.restore();
  }
  if (g.arcs.length) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const a of g.arcs) {
      const k = 1 - a.t / a.dur, f = a.seed + Math.floor(a.t * 30); ctx.globalAlpha = Math.min(1, k * 1.6);
      for (let i = 0; i + 3 < a.pts.length; i += 2) {
        const x1 = a.pts[i], y1 = a.pts[i + 1], x2 = a.pts[i + 2], y2 = a.pts[i + 3], jag = Math.min(26, Math.hypot(x2 - x1, y2 - y1) * 0.16);
        boltPath(ctx, x1, y1, x2, y2, jag, f + i, 6); // tutti gli strati riusano lo stesso percorso
        if (!low) { ctx.strokeStyle = rgba(a.color, 0.28); ctx.lineWidth = a.w * 4 * k + 2; ctx.stroke(); }
        ctx.strokeStyle = a.color; ctx.lineWidth = a.w * 1.5; ctx.stroke(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = a.w * 0.6; ctx.stroke();
        if (!low && noise(f, i) > 0.4) { const q = noise(f, i + 3) * TAU; boltPath(ctx, x2, y2, x2 + Math.cos(q) * 34, y2 + Math.sin(q) * 34, 8, f + i + 9, 4); ctx.strokeStyle = shade(a.color, 0.4); ctx.lineWidth = 1.3; ctx.stroke(); }
        drawGlow(ctx, x2, y2, 15 * k + 5, a.color);
      }
    }
    ctx.restore();
  }
}

/** Colpo della torretta: dardo corto e luminoso. */
export function drawTurretShot(ctx: Ctx, x: number, y: number, rot: number, r: number, color: string): void {
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.translate(x, y); ctx.rotate(rot); drawGlow(ctx, 0, 0, r * 2.1, color); ctx.lineCap = 'round';
  ctx.strokeStyle = color; ctx.lineWidth = r * 0.95; ctx.beginPath(); ctx.moveTo(-r * 2.4, 0); ctx.lineTo(r * 0.8, 0); ctx.stroke();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = r * 0.42; ctx.beginPath(); ctx.moveTo(-r * 1.4, 0); ctx.lineTo(r, 0); ctx.stroke(); ctx.restore();
}
