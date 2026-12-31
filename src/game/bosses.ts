// ---------------------------------------------------------------------------
// BOSS: mosse uniche per ogni boss, con preavviso visivo (zone e linee che si
// caricano prima del colpo) e una seconda fase "infuriata" sotto il 50% di vita.
// Ogni boss successivo nella stessa partita e' piu' aggressivo (tier).
// ---------------------------------------------------------------------------
import type { Enemy, EnemyType, GameState, Vector2 } from './types';
import { blameBoss, newId, spawnEnemy, spawnParticles, shieldPulse, getWorldZoom } from './engine';
import { addFx, burstColor } from './fx';
import { isChristmasType } from './christmas';
import { boltPath, drawGlow, noise, rgba } from './glow';
import { arcBand, coal, crescent, flames, giftBox, icicle, jackBox, jaw, plate, softBurst, spike } from './matterFx';
import { drawRingDetail, drawStyledBeam, drawStyledCircle, drawStyledCone, drawStyledWell } from './bossFx';
import { playShoot } from './audio';
import type { ProjShape } from './types';
import { xmasBullet } from './xmasFx';

export type HazardStyle =
  | 'superlaser' | 'turbolaser' | 'acid' | 'dash' | 'tail' | 'screech' | 'tentacle' | 'eldritch' | 'eye'
  | 'tractor' | 'grid' | 'ink' | 'whirlpool' | 'blackhole' | 'cosmic' | 'star' | 'void' | 'nova' | 'rift' | 'gaze'
  | 'web' | 'comet' | 'blade' | 'scan' | 'overload' | 'sting' | 'slash'
  // evento di Natale
  | 'frost' | 'hellfire' | 'gift' | 'chain' | 'candy' | 'snowglobe'
  | 'icespike' | 'needles' | 'firepillar' | 'jackbox' | 'smoke' | 'icicle' | 'ornament' | 'coal' | 'land'
  | 'saber' | 'bite' | 'birch' | 'scroll' | 'hook' | 'sack' | 'wind' | 'lane';

export interface BossHazard {
  id: string;
  /** cone = fendente a ventaglio dal boss; wind = vento che spinge il giocatore; dome = cupola che lo intrappola */
  kind: 'beam' | 'circle' | 'ring' | 'well' | 'cone' | 'wind' | 'dome';
  style: HazardStyle;
  color: string;
  x: number; y: number;
  angle: number; length: number; width: number; sweep: number;
  /** la direzione segue il giocatore: durante il preavviso (fino al 70%) e/o durante il colpo (rad/s) */
  trackTelegraph: boolean; trackActive: number;
  followBoss?: string;
  radius: number;
  ringSpeed: number; gapAngle: number; gapSize: number; maxRadius: number;
  /** numero di varchi dell'anello, alla stessa distanza tra loro */
  gapCount: number;
  pull: number;
  /** ampiezza del ventaglio (rad) per i fendenti */
  spread: number;
  /** il raggio si allunga in `growTime` secondi (catena che si srotola, pergamena...) */
  growTime: number;
  /** spostamento durante il colpo (muri che si chiudono) */
  vx: number; vy: number;
  /** oggetto lanciato: parte da qui e cade sulla zona con una parabola */
  fromX?: number; fromY?: number;
  /** boss che ha creato la zona: se muore, i suoi attacchi in arrivo spariscono */
  owner?: string;
  /** cupola: il giocatore era dentro quando si e' chiusa */
  trapped?: boolean;
  telegraph: number; active: number; t: number;
  damage: number; continuous: boolean; hit: boolean; harmless: boolean;
}

interface BossAI {
  tier: number;
  cooldown: number;
  lastMove: string;
  enraged: boolean;
  anchor: number;           // secondi in cui il boss resta fermo (sta caricando)
  dash: { vx: number; vy: number; t: number } | null;
  shield: number;           // secondi di scudo (Cubo Assimilatore): subisce solo il 25% dei danni
  lastHp: number;
  steps: { at: number; fn: () => void }[];
  time: number;
  /** animazione del corpo del boss (salto, giravolta, sparizione, risata...) */
  pose?: { kind: PoseKind; t: number; dur: number; dir: number } | null;
  /** salto: il boss vola da (fx, fy) a (tx, ty) */
  leap?: { fx: number; fy: number; tx: number; ty: number; t: number; dur: number } | null;
  /** copie sbiadite lasciate durante gli scatti */
  ghosts?: { x: number; y: number; t: number }[];
}

/**
 * recoil: contraccolpo opposto alla direzione `dir` (rad); lunge: corpo allungato lungo `dir`; pulse: `dir` battiti;
 * turn: un giro completo; stomp: si solleva e ricade.
 */
type PoseKind = 'jump' | 'squash' | 'spin' | 'shake' | 'swell' | 'vanish' | 'appear' | 'hidden' | 'laugh' | 'swing' | 'chomp'
  | 'recoil' | 'lunge' | 'pulse' | 'turn' | 'stomp';

type Move = { id: string; weight: number; phase2Only?: boolean; run: (c: MoveCtx) => number };
interface MoveCtx {
  state: GameState; boss: Enemy; ai: BossAI; tier: number; enraged: boolean;
  dmg: number; speedMul: number; tele: number;
  aim: () => number; at: (delay: number, fn: () => void) => void;
}

const TAU = Math.PI * 2;
const dist = (a: Vector2, b: Vector2) => Math.hypot(a.x - b.x, a.y - b.y);
const ang = (a: Vector2, b: Vector2) => Math.atan2(b.y - a.y, b.x - a.x);
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/** Boss di cui si stanno eseguendo le mosse (per collegare le zone a chi le ha create). */
let hazardOwner: string | undefined;

function hazards(state: GameState): BossHazard[] {
  if (!state.bossHazards) state.bossHazards = [];
  return state.bossHazards as BossHazard[];
}

function addHazard(state: GameState, h: Partial<BossHazard> & Pick<BossHazard, 'kind' | 'style' | 'color' | 'x' | 'y' | 'telegraph' | 'active' | 'damage'>): BossHazard {
  const full: BossHazard = {
    id: newId(), angle: 0, length: 0, width: 0, sweep: 0, trackTelegraph: false, trackActive: 0,
    radius: 0, ringSpeed: 0, gapAngle: 0, gapSize: 0, gapCount: 1, maxRadius: 1600, pull: 0, t: 0,
    spread: 0, growTime: 0, vx: 0, vy: 0,
    continuous: false, hit: false, harmless: false, owner: hazardOwner, ...h,
  };
  hazards(state).push(full);
  return full;
}

function bullet(state: GameState, x: number, y: number, a: number, speed: number, damage: number, color: string, radius = 7, life = 4) {
  state.projectiles.push({ id: newId(), pos: { x, y }, vel: { x: Math.cos(a) * speed, y: Math.sin(a) * speed }, radius, hp: 1, maxHp: 1, damage, fromPlayer: false, lifetime: life, maxLifetime: life, type: 'boss_bolt', color, trail: [] });
}

function summon(state: GameState, boss: Enemy, type: EnemyType, count: number) {
  const normal = state.enemies.filter(e => !e.isBoss).length;
  const n = Math.max(0, Math.min(count, 130 - normal));
  for (let i = 0; i < n; i++) {
    const e = spawnEnemy(state, type);
    const a = (i / Math.max(1, n)) * TAU + rnd(-0.3, 0.3);
    e.pos = { x: boss.pos.x + Math.cos(a) * (boss.radius + 40), y: boss.pos.y + Math.sin(a) * (boss.radius + 40) };
    state.enemies.push(e);
    spawnParticles(state, e.pos, boss.color === '#222222' ? '#88ff44' : '#ffffff', 4);
  }
}

/** Danno al giocatore da un attacco del boss. continuous = danno al secondo (raggi, pozze). */
function hurtPlayer(state: GameState, amount: number, continuous: boolean, dt = 0) {
  const p = state.player;
  if (continuous) {
    if (p.invincibleTimer > 0 && p.invincibleTimer > 1.0) return; // invulnerabilita' lunga (revive)
    p.hp -= Math.max(amount * 0.25, amount - p.armor * 0.5) * dt; blameBoss(state);
  } else {
    if (p.invincibleTimer > 0) return;
    if (p.shieldHits > 0) { p.shieldHits--; p.invincibleTimer = 0.5; shieldPulse(state); return; }
    p.hp -= Math.max(1, amount - p.armor); blameBoss(state);
    p.invincibleTimer = 0.6;
    state.screenShake = Math.max(state.screenShake, 0.35);
    spawnParticles(state, p.pos, '#ff3355', 8);
    playShoot('hit');
  }
  if (p.hp <= 0 && p.hasRevive) { p.hp = p.maxHp * 0.5; p.hasRevive = false; p.dustReviveUsed = true; p.invincibleTimer = 2; spawnParticles(state, p.pos, '#ffffff', 14); }
}

/** Lunghezza attuale di un raggio (le catene e le pergamene si srotolano). */
function beamLength(h: BossHazard): number {
  if (!h.growTime) return h.length;
  return h.length * Math.max(0.02, Math.min(1, (h.t - h.telegraph) / h.growTime));
}

function segDist(px: number, py: number, x1: number, y1: number, a: number, len: number): number {
  const dx = Math.cos(a), dy = Math.sin(a);
  const t = Math.max(0, Math.min(len, (px - x1) * dx + (py - y1) * dy));
  return Math.hypot(px - (x1 + dx * t), py - (y1 + dy * t));
}

// ---------------------------------------------------------------------------
// Mosse condivise (costruttori)
// ---------------------------------------------------------------------------
function beamFromBoss(c: MoveCtx, o: { angle: number; telegraph: number; active: number; width: number; length?: number; dps?: number; burst?: number; style: HazardStyle; color: string; sweep?: number; trackTelegraph?: boolean; trackActive?: number; pull?: number; grow?: number }) {
  return addHazard(c.state, {
    kind: 'beam', style: o.style, color: o.color, x: c.boss.pos.x, y: c.boss.pos.y, followBoss: c.boss.id,
    angle: o.angle, length: o.length ?? 1700, width: o.width, sweep: o.sweep ?? 0,
    trackTelegraph: o.trackTelegraph ?? false, trackActive: o.trackActive ?? 0, pull: o.pull ?? 0, growTime: o.grow ?? 0,
    telegraph: o.telegraph * c.tele, active: o.active,
    damage: o.dps ?? o.burst ?? 0, continuous: o.dps !== undefined,
  });
}

function strikeZone(c: MoveCtx, x: number, y: number, r: number, telegraph: number, style: HazardStyle, color: string, opts: { linger?: number; dps?: number; burst?: number } = {}) {
  return addHazard(c.state, {
    kind: 'circle', style, color, x, y, radius: r, telegraph: telegraph * c.tele,
    active: opts.linger ?? 0.25, damage: opts.dps ?? opts.burst ?? c.dmg, continuous: opts.dps !== undefined,
  });
}

function lineStrike(c: MoveCtx, cx: number, cy: number, a: number, length: number, width: number, telegraph: number, style: HazardStyle, color: string, burst?: number) {
  // linea centrata in (cx, cy)
  return addHazard(c.state, {
    kind: 'beam', style, color, x: cx - Math.cos(a) * length / 2, y: cy - Math.sin(a) * length / 2,
    angle: a, length, width, telegraph: telegraph * c.tele, active: 0.3, damage: burst ?? c.dmg * 1.1,
  });
}

// Ogni anello ha sempre almeno 3 varchi (larghi almeno 0,8 rad): si puo' sempre schivare
function shockRing(c: MoveCtx, speed: number, width: number, gapSize: number, color: string, style: HazardStyle, gapAngle = Math.random() * TAU, gapCount = 3) {
  gapCount = Math.max(3, gapCount); gapSize = Math.max(0.8, gapSize);
  return addHazard(c.state, {
    kind: 'ring', style, color, x: c.boss.pos.x, y: c.boss.pos.y, radius: c.boss.radius * 0.6,
    ringSpeed: speed * c.speedMul, width, gapAngle, gapSize, gapCount, maxRadius: 1300,
    telegraph: 0.35, active: 6, damage: c.dmg,
  });
}

function dashAt(c: MoveCtx, delay: number, speed = 820) {
  const a = c.aim();
  const d = Math.min(900, dist(c.boss.pos, c.state.player.pos) + 160);
  addHazard(c.state, { kind: 'beam', style: 'dash', color: '#ff3b5c', x: c.boss.pos.x, y: c.boss.pos.y, followBoss: c.boss.id, angle: a, length: d, width: c.boss.radius * 1.4, telegraph: delay * c.tele, active: 0.01, damage: 0, harmless: true });
  c.ai.anchor = Math.max(c.ai.anchor, delay * c.tele);
  const own = !isChristmasType(c.boss.type); // i mini boss di Natale hanno gia' le loro pose
  if (own) pose(c, 'shake', delay * c.tele);
  c.at(delay * c.tele, () => {
    const s = speed * c.speedMul;
    if (own) pose(c, 'lunge', d / s + 0.12, a);
    c.ai.dash = { vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: d / s };
    playShoot('boss_roar');
  });
}

function radialBurst(c: MoveCtx, count: number, speed: number, color: string, offset = 0, radius = 7) {
  for (let i = 0; i < count; i++) bullet(c.state, c.boss.pos.x, c.boss.pos.y, offset + (i / count) * TAU, speed * c.speedMul, c.dmg * 0.55, color, radius);
}

function spiral(c: MoveCtx, arms: number, duration: number, rate: number, speed: number, spin: number, color: string) {
  const total = Math.floor(duration * rate);
  const base = Math.random() * TAU;
  for (let k = 0; k < total; k++) {
    c.at(k / rate, () => {
      for (let a = 0; a < arms; a++) bullet(c.state, c.boss.pos.x, c.boss.pos.y, base + (a / arms) * TAU + k * spin, speed * c.speedMul, c.dmg * 0.5, color, 7);
      if (k % 3 === 0) playShoot('boss_bolt');
    });
  }
}

function predicted(state: GameState, t: number): Vector2 {
  return { x: state.player.pos.x + state.player.vel.x * t, y: state.player.pos.y + state.player.vel.y * t };
}


// ---------------------------------------------------------------------------
// Mosse aggiuntive (boss 3-8). Ognuna ha un preavviso visibile e almeno un varco sicuro.
// ---------------------------------------------------------------------------
/** Muro che avanza: file di linee parallele che scattano una dopo l'altra, con un corridoio libero */
function wallSweep(c: MoveCtx, style: HazardStyle, color: string, opts: { rows?: number; spacing?: number; delay?: number; width?: number; angle?: number } = {}) {
  const rows = opts.rows ?? 9, spacing = opts.spacing ?? 120, delay = opts.delay ?? 0.16;
  const a = opts.angle ?? (Math.random() < 0.5 ? 0 : Math.PI / 2); // direzione delle linee
  const nx = -Math.sin(a), ny = Math.cos(a);
  const p = c.state.player.pos; const half = Math.floor(rows / 2);
  const gap = Math.floor(rnd(-half + 1, half - 1)); // corridoio largo due file
  for (let k = -half; k <= half; k++) {
    if (k === gap || k === gap + 1) continue;
    const step = c.state.player.vel.x * nx + c.state.player.vel.y * ny > 0 ? k + half : half - k; // il muro arriva dal lato verso cui ti muovi
    c.at(step * delay, () => lineStrike(c, p.x + nx * k * spacing, p.y + ny * k * spacing, a, 1700, opts.width ?? 58, 1.0, style, color, c.dmg * 1.15));
  }
  pose(c, 'stomp', 1.0 * c.tele);
  c.at(1.0 * c.tele, () => playShoot('boss_slam'));
  return rows * delay + 1.3;
}

/** Croce di raggi che ruota lentamente intorno al boss (si schiva girandogli intorno o allontanandosi) */
function rotatingCross(c: MoveCtx, n: number, style: HazardStyle, color: string, speed = 0.45, length = 850) {
  const a = Math.random() * TAU; const dir = Math.random() < 0.5 ? 1 : -1;
  c.ai.anchor = 3.6 * c.tele;
  pose(c, 'swell', 1.2 * c.tele); c.at(1.2 * c.tele, () => pose(c, 'turn', 2.4, dir));
  for (let i = 0; i < n; i++) beamFromBoss(c, { angle: a + (i * TAU) / n, telegraph: 1.2, active: 2.4, width: 32, length, dps: c.dmg * 1.3, style, color, sweep: dir * speed });
  c.at(1.2 * c.tele, () => playShoot('boss_beam'));
  return 3.7;
}

/** Ondate di proiettili ad anello con un varco che ruota a ogni ondata */
function gappedRings(c: MoveCtx, waves: number, count: number, speed: number, color: string) {
  pose(c, 'pulse', waves * 0.55, waves);
  let gapA = c.aim() + Math.PI; const turn = (Math.random() < 0.5 ? 1 : -1) * 0.5;
  for (let w = 0; w < waves; w++) c.at(w * 0.55, () => {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU;
      if (Math.abs(Math.atan2(Math.sin(a - gapA), Math.cos(a - gapA))) < 0.45) continue; // varco
      bullet(c.state, c.boss.pos.x, c.boss.pos.y, a, speed * c.speedMul, c.dmg * 0.5, color, 7);
    }
    gapA += turn; playShoot('boss_bolt');
  });
  return waves * 0.55 + 0.4;
}

// ---------------------------------------------------------------------------
// Strumenti delle mosse di Natale: pose del corpo, salti, fendenti, lanci ed eruzioni
// ---------------------------------------------------------------------------
function pose(c: MoveCtx, kind: PoseKind, dur: number, dir = 1) {
  c.ai.pose = { kind, t: 0, dur: Math.max(0.05, dur), dir };
}

/** Salto: il boss vola sul punto (tx, ty); l'ombra a terra segna dove atterra. */
function leap(c: MoveCtx, tx: number, ty: number, dur: number, onLand: () => void) {
  c.ai.leap = { fx: c.boss.pos.x, fy: c.boss.pos.y, tx, ty, t: 0, dur };
  pose(c, 'jump', dur);
  addHazard(c.state, { kind: 'circle', style: 'land', color: '#ffffff', x: tx, y: ty, radius: c.boss.radius + 60, telegraph: dur, active: 0.4, damage: c.dmg * 1.2 });
  c.at(dur, () => {
    c.ai.leap = null; c.boss.pos.x = tx; c.boss.pos.y = ty;
    pose(c, 'squash', 0.45);
    c.state.screenShake = Math.max(c.state.screenShake, 0.55);
    spawnParticles(c.state, c.boss.pos, '#ffffff', 16);
    playShoot('boss_slam');
    onLand();
  });
}

/** Fendente a ventaglio davanti al boss (si schiva uscendo dal ventaglio o allontanandosi). */
function cone(c: MoveCtx, angle: number, radius: number, spread: number, telegraph: number, style: HazardStyle, color: string, damage: number) {
  return addHazard(c.state, {
    kind: 'cone', style, color, x: c.boss.pos.x, y: c.boss.pos.y, followBoss: c.boss.id,
    angle, radius, spread, telegraph: telegraph * c.tele, active: 0.32, damage,
  });
}

/** Oggetto lanciato dal boss che cade sulla zona seguendo una parabola. */
function lob(c: MoveCtx, x: number, y: number, r: number, flight: number, style: HazardStyle, color: string, burst?: number) {
  return addHazard(c.state, {
    kind: 'circle', style, color, x, y, radius: r, fromX: c.boss.pos.x, fromY: c.boss.pos.y,
    telegraph: flight * c.tele, active: 0.3, damage: burst ?? c.dmg,
  });
}

/** Eruzione che corre lungo una linea: spuntoni o colonne che escono dal terreno uno dopo l'altro. */
function eruptLine(c: MoveCtx, ox: number, oy: number, a: number, n: number, spacing: number, step: number, r: number, style: HazardStyle, color: string, start = 0) {
  for (let i = 0; i < n; i++) {
    const x = ox + Math.cos(a) * spacing * (i + 1), y = oy + Math.sin(a) * spacing * (i + 1);
    c.at(start + i * step, () => strikeZone(c, x, y, r, 0.55, style, color, { burst: c.dmg, linger: 0.5 }));
  }
}

/** Proiettile natalizio con forma ed effetti, con la velocita' e il danno del boss. */
function xb(c: MoveCtx, x: number, y: number, a: number, speed: number, dmgK: number, color: string, shape: ProjShape, opts: Parameters<typeof xmasBullet>[8] = {}) {
  return xmasBullet(c.state, x, y, a, speed * c.speedMul, c.dmg * dmgK, color, shape, opts);
}

// ---------------------------------------------------------------------------
// I BOSS
// ---------------------------------------------------------------------------
const BOSS_MOVES: Partial<Record<EnemyType, Move[]>> = {
  // ===== MINI BOSS (tra un boss e l'altro): poche mosse, lente e ben segnalate =====
  // Sentinella (ondata 3): la piu' facile. Raffica a ventaglio lenta e carica in linea retta.
  mini_sentinel: [
    { id: 'volley', weight: 3, run: c => {
      for (let v = 0; v < 2; v++) c.at(v * 0.6, () => { const a = c.aim(); for (let i = -2; i <= 2; i++) bullet(c.state, c.boss.pos.x, c.boss.pos.y, a + i * 0.28, 210, c.dmg * 0.6, '#7ad7ff', 7); pose(c, 'recoil', 0.3, a); playShoot('boss_bolt'); });
      return 1.6;
    } },
    { id: 'charge', weight: 2, run: c => { dashAt(c, 1.1, 620); return 2.2; } },
    // due raggi di scansione che si chiudono come una forbice: si resta in mezzo, dove si fermano
    { id: 'scan', weight: 2.5, run: c => {
      c.ai.anchor = 2.6 * c.tele; pose(c, 'swell', 1.0 * c.tele); const a = c.aim();
      for (const side of [-1, 1]) beamFromBoss(c, { angle: a + side * 1.15, telegraph: 1.0, active: 1.5, width: 20, length: 900, dps: c.dmg * 1.2, style: 'scan', color: '#7ad7ff', sweep: -side * 0.56 });
      c.at(1.0 * c.tele, () => { playShoot('boss_beam'); pose(c, 'shake', 1.4); });
      return 2.7;
    } },
    // sovraccarico: esplosione intorno al corpo e corona di colpi lenti
    { id: 'overload', weight: 2, run: c => {
      c.ai.anchor = 1.4 * c.tele; pose(c, 'swell', 1.2 * c.tele);
      strikeZone(c, c.boss.pos.x, c.boss.pos.y, c.boss.radius + 115, 1.2, 'overload', '#7ad7ff', { burst: c.dmg * 1.1 });
      c.at(1.2 * c.tele, () => { pose(c, 'squash', 0.4); radialBurst(c, 12, 180, '#7ad7ff'); playShoot('boss_slam'); });
      return 1.8;
    } },
  ],
  // Cacciatore (ondata 8): balzo e mine che esplodono intorno al giocatore.
  mini_hunter: [
    { id: 'pounce', weight: 2.5, run: c => { dashAt(c, 0.9, 760); return 1.9; } },
    { id: 'mines', weight: 2.5, run: c => {
      const p = c.state.player.pos;
      for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + Math.random(); const h = strikeZone(c, p.x + Math.cos(a) * 110, p.y + Math.sin(a) * 110, 70, 1.2, 'star', '#ffb347', { burst: c.dmg }); h.fromX = c.boss.pos.x; h.fromY = c.boss.pos.y; }
      pose(c, 'swing', 0.6, Math.random() < 0.5 ? 1 : -1);
      c.at(1.2 * c.tele, () => playShoot('boss_slam'));
      return 1.8;
    } },
    // pungiglione: colpo di coda a ventaglio, poi il veleno corre in linea retta
    { id: 'sting', weight: 2.5, run: c => {
      const a = c.aim(); c.ai.anchor = 1.5 * c.tele; pose(c, 'shake', 0.75 * c.tele);
      cone(c, a, 250, 1.0, 0.8, 'sting', '#ffb347', c.dmg * 1.1);
      c.at(0.75 * c.tele, () => { pose(c, 'swing', 0.45, 1); playShoot('boss_slam'); });
      eruptLine(c, c.boss.pos.x + Math.cos(a) * 200, c.boss.pos.y + Math.sin(a) * 200, a, 5, 85, 0.1, 42, 'sting', '#ffcf5c', 0.5 * c.tele);
      return 2.0;
    } },
    // balzo sul giocatore: l'ombra segna dove atterra
    { id: 'leap', weight: 2, run: c => {
      const p = predicted(c.state, 0.35);
      leap(c, p.x, p.y, 1.0, () => { radialBurst(c, 10, 190, '#ffb347'); });
      return 1.9;
    } },
  ],
  // Guardiano (ondata 13): croce di 4 raggi fissi e anelli d'inchiostro con un varco.
  mini_warden: [
    { id: 'cross', weight: 2.5, run: c => {
      c.ai.anchor = 2.2 * c.tele; const a = Math.random() * TAU; pose(c, 'swell', 1.2 * c.tele);
      for (let i = 0; i < 4; i++) beamFromBoss(c, { angle: a + (i * TAU) / 4, telegraph: 1.2, active: 0.9, width: 30, length: 650, dps: c.dmg * 1.4, style: 'void', color: '#d08cff' });
      c.at(1.2 * c.tele, () => playShoot('boss_beam'));
      return 2.4;
    } },
    { id: 'rings', weight: 2, run: c => gappedRings(c, 2, 18, 170, '#c45cff') },
    { id: 'charge', weight: 1.5, run: c => { dashAt(c, 1.0, 700); return 2.0; } },
    // tre bolle d'inchiostro lanciate intorno al giocatore: restano a terra qualche secondo
    { id: 'ink_lob', weight: 2, run: c => {
      const p = predicted(c.state, 0.5), a0 = Math.random() * TAU;
      for (let i = 0; i < 3; i++) c.at(i * 0.18, () => {
        const a = a0 + i * TAU / 3, h = strikeZone(c, p.x + Math.cos(a) * 120, p.y + Math.sin(a) * 120, 88, 1.0, 'ink', '#6b3fd4', { linger: 3.2, dps: c.dmg * 0.6 });
        h.fromX = c.boss.pos.x; h.fromY = c.boss.pos.y; pose(c, 'recoil', 0.18, c.aim()); playShoot('acid');
      });
      return 1.7;
    } },
  ],
  // Mietitore (ondata 18): falce di 2 raggi rotanti, ragnatela, fendenti e carica.
  mini_reaper: [
    { id: 'scythe', weight: 2.5, run: c => rotatingCross(c, 2, 'rift', '#ff5577', 0.5, 600) },
    // ragnatela: 6 fili tesi dal punto del giocatore, poi altri 6 negli spazi rimasti liberi
    { id: 'web', weight: 2, run: c => {
      const p = predicted(c.state, 0.3), a0 = Math.random() * TAU;
      const threads = (rot: number) => { for (let i = 0; i < 6; i++) addHazard(c.state, { kind: 'beam', style: 'web', color: '#ff7799', x: p.x, y: p.y, angle: a0 + rot + i * TAU / 6, length: 350, width: 24, telegraph: 1.0 * c.tele, active: 0.35, damage: c.dmg }); };
      threads(0); pose(c, 'shake', 0.9 * c.tele);
      c.at(1.0 * c.tele, () => { playShoot('void_lance'); threads(TAU / 12); pose(c, 'shake', 0.9 * c.tele); });
      c.at(2.0 * c.tele, () => playShoot('void_lance'));
      return 2.5;
    } },
    // due fendenti di falce, il secondo dall'altro lato
    { id: 'slash', weight: 2.5, run: c => {
      c.ai.anchor = 1.7 * c.tele;
      for (const k of [0, 1]) c.at(k * 0.6 * c.tele, () => {
        cone(c, c.aim() + (k ? 0.35 : -0.35), 275, 1.5, 0.75, 'slash', '#ff5577', c.dmg * 1.15);
        c.at(0.7 * c.tele, () => { pose(c, 'swing', 0.4, k ? -1 : 1); playShoot('arc_slash'); });
      });
      pose(c, 'shake', 0.6 * c.tele);
      return 2.0;
    } },
    { id: 'charge', weight: 1.5, run: c => { dashAt(c, 0.9, 820); return 1.9; } },
  ],

  // DISTRUTTORE DI PIANETI: raggio di metallo fuso, raffiche rosse, sonde, corridoio di raggi
  boss_death_star: [
    { id: 'superlaser', weight: 3, run: c => {
      c.ai.anchor = 2.6 * c.tele; pose(c, 'swell', 1.4 * c.tele);
      playShoot('boss_charge');
      beamFromBoss(c, { angle: c.aim(), telegraph: 1.4, active: 1.15, width: 64 + Math.min(c.tier, 6) * 5, dps: c.dmg * 2.4, style: 'superlaser', color: '#ff9a3c', trackTelegraph: true, sweep: c.enraged ? (Math.random() < 0.5 ? -0.45 : 0.45) : 0 });
      c.at(1.4 * c.tele, () => { playShoot('boss_beam'); c.state.screenShake = 0.6; pose(c, 'recoil', 0.9, c.aim()); });
      return 2.7;
    } },
    { id: 'turbolaser', weight: 3, run: c => {
      const volleys = c.enraged ? 5 : 3;
      for (let v = 0; v < volleys; v++) c.at(v * 0.38, () => {
        const a = c.aim(); const n = Math.min(7, 5 + Math.floor(c.tier / 3)); // varchi tra i colpi abbastanza larghi da passarci
        for (let i = 0; i < n; i++) bullet(c.state, c.boss.pos.x, c.boss.pos.y, a + (i - (n - 1) / 2) * 0.2, 340 * c.speedMul, c.dmg * 0.5, '#ff4040', 6);
        pose(c, 'recoil', 0.28, a); playShoot('boss_bolt');
      });
      return volleys * 0.38 + 0.4;
    } },
    { id: 'squadron', weight: 1.5, run: c => { pose(c, 'pulse', 0.8, 2); summon(c.state, c.boss, 'imperial_probe', 3 + Math.floor(c.tier / 3)); playShoot('boss_roar'); return 0.8; } },
    { id: 'trench', weight: 2, phase2Only: true, run: c => {
      const a = Math.random() < 0.5 ? 0 : Math.PI / 2; const nx = -Math.sin(a), ny = Math.cos(a);
      const gap = Math.floor(rnd(-2, 3));
      pose(c, 'swell', 1.3 * c.tele); playShoot('boss_charge');
      for (let k = -3; k <= 3; k++) {
        if (k === gap) continue;
        const cx = c.state.player.pos.x + nx * k * 130, cy = c.state.player.pos.y + ny * k * 130;
        lineStrike(c, cx, cy, a, 2600, 56, 1.3, 'superlaser', '#ff9a3c', c.dmg * 1.4);
      }
      c.at(1.3 * c.tele, () => playShoot('boss_beam'));
      return 2.0;
    } },
  ],

  // REGINA DELL'ALVEARE: acido, balzi, uova/parassiti, coda, urlo
  boss_xenomorph: [
    { id: 'acid', weight: 3, run: c => {
      const n = c.enraged ? 5 : 3;
      for (let i = 0; i < n; i++) c.at(i * 0.2, () => {
        const p = predicted(c.state, 0.7 + i * 0.1);
        const glob = strikeZone(c, p.x + rnd(-70, 70), p.y + rnd(-70, 70), 72, 0.85, 'acid', '#8cff3a', { linger: 3.0, dps: c.dmg * 0.9 });
        glob.fromX = c.boss.pos.x; glob.fromY = c.boss.pos.y; // sputo che vola in arco
        pose(c, 'recoil', 0.2, c.aim()); playShoot('acid');
      });
      return n * 0.2 + 0.9;
    } },
    { id: 'pounce', weight: 3, run: c => {
      // balzi a catena: 2 (3 nella seconda fase), ognuno mirato dove si trova il giocatore
      const jumps = c.enraged ? 3 : 2;
      dashAt(c, 0.7, 900);
      for (let k = 1; k < jumps; k++) c.at(k * 1.25 * c.tele, () => dashAt(c, 0.5, 1000));
      return jumps * 1.25 + 0.4;
    } },
    { id: 'acid_spray', weight: 2.5, run: c => {
      const volleys = c.enraged ? 4 : 3;
      for (let v = 0; v < volleys; v++) c.at(v * 0.32, () => {
        const a = c.aim(); const n = Math.min(9, 7 + Math.floor(c.tier / 3));
        for (let i = 0; i < n; i++) bullet(c.state, c.boss.pos.x, c.boss.pos.y, a + (i - (n - 1) / 2) * 0.2 + (v % 2) * 0.1, 300 * c.speedMul, c.dmg * 0.55, '#8cff3a', 8);
        pose(c, 'recoil', 0.26, a); playShoot('acid');
      });
      return volleys * 0.32 + 0.4;
    } },
    { id: 'brood', weight: 1.5, run: c => { pose(c, 'pulse', 0.9, 3); summon(c.state, c.boss, 'parasite', 3 + Math.floor(c.tier / 2)); playShoot('boss_roar'); return 0.8; } },
    { id: 'tail', weight: 2, run: c => {
      c.ai.anchor = 1.35 * c.tele;
      strikeZone(c, c.boss.pos.x, c.boss.pos.y, c.boss.radius + 115, 1.3, 'tail', '#c8ff9a', { burst: c.dmg * 1.1 });
      pose(c, 'shake', 1.05 * c.tele);
      c.at(1.05 * c.tele, () => pose(c, 'spin', 0.5));
      c.at(1.25 * c.tele, () => playShoot('boss_slam'));
      return 1.5;
    } },
    { id: 'screech', weight: 2, phase2Only: true, run: c => {
      playShoot('boss_roar'); pose(c, 'pulse', 1.8, 3);
      const base = Math.random() * TAU; const turn = Math.random() < 0.5 ? 0.4 : -0.4;
      for (let k = 0; k < 3; k++) c.at(k * 0.6, () => shockRing(c, 290, 26, 0.9, '#b6ff6a', 'screech', base + k * turn));
      return 1.8;
    } },
  ],

  // CTHULHU: tentacoli, onde di follia, occhi, spirale degli abissi
  boss_cthulhu: [
    { id: 'tentacles', weight: 3, run: c => {
      const n = 4 + Math.floor(c.tier / 2) + (c.enraged ? 2 : 0);
      for (let i = 0; i < n; i++) c.at(i * 0.16, () => {
        const p = c.state.player.pos;
        lineStrike(c, p.x + rnd(-150, 150), p.y + rnd(-150, 150), Math.random() * Math.PI, 460, 48, 0.95, 'tentacle', '#2bd48a', c.dmg * 1.2);
      });
      pose(c, 'stomp', 0.95 * c.tele);
      c.at(0.95 * c.tele, () => playShoot('boss_slam'));
      return n * 0.16 + 1.1;
    } },
    { id: 'madness', weight: 2.5, run: c => {
      // 3 varchi uguali e alla stessa distanza (120 gradi); ogni anello successivo ruota di poco,
      // cosi' basta spostarsi un po' per passare dal varco di un anello a quello del successivo
      const n = c.enraged ? 4 : 3; pose(c, 'pulse', n * 0.75, n);
      // varchi piu' larghi, rotazione piu' lenta e danno ridotto: era di gran lunga l'attacco che uccideva di piu'
      // (nelle partite simulate quasi tutto il danno subito contro Cthulhu veniva da qui)
      const base = Math.random() * TAU; const turn = Math.random() < 0.5 ? 0.3 : -0.3;
      for (let i = 0; i < n; i++) c.at(i * 0.75, () => { const r = shockRing(c, 240, 24, 1.0, '#41f2a6', 'eldritch', base + i * turn, 3); r.damage = c.dmg * 0.7; playShoot('gravity_waves'); });
      return n * 0.75 + 0.6;
    } },
    { id: 'eyes', weight: 2, run: c => {
      pose(c, 'shake', 1.7);
      for (let i = 0; i < 5; i++) c.at(i * 0.35, () => { strikeZone(c, c.state.player.pos.x, c.state.player.pos.y, 80, 0.95, 'eye', '#ffe66b', { burst: c.dmg }); });
      return 2.6;
    } },
    { id: 'deep_spiral', weight: 2, run: c => { pose(c, 'pulse', 1.8, 4); spiral(c, c.enraged ? 3 : 2, 1.8, 9, 190, 0.32, '#3cf0a0'); return 2.0; } },
    // NUOVA: marea di tentacoli che avanza, con un corridoio libero
    { id: 'tidal', weight: 2.5, run: c => wallSweep(c, 'tentacle', '#2bd48a') },
  ],

  // CUBO ASSIMILATORE: raggio traente, droni, griglia laser, adattamento
  boss_borg_cube: [
    { id: 'tractor', weight: 3, run: c => {
      // mira durante il preavviso, poi il raggio resta FERMO: basta spostarsi di lato
      c.ai.anchor = 2.9 * c.tele; pose(c, 'swell', 1.1 * c.tele);
      beamFromBoss(c, { angle: c.aim(), telegraph: 1.1, active: 1.6, width: 90, length: 1100, dps: c.dmg * 0.9, style: 'tractor', color: '#4dff9a', trackTelegraph: true });
      c.at(1.1 * c.tele, () => playShoot('boss_beam'));
      return 3.0;
    } },
    { id: 'drones', weight: 2, run: c => { pose(c, 'pulse', 0.8, 2); summon(c.state, c.boss, 'drone_sentinel', 4 + Math.floor(c.tier / 2)); playShoot('boss_charge'); return 0.8; } },
    { id: 'grid', weight: 3, run: c => {
      const p = c.state.player.pos; const off = rnd(-60, 60);
      pose(c, 'turn', 1.15 * c.tele); playShoot('boss_charge');
      for (let k = -2; k <= 2; k++) {
        lineStrike(c, p.x + k * 175 + off, p.y, Math.PI / 2, 1400, 30, 1.15, 'grid', '#5cff8c', c.dmg * 1.2);
        lineStrike(c, p.x, p.y + k * 175 + off, 0, 1400, 30, 1.15, 'grid', '#5cff8c', c.dmg * 1.2);
      }
      c.at(1.15 * c.tele, () => playShoot('boss_beam'));
      return 1.8;
    } },
    { id: 'adapt', weight: 2, phase2Only: true, run: c => {
      c.ai.shield = 4.5; pose(c, 'pulse', 4.4, 6);
      playShoot('energy_shield');
      for (let i = 0; i < 6; i++) c.at(i * 0.7, () => { radialBurst(c, 16 + c.tier, 210, '#5cff8c', i * 0.2); playShoot('boss_bolt'); });
      return 4.5;
    } },
    // NUOVA: croce di raggi da taglio che ruota lentamente
    { id: 'cutting_cross', weight: 2.5, run: c => rotatingCross(c, 4, 'grid', '#5cff8c', 0.4) },
  ],

  // KRAKEN SPAZIALE: pioggia di tentacoli, inchiostro, gorgo, tentacoli rotanti
  boss_space_kraken: [
    { id: 'rain', weight: 3, run: c => {
      const n = 7 + c.tier + (c.enraged ? 4 : 0);
      for (let i = 0; i < n; i++) c.at(i * 0.11, () => {
        const p = c.state.player.pos; const a = Math.random() * TAU, r = Math.random() < 0.3 ? 0 : rnd(40, 320);
        strikeZone(c, p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, 60, 0.9, 'tentacle', '#c45cff', { burst: c.dmg });
      });
      pose(c, 'stomp', 0.9 * c.tele);
      c.at(0.9 * c.tele, () => playShoot('boss_slam'));
      return n * 0.11 + 1.0;
    } },
    { id: 'ink', weight: 2, run: c => {
      const p = c.state.player.pos;
      for (let i = 0; i < 3; i++) { const h = strikeZone(c, p.x + rnd(-200, 200), p.y + rnd(-200, 200), 140, 0.7, 'ink', '#6b3fd4', { linger: 4.5, dps: c.dmg * 0.55 }); h.fromX = c.boss.pos.x; h.fromY = c.boss.pos.y; }
      pose(c, 'recoil', 0.4, c.aim());
      playShoot('acid');
      return 1.2;
    } },
    { id: 'whirlpool', weight: 2.5, run: c => {
      c.ai.anchor = 3.2 * c.tele; pose(c, 'turn', 3.2);
      addHazard(c.state, { kind: 'well', style: 'whirlpool', color: '#8f5cff', x: c.boss.pos.x, y: c.boss.pos.y, followBoss: c.boss.id, radius: 420, pull: 120, telegraph: 0.5, active: 3.0, damage: 0, harmless: true });
      spiral(c, 2, 2.8, 6, 170, 0.45, '#d58cff');
      playShoot('stellar_blackhole');
      return 3.3;
    } },
    { id: 'sweep', weight: 2, run: c => {
      const a = c.aim(); const dir = Math.random() < 0.5 ? 1 : -1;
      const n = c.enraged ? 3 : 2;
      for (let i = 0; i < n; i++) beamFromBoss(c, { angle: a - dir * 1.0 + (i * TAU) / n, telegraph: 0.8, active: 1.7, width: 42, length: 560, dps: c.dmg * 1.4, style: 'tentacle', color: '#c45cff', sweep: dir * 0.7 });
      c.ai.anchor = 2.5 * c.tele; pose(c, 'shake', 0.8 * c.tele); c.at(0.8 * c.tele, () => pose(c, 'swing', 1.7, dir));
      return 2.6;
    } },
    // NUOVE: muro di inchiostro che avanza e anelli di bolle con un varco
    { id: 'ink_wall', weight: 2.5, run: c => wallSweep(c, 'tentacle', '#c45cff', { angle: c.aim() + Math.PI / 2 }) },
    { id: 'bubble_rings', weight: 2, run: c => gappedRings(c, c.enraged ? 6 : 4, 22, 190, '#d58cff') },
  ],

  // DIVORATORE DI GALASSIE: buco nero, braccia a spirale, raggi cosmici, pioggia di stelle
  boss_galaxy_devourer: [
    { id: 'blackhole', weight: 3, run: c => {
      const p = predicted(c.state, 0.6); pose(c, 'swell', 1.0);
      addHazard(c.state, { kind: 'well', style: 'blackhole', color: '#b15cff', x: p.x, y: p.y, radius: 300, pull: 175, telegraph: 0.8, active: 3.6, damage: c.dmg * 1.6, continuous: true });
      playShoot('stellar_blackhole');
      return 2.2;
    } },
    { id: 'galaxy', weight: 3, run: c => { pose(c, 'turn', 2.6); spiral(c, c.enraged ? 4 : 3, 2.6, 10, 200, 0.22, '#ff7ad9'); return 2.8; } },
    { id: 'cosmic_ray', weight: 2.5, run: c => {
      const n = c.enraged ? 4 : 2; const a = c.aim(); const dir = Math.random() < 0.5 ? 1 : -1;
      c.ai.anchor = 4.2 * c.tele; pose(c, 'swell', 1.0 * c.tele); c.at(1.0 * c.tele, () => pose(c, 'pulse', 3.0, 5));
      for (let i = 0; i < n; i++) beamFromBoss(c, { angle: a + (i * TAU) / n + dir * 0.6, telegraph: 1.0, active: 3.0, width: 38, length: 950, dps: c.dmg * 1.6, style: 'cosmic', color: '#d9a3ff', sweep: dir * 0.42 });
      c.at(1.0 * c.tele, () => playShoot('boss_beam'));
      return 4.2;
    } },
    { id: 'starfall', weight: 2, run: c => {
      pose(c, 'pulse', 1.6, 4);
      const n = 10 + c.tier;
      for (let i = 0; i < n; i++) c.at(i * 0.12, () => {
        const p = c.state.player.pos;
        strikeZone(c, p.x + rnd(-300, 300), p.y + rnd(-300, 300), 55, 0.8, 'star', '#ffd76b', { burst: c.dmg });
        if (i % 3 === 0) playShoot('meteor');
      });
      return n * 0.12 + 0.9;
    } },
    // croce gravitazionale rotante e corsie di comete
    { id: 'gravity_cross', weight: 2.5, run: c => rotatingCross(c, 3, 'cosmic', '#d9a3ff', 0.4, 900) },
    // comete in corsie parallele, una dopo l'altra: due corsie vicine restano libere
    { id: 'comet_lanes', weight: 2.5, run: c => {
      const a = Math.random() * TAU, dx = Math.cos(a), dy = Math.sin(a), p = { ...c.state.player.pos };
      const gap = Math.floor(rnd(-2, 2)), W = 112;
      pose(c, 'swell', 1.1 * c.tele); playShoot('boss_charge');
      for (let k = -3; k <= 3; k++) {
        if (k === gap || k === gap + 1) continue;
        c.at((k + 3) * 0.09, () => addHazard(c.state, { kind: 'beam', style: 'comet', color: '#ffb35c', x: p.x - dx * 800 - dy * k * W, y: p.y - dy * 800 + dx * k * W, angle: a, length: 1600, width: 72, telegraph: 1.1 * c.tele, active: 0.62, growTime: 0.5, damage: c.dmg * 1.2 }));
      }
      c.at(1.1 * c.tele, () => { playShoot('meteor'); pose(c, 'recoil', 0.5, a); c.state.screenShake = Math.max(c.state.screenShake, 0.4); });
      return 2.4;
    } },
  ],

  // IMPERATORE DEL VUOTO: lance, nova oscura, giudizio a croce, teletrasporto
  boss_void_emperor: [
    { id: 'lances', weight: 3, run: c => {
      const n = c.enraged ? 5 : 3; const a = c.aim();
      c.ai.anchor = 1.2 * c.tele; pose(c, 'swell', 0.8 * c.tele); c.at(0.8 * c.tele, () => pose(c, 'recoil', 0.4, a));
      for (let i = 0; i < n; i++) beamFromBoss(c, { angle: a + (i - (n - 1) / 2) * 0.32, telegraph: 0.8, active: 0.3, width: 34, burst: c.dmg * 1.3, style: 'void', color: '#ff4dff' });
      c.at(0.8 * c.tele, () => playShoot('void_lance'));
      return 1.4;
    } },
    { id: 'nova', weight: 2.5, run: c => {
      c.ai.anchor = 1.8 * c.tele; pose(c, 'swell', 1.2 * c.tele); c.at(1.2 * c.tele, () => pose(c, 'squash', 0.5));
      strikeZone(c, c.boss.pos.x, c.boss.pos.y, c.boss.radius + 80, 1.2, 'nova', '#ff4dff', { burst: c.dmg * 1.4 });
      c.at(1.2 * c.tele, () => { shockRing(c, 330, 30, 1.0, '#ff7aff', 'nova'); playShoot('antimatter_bomb'); c.state.screenShake = 0.5; });
      return 2.0;
    } },
    { id: 'judgment', weight: 3, run: c => {
      const cross = (rot: number) => { const p = c.state.player.pos; lineStrike(c, p.x, p.y, Math.PI / 4 + rot, 1100, 46, 1.0, 'void', '#ffb3ff', c.dmg * 1.3); lineStrike(c, p.x, p.y, -Math.PI / 4 + rot, 1100, 46, 1.0, 'void', '#ffb3ff', c.dmg * 1.3); };
      cross(0); pose(c, 'stomp', 1.0 * c.tele); playShoot('boss_charge');
      if (c.enraged) c.at(0.55, () => cross(Math.PI / 4));
      return c.enraged ? 2.0 : 1.5;
    } },
    { id: 'teleport', weight: 2, run: c => {
      // sparisce in un vortice e ricompare vicino al giocatore: il varco si apre prima che arrivi
      const a = Math.random() * TAU; const p = c.state.player.pos; const to = { x: p.x + Math.cos(a) * 280, y: p.y + Math.sin(a) * 280 };
      pose(c, 'vanish', 0.4); c.ai.anchor = 1.5; playShoot('cryo_lance');
      addFx(c.state, 'warp', to.x, to.y, { color: '#ff4dff', size: c.boss.radius, dur: 1.1 });
      c.at(0.4, () => pose(c, 'hidden', 0.2));
      c.at(0.55, () => { c.boss.pos = { ...to }; pose(c, 'appear', 0.35); spawnParticles(c.state, c.boss.pos, '#ffffff', 14); });
      c.at(1.0, () => { radialBurst(c, 16 + c.tier, 240, '#ff7aff'); pose(c, 'squash', 0.35); playShoot('boss_bolt'); });
      if (c.enraged) c.at(1.4, () => radialBurst(c, 16 + c.tier, 240, '#ff7aff', Math.PI / (16 + c.tier)));
      return 1.9;
    } },
    // cerchio di lame, cloni d'ombra che caricano, sipario di lance (prima orizzontale poi verticale)
    // lame sospese in cerchio intorno al giocatore: scattano una dopo l'altra attraverso il centro
    { id: 'blade_circle', weight: 2.5, run: c => {
      const n = c.enraged ? 8 : 6, R = 340, p = { ...c.state.player.pos }, a0 = Math.random() * TAU;
      pose(c, 'swing', 1.0 * c.tele, Math.random() < 0.5 ? 1 : -1); playShoot('boss_charge');
      for (let i = 0; i < n; i++) {
        const a = a0 + (i / n) * TAU;
        addHazard(c.state, { kind: 'beam', style: 'blade', color: '#ff4dff', x: p.x + Math.cos(a) * R, y: p.y + Math.sin(a) * R, angle: a + Math.PI, length: R * 2, width: 26, telegraph: (1.05 + i * 0.13) * c.tele, active: 0.3, growTime: 0.12, damage: c.dmg * 1.1 });
        c.at((1.05 + i * 0.13) * c.tele, () => playShoot('void_lance'));
      }
      return 1.05 + n * 0.13 + 0.8;
    } },
    { id: 'shadow_clones', weight: 2, run: c => {
      dashAt(c, 0.9, 850);
      c.at(1.5 * c.tele, () => dashAt(c, 0.75, 900));
      c.at(3.0 * c.tele, () => dashAt(c, 0.75, 950));
      return 4.3;
    } },
    { id: 'lance_curtain', weight: 2, run: c => {
      pose(c, 'swing', 0.9, 1);
      wallSweep(c, 'void', '#ffb3ff', { angle: 0, rows: 7, spacing: 140, delay: 0.12 });
      c.at(1.9, () => { wallSweep(c, 'void', '#ffb3ff', { angle: Math.PI / 2, rows: 7, spacing: 140, delay: 0.12 }); });
      return 3.6;
    } },
  ],

  // ORRORE COSMICO (boss finale): sguardi, squarci, tempesta di occhi, evocazioni + mosse degli altri boss
  boss_cosmic_horror: [
    { id: 'gaze', weight: 3, run: c => {
      const n = c.enraged ? 4 : 3; const a = c.aim();
      c.ai.anchor = 3.4 * c.tele; pose(c, 'shake', 1.0 * c.tele); c.at(1.0 * c.tele, () => pose(c, 'recoil', 0.6, c.aim()));
      for (let i = 0; i < n; i++) beamFromBoss(c, { angle: a + (i - (n - 1) / 2) * 0.7, telegraph: 1.0, active: 2.3, width: 26, length: 1200, dps: c.dmg * 1.3, style: 'gaze', color: '#ffe23d', trackTelegraph: true });
      c.at(1.0 * c.tele, () => playShoot('boss_beam'));
      return 3.4;
    } },
    { id: 'tear', weight: 2.5, run: c => {
      const n = 5 + Math.floor(c.tier / 3); pose(c, 'swing', 1.2 * c.tele, Math.random() < 0.5 ? 1 : -1);
      for (let i = 0; i < n; i++) c.at(i * 0.12, () => { const p = c.state.player.pos; lineStrike(c, p.x + rnd(-260, 260), p.y + rnd(-260, 260), Math.random() * Math.PI, 700, 30, 1.2, 'rift', '#ffef7a', c.dmg * 1.3); });
      c.at(1.2 * c.tele, () => playShoot('ion_storm'));
      return n * 0.12 + 1.4;
    } },
    { id: 'eyestorm', weight: 2.5, run: c => {
      const waves = c.enraged ? 6 : 4; const n = 18 + c.tier; pose(c, 'pulse', waves * 0.45, waves);
      for (let w = 0; w < waves; w++) c.at(w * 0.45, () => { radialBurst(c, n, 210, w % 2 ? '#ffd23d' : '#ff9a3d', (w % 2) * Math.PI / n, 8); playShoot('boss_bolt'); });
      return waves * 0.45 + 0.5;
    } },
    { id: 'spawn', weight: 1.5, run: c => {
      pose(c, 'swell', 0.9); summon(c.state, c.boss, 'void_stinger', 3); summon(c.state, c.boss, 'nebula_wraith', 2); if (c.enraged) summon(c.state, c.boss, 'kamikaze', 4);
      playShoot('boss_roar'); return 1.0;
    } },
    { id: 'abyss', weight: 2, phase2Only: true, run: c => {
      const p = predicted(c.state, 0.6); pose(c, 'swell', 1.0);
      addHazard(c.state, { kind: 'well', style: 'blackhole', color: '#ffcf3d', x: p.x, y: p.y, radius: 280, pull: 160, telegraph: 0.8, active: 3.0, damage: c.dmg * 1.5, continuous: true });
      const ab = Math.random() * TAU;
      for (let i = 0; i < 3; i++) c.at(0.4 + i * 0.7, () => shockRing(c, 250, 24, 1.0, '#ffe23d', 'eldritch', ab + i * 0.35));
      playShoot('stellar_blackhole');
      return 2.6;
    } },
    // corona di sguardi rotante, spirale di occhi, anelli di occhi con varco
    { id: 'eye_crown', weight: 2.5, run: c => rotatingCross(c, 5, 'gaze', '#ffe23d', 0.35, 800) },
    // occhi che si aprono lungo bracci a spirale intorno al giocatore; per ultimo quello al centro
    { id: 'eye_spiral', weight: 2.5, run: c => {
      const arms = c.enraged ? 3 : 2, steps = 7, p = { ...c.state.player.pos }, a0 = Math.random() * TAU, dir = Math.random() < 0.5 ? 1 : -1;
      pose(c, 'pulse', 1.6, 4);
      for (let s = 0; s < steps; s++) c.at(s * 0.14, () => {
        for (let m = 0; m < arms; m++) { const a = a0 + (m / arms) * TAU + dir * s * 0.55, d = 105 + s * 48; strikeZone(c, p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, 56, 0.95, 'eye', '#ffe23d', { burst: c.dmg }); }
      });
      for (const t of [0.95, 1.4]) c.at(t * c.tele, () => playShoot('boss_slam'));
      c.at(steps * 0.14 + 0.35, () => strikeZone(c, p.x, p.y, 92, 1.0, 'eye', '#ff9a3d', { burst: c.dmg * 1.2 }));
      return steps * 0.14 + 1.8;
    } },
    { id: 'eye_rings', weight: 2, run: c => gappedRings(c, c.enraged ? 7 : 5, 26, 200, '#ffd23d') },
  ],
  // =====================================================================
  // EVENTO DI NATALE: mosse tutte diverse da quelle degli altri boss, con animazioni proprie
  // =====================================================================
  // Schiaccianoci Corazzato (mini, ondata 3): fila di soldatini, salto schiaccianoci, trottola di sciabole.
  mini_nutcracker: [
    { id: 'toy_volley', weight: 3, run: c => {
      // tre file di tappi sparati in parallelo, come un plotone di soldatini: in ogni fila manca un pezzo
      for (let v = 0; v < 3; v++) c.at(v * 0.6, () => {
        const a = c.aim(); const nx = -Math.sin(a), ny = Math.cos(a);
        const gap = Math.floor(rnd(-3, 3));
        for (let k = -4; k <= 4; k++) {
          if (k === gap || k === gap + 1) continue;
          xb(c, c.boss.pos.x + nx * k * 34, c.boss.pos.y + ny * k * 34, a, 250, 0.55, '#ffd76b', 'cork', { radius: 8, life: 4 });
        }
        pose(c, 'squash', 0.25); playShoot('boss_bolt');
      });
      return 2.4;
    } },
    { id: 'nut_leap', weight: 2.5, run: c => {
      // salta sul giocatore e schiaccia: i gusci di noce schizzano intorno e rallentano
      const p = predicted(c.state, 0.9);
      leap(c, p.x, p.y, 1.0, () => {
        for (let i = 0; i < 10; i++) xb(c, c.boss.pos.x, c.boss.pos.y, (i / 10) * TAU, 330, 0.45, '#8a5a2b', 'nut', { radius: 8, life: 1.6, fx: { spin: 10, drag: 1.6 } });
      });
      return 1.9;
    } },
    { id: 'saber_whirl', weight: 2, run: c => {
      // gira su se stesso come una trottola con due sciabole e avanza lentamente
      const dur = 2.6; const a = c.aim();
      c.ai.anchor = 0.7 * c.tele; pose(c, 'shake', 0.7 * c.tele);
      for (let i = 0; i < 2; i++) beamFromBoss(c, { angle: a + i * Math.PI, telegraph: 0.7, active: dur, width: 24, length: 210, dps: c.dmg * 1.4, style: 'saber', color: '#ffd76b', sweep: 4.2 });
      c.at(0.7 * c.tele, () => {
        pose(c, 'spin', dur);
        const s = 150 * c.speedMul, aa = c.aim();
        c.ai.dash = { vx: Math.cos(aa) * s, vy: Math.sin(aa) * s, t: dur };
        playShoot('boss_beam');
      });
      return 0.7 + dur + 0.2;
    } },
  ],
  // Regalo Mimic (mini, ondata 8): morso con il coperchio, scatole a sorpresa, nastri boomerang.
  mini_gift_mimic: [
    { id: 'lid_chomp', weight: 2.5, run: c => {
      pose(c, 'chomp', 0.8 * c.tele);
      dashAt(c, 0.8, 760);
      c.at(0.8 * c.tele + 0.4, () => { cone(c, c.aim(), 230, 1.5, 0.35, 'bite', '#d58cff', c.dmg * 1.2); pose(c, 'chomp', 0.6); });
      return 2.3;
    } },
    { id: 'jack_in_the_box', weight: 2.5, run: c => {
      // quattro scatole a molla tremano intorno al giocatore, poi saltano fuori e sparano palline
      const p = { ...c.state.player.pos }; const base = Math.random() * TAU;
      for (let i = 0; i < 4; i++) {
        const x = p.x + Math.cos(base + (i / 4) * TAU) * 170, y = p.y + Math.sin(base + (i / 4) * TAU) * 170;
        strikeZone(c, x, y, 50, 1.3, 'jackbox', i % 2 ? '#ff2d3d' : '#3dff7a', { burst: c.dmg, linger: 0.8 });
        c.at(1.3 * c.tele, () => { for (let k = 0; k < 6; k++) xb(c, x, y, (k / 6) * TAU + i * 0.3, 210, 0.5, '#ffd76b', 'ornament', { radius: 7, life: 2.5 }); });
      }
      pose(c, 'laugh', 1.0);
      c.at(1.3 * c.tele, () => playShoot('boss_slam'));
      return 2.2;
    } },
    { id: 'ribbon_boomerang', weight: 2, run: c => {
      const a = c.aim(); const n = 5;
      for (let i = 0; i < n; i++) xb(c, c.boss.pos.x, c.boss.pos.y, a + (i - (n - 1) / 2) * 0.32, 330, 0.5, i % 2 ? '#ff4d8a' : '#c45cff', 'ribbon', { radius: 10, life: 4, fx: { spin: 9, turnAt: 0.95, homeId: c.boss.id, speed: 380 } });
      pose(c, 'squash', 0.3); playShoot('neutronium_boomerang');
      return 2.4;
    } },
  ],
  // Albero Corrotto (mini, ondata 13): serpenti di luci, palline che cadono e si frantumano, radici di aghi.
  mini_dark_tree: [
    { id: 'light_snake', weight: 2.5, run: c => {
      // due fili di lampadine colorate che serpeggiano verso il giocatore
      const a0 = c.aim();
      for (let arm = 0; arm < 2; arm++) for (let k = 0; k < 10; k++) c.at(k * 0.08, () => {
        xb(c, c.boss.pos.x, c.boss.pos.y, a0 + (arm ? 0.5 : -0.5), 230, 0.45, '#ffd23d', 'bulb', { radius: 7, life: 3.6, fx: { waveAmp: 0.6, waveFreq: 5 } });
      });
      pose(c, 'shake', 0.9); playShoot('boss_bolt');
      return 1.6;
    } },
    { id: 'ornament_shatter', weight: 2.5, run: c => {
      for (let i = 0; i < 6; i++) c.at(i * 0.16, () => {
        const p = predicted(c.state, 0.5); const x = p.x + rnd(-200, 200), y = p.y + rnd(-200, 200);
        const col = ['#ff3b3b', '#ffd23d', '#4dabff', '#ff6bd6'][i % 4];
        strikeZone(c, x, y, 58, 1.0, 'ornament', col, { burst: c.dmg });
        c.at(1.0 * c.tele, () => { for (let k = 0; k < 5; k++) xb(c, x, y, (k / 5) * TAU + Math.random(), 260, 0.4, col, 'shard', { radius: 6, life: 1.2, fx: { spin: 8, drag: 1.4 } }); });
      });
      pose(c, 'shake', 0.6);
      c.at(1.0 * c.tele, () => playShoot('boss_slam'));
      return 2.2;
    } },
    { id: 'root_spikes', weight: 2, run: c => {
      const a = c.aim(); const o = { ...c.boss.pos };
      pose(c, 'squash', 0.4);
      for (let l = -1; l <= 1; l++) eruptLine(c, o.x, o.y, a + l * 0.38, 9, 70, 0.08, 44, 'needles', '#3dff9a');
      playShoot('boss_slam');
      return 1.9;
    } },
  ],

  // COLOSSO DI GHIACCIO (boss, ondata 5): crepe di spuntoni, palla di neve gigante, scia di ghiaccioli,
  // gabbia di ghiaccio, bufera con vento, pupazzi di neve; fase 2: salto del titano
  boss_frost_titan: [
    { id: 'ice_spikes', weight: 3, run: c => {
      const lines = c.enraged ? 5 : 3; const a = c.aim(); const o = { ...c.boss.pos };
      pose(c, 'squash', 0.45); c.state.screenShake = Math.max(c.state.screenShake, 0.4); playShoot('boss_slam');
      for (let l = 0; l < lines; l++) eruptLine(c, o.x, o.y, a + (l - (lines - 1) / 2) * 0.42, 12, 68, 0.07, 46, 'icespike', '#9fe8ff');
      return 2.1;
    } },
    { id: 'giant_snowball', weight: 2.5, run: c => {
      // gonfia il petto, poi lancia una palla di neve che rotola, cresce e alla fine esplode in palline
      c.ai.anchor = 1.0 * c.tele; pose(c, 'swell', 0.9 * c.tele);
      c.at(0.9 * c.tele, () => {
        const n = c.enraged ? 2 : 1; const a = c.aim();
        for (let i = 0; i < n; i++) xb(c, c.boss.pos.x, c.boss.pos.y, a + (n > 1 ? (i ? 0.35 : -0.35) : 0), 175, 1.0, '#dff6ff', 'snowball', {
          radius: 24, life: 3.0, fx: { spin: 4, grow: 16, growMax: 70, split: { count: 10, speed: 220, damage: c.dmg * 0.4, color: '#dff6ff', shape: 'snowball' } },
        });
        pose(c, 'squash', 0.35); playShoot('boss_roar');
      });
      return 2.0;
    } },
    { id: 'icicle_trail', weight: 2.5, run: c => {
      // ghiaccioli che cadono dove stai andando: bisogna continuare a muoversi
      // (bilanciamento: era la mossa che faceva piu' danni di tutto l'evento, ~1/3 della vita a ogni uso)
      const n = 7 + Math.min(3, c.tier) + (c.enraged ? 3 : 0);
      for (let i = 0; i < n; i++) c.at(i * 0.25, () => { const p = predicted(c.state, 0.45); strikeZone(c, p.x, p.y, 54, 0.9, 'icicle', '#9fe8ff', { burst: c.dmg * 0.6 }); });
      for (let i = 0; i < n; i += 3) c.at(i * 0.25 + 0.9 * c.tele, () => playShoot('cryo_lance'));
      pose(c, 'shake', 0.6);
      return n * 0.25 + 1.0;
    } },
    { id: 'glacier_prison', weight: 2, run: c => {
      // un cerchio di schegge si materializza intorno al giocatore e si chiude verso il centro (c'e' un varco)
      const p = { ...c.state.player.pos }; const n = 18; const gap = Math.floor(Math.random() * n);
      for (let i = 0; i < n; i++) {
        if (i === gap || i === (gap + 1) % n || i === (gap + 2) % n) continue;
        const a = (i / n) * TAU; const x = p.x + Math.cos(a) * 340, y = p.y + Math.sin(a) * 340;
        xb(c, x, y, a + Math.PI, 0, 0.6, '#9fe8ff', 'icicle', { radius: 10, life: 3.2, fx: { hold: 1.1 * c.tele, holdSpeed: 320 * c.speedMul, holdAngle: a + Math.PI } });
      }
      pose(c, 'swell', 1.0); playShoot('cryo_lance');
      return 2.6;
    } },
    { id: 'blizzard', weight: 2, run: c => {
      // il vento ti spinge e porta con se' file di fiocchi di neve, con un corridoio libero
      const a = Math.random() * TAU; const dur = 3.4;
      addHazard(c.state, { kind: 'wind', style: 'wind', color: '#dff6ff', x: 0, y: 0, angle: a, pull: 120, telegraph: 0.8 * c.tele, active: dur, damage: 0, harmless: true });
      const nx = -Math.sin(a), ny = Math.cos(a);
      for (let w = 0; w < 6; w++) c.at(0.8 * c.tele + w * 0.5, () => {
        const p = c.state.player.pos; const gap = rnd(-2, 2);
        for (let k = -6; k <= 6; k++) {
          if (Math.abs(k - gap) < 1.2) continue;
          xb(c, p.x - Math.cos(a) * 620 + nx * k * 95, p.y - Math.sin(a) * 620 + ny * k * 95, a, 260, 0.45, '#dff6ff', 'snowflake', { radius: 9, life: 4.5, fx: { waveAmp: 0.25, waveFreq: 3 } });
        }
      });
      pose(c, 'swell', 0.8); playShoot('gravity_waves');
      return 0.8 + dur;
    } },
    { id: 'snowmen', weight: 1.2, run: c => { summon(c.state, c.boss, 'xmas_snowman', 4 + Math.floor(c.tier / 2)); pose(c, 'squash', 0.4); playShoot('boss_roar'); return 0.8; } },
    { id: 'titan_stomp', weight: 2.5, phase2Only: true, run: c => {
      // salta altissimo e ricade sul giocatore: onda di gelo e spuntoni a raggiera
      const p = predicted(c.state, 1.0);
      leap(c, p.x, p.y, 1.15, () => {
        shockRing(c, 260, 26, 0.95, '#bff0ff', 'frost');
        const o = { ...c.boss.pos }; const b = Math.random() * TAU;
        for (let l = 0; l < 6; l++) eruptLine(c, o.x, o.y, b + (l / 6) * TAU, 6, 70, 0.07, 42, 'icespike', '#9fe8ff', 0.15);
      });
      return 2.6;
    } },
  ],

  // KRAMPUS (boss, ondata 10): catena uncinata, frustate di betulla, mortaio di carbone, colonne infernali,
  // sacco dei cattivi, elfi di pan di zenzero; fase 2: gabbia di catene
  boss_krampus: [
    { id: 'hook_chain', weight: 3, run: c => {
      // lancia una catena con l'uncino che si srotola e ti tira verso di lui, poi frusta da vicino
      const n = c.enraged ? 2 : 1;
      c.ai.anchor = 1.9 * c.tele; pose(c, 'swing', 0.8 * c.tele, 1);
      for (let i = 0; i < n; i++) beamFromBoss(c, { angle: c.aim() + (i ? 0.5 : 0), telegraph: 0.8, active: 0.9, width: 34, length: 700, dps: c.dmg * 1.2, style: 'hook', color: '#c9b08a', trackTelegraph: i === 0, pull: 300, grow: 0.3 });
      c.at(0.8 * c.tele, () => playShoot('boss_slam'));
      c.at(0.8 * c.tele + 0.9, () => { cone(c, c.aim(), 260, 1.8, 0.4, 'birch', '#ff6a1f', c.dmg * 1.2); pose(c, 'swing', 0.5, -1); });
      return 2.6;
    } },
    { id: 'birch_slash', weight: 3, run: c => {
      // frustate a ventaglio alternate a destra e a sinistra, con un passo avanti a ogni colpo
      const n = c.enraged ? 4 : 3;
      for (let k = 0; k < n; k++) c.at(k * 0.6, () => {
        const a = c.aim() + (k % 2 ? 0.45 : -0.45);
        cone(c, a, 300, 1.7, 0.65, 'birch', '#ff6a1f', c.dmg * 0.9);
        c.at(0.65 * c.tele, () => {
          pose(c, 'swing', 0.35, k % 2 ? 1 : -1);
          c.ai.dash = { vx: Math.cos(a) * 520, vy: Math.sin(a) * 520, t: 0.14 };
          playShoot('plasma_flamethrower');
        });
      });
      return n * 0.6 + 0.6;
    } },
    { id: 'coal_mortar', weight: 2.5, run: c => {
      // carbone lanciato a parabola: dove cade resta una pozza di fuoco
      const n = c.enraged ? 7 : 5;
      for (let i = 0; i < n; i++) c.at(i * 0.18, () => {
        const p = predicted(c.state, 1.0); const x = p.x + rnd(-150, 150), y = p.y + rnd(-150, 150);
        lob(c, x, y, 70, 1.05, 'coal', '#ff6a1f');
        c.at(1.05 * c.tele, () => strikeZone(c, x, y, 66, 0, 'hellfire', '#ff5a1f', { linger: 2.4, dps: c.dmg * 0.8 }));
        playShoot('meteor');
      });
      pose(c, 'swing', 0.5, 1);
      return n * 0.18 + 1.3;
    } },
    { id: 'hellfire_pillars', weight: 2.5, run: c => {
      // colonne di fuoco che escono dal terreno e corrono a raggiera dal boss
      const o = { ...c.boss.pos }; const b = Math.random() * TAU; const arms = 6;
      c.ai.anchor = 1.6; pose(c, 'shake', 0.6);
      for (let l = 0; l < arms; l++) eruptLine(c, o.x, o.y, b + (l / arms) * TAU, 9, 80, 0.09, 48, 'firepillar', '#ff5a1f', 0.3);
      if (c.enraged) for (let l = 0; l < arms; l++) eruptLine(c, o.x, o.y, b + ((l + 0.5) / arms) * TAU, 9, 80, 0.09, 48, 'firepillar', '#ff5a1f', 1.2);
      playShoot('boss_roar');
      return c.enraged ? 2.8 : 2.0;
    } },
    { id: 'sack_vortex', weight: 2, run: c => {
      // apre il sacco: risucchia il giocatore mentre ne escono spirali di carbone
      c.ai.anchor = 3.0 * c.tele; pose(c, 'shake', 3.0);
      addHazard(c.state, { kind: 'well', style: 'sack', color: '#c9b08a', x: c.boss.pos.x, y: c.boss.pos.y, followBoss: c.boss.id, radius: 420, pull: 130, telegraph: 0.6, active: 2.6, damage: c.dmg * 1.2, continuous: true });
      const base = Math.random() * TAU;
      for (let k = 0; k < 16; k++) c.at(0.6 + k * 0.15, () => { for (let arm = 0; arm < 3; arm++) xb(c, c.boss.pos.x, c.boss.pos.y, base + (arm / 3) * TAU + k * 0.32, 200, 0.5, '#ff8a3d', 'coal', { radius: 8, life: 3, fx: { spin: 5 } }); });
      playShoot('stellar_blackhole');
      return 3.3;
    } },
    { id: 'naughty_elves', weight: 1.2, run: c => { summon(c.state, c.boss, 'xmas_gingerbread', 4 + Math.floor(c.tier / 2)); pose(c, 'laugh', 0.8); playShoot('boss_roar'); return 0.8; } },
    { id: 'chain_cage', weight: 2.5, phase2Only: true, run: c => {
      // tre muri di catene si chiudono intorno al giocatore; il quarto lato e' aperto
      const p = { ...c.state.player.pos }; const open = Math.floor(Math.random() * 4); const D = 380, speed = 180;
      for (let s = 0; s < 4; s++) {
        if (s === open) continue;
        const a = s * Math.PI / 2; const along = a + Math.PI / 2;
        const cx = p.x + Math.cos(a) * D, cy = p.y + Math.sin(a) * D;
        addHazard(c.state, {
          kind: 'beam', style: 'chain', color: '#c9b08a', x: cx - Math.cos(along) * D, y: cy - Math.sin(along) * D, angle: along, length: 2 * D, width: 30,
          telegraph: 0.9 * c.tele, active: 1.7, damage: c.dmg * 1.3, continuous: true, vx: -Math.cos(a) * speed, vy: -Math.sin(a) * speed,
        });
      }
      c.at(0.9 * c.tele, () => playShoot('boss_slam'));
      pose(c, 'laugh', 0.9);
      return 2.8;
    } },
  ],

  // BABBO NATALE OSCURO (boss finale, ondata 15): pioggia di regali, bastoncini boomerang, volo della slitta,
  // agguato dal camino, HO HO HO, lista dei cattivi, elfi; fase 2: sacco dei giocattoli, carica delle renne, palla di neve
  boss_santa: [
    { id: 'gift_mortar', weight: 3, run: c => {
      const n = 6 + Math.min(3, c.tier) + (c.enraged ? 3 : 0);
      for (let i = 0; i < n; i++) c.at(i * 0.14, () => {
        const p = predicted(c.state, 1.0); const a = Math.random() * TAU, r = Math.random() < 0.3 ? 0 : rnd(60, 260);
        const x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r; const col = ['#3dff7a', '#ff2d3d', '#ffd76b', '#4dabff'][i % 4];
        lob(c, x, y, 66, 1.1, 'gift', col);
        c.at(1.1 * c.tele, () => { for (let k = 0; k < 4; k++) xb(c, x, y, (k / 4) * TAU + Math.PI / 4, 200, 0.4, col, 'candycane', { radius: 7, life: 1.4, fx: { spin: 9 } }); });
      });
      pose(c, 'swing', 0.6, 1); c.at(1.1 * c.tele, () => playShoot('antimatter_bomb'));
      return n * 0.14 + 1.3;
    } },
    { id: 'candy_boomerangs', weight: 3, run: c => {
      const n = c.enraged ? 7 : 5;
      for (let w = 0; w < 2; w++) c.at(w * 0.5, () => {
        for (let i = 0; i < n; i++) xb(c, c.boss.pos.x, c.boss.pos.y, c.aim() + (i - (n - 1) / 2) * 0.3 + w * 0.15, 380, 0.5, '#ff2d3d', 'candycane', { radius: 14, life: 4.5, fx: { spin: 12, turnAt: 0.9, homeId: c.boss.id, speed: 460 } });
        pose(c, 'swing', 0.35, w ? -1 : 1); playShoot('neutronium_boomerang');
      });
      return 2.6;
    } },
    { id: 'sleigh_flyby', weight: 2.5, run: c => {
      // sparisce, ricompare a lato e attraversa lo schermo con la slitta sganciando regali-bomba
      pose(c, 'vanish', 0.4); c.ai.anchor = 0.5;
      const a = Math.random() * TAU; const L = 1500;
      c.at(0.4, () => {
        const p = c.state.player.pos;
        const sx = p.x - Math.cos(a) * L / 2, sy = p.y - Math.sin(a) * L / 2;
        c.boss.pos = { x: sx, y: sy }; pose(c, 'appear', 0.3);
        addHazard(c.state, { kind: 'beam', style: 'lane', color: '#ff2d3d', x: sx, y: sy, angle: a, length: L, width: c.boss.radius * 1.5, telegraph: 0.9 * c.tele, active: L / (1300 * c.speedMul), damage: 0, harmless: true });
        c.ai.anchor = 0.9 * c.tele + 0.1;
        c.at(0.9 * c.tele, () => {
          const s = 1300 * c.speedMul;
          c.ai.dash = { vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: L / s };
          playShoot('boss_roar');
          const steps = Math.floor(L / s / 0.1);
          for (let k = 1; k < steps; k++) c.at(k * 0.1, () => strikeZone(c, c.boss.pos.x, c.boss.pos.y, 60, 0.65, 'gift', ['#3dff7a', '#ff2d3d', '#ffd76b'][k % 3], { burst: c.dmg * 0.9 }));
        });
      });
      return 2.8;
    } },
    { id: 'chimney_ambush', weight: 2, run: c => {
      // scende nel camino e riemerge sotto il giocatore (segnalato dal fumo)
      pose(c, 'vanish', 0.45); c.ai.anchor = 1.9;
      c.at(0.45, () => {
        pose(c, 'hidden', 1.1 * c.tele);
        const p = predicted(c.state, 0.8);
        strikeZone(c, p.x, p.y, 120, 1.1, 'smoke', '#cfcfcf', { burst: c.dmg * 1.3, linger: 0.4 });
        c.boss.pos = { x: p.x, y: p.y };
        c.at(1.1 * c.tele, () => {
          pose(c, 'appear', 0.35);
          for (let k = 0; k < 14; k++) xb(c, c.boss.pos.x, c.boss.pos.y, (k / 14) * TAU, 240, 0.45, k % 2 ? '#ff2d3d' : '#3dff7a', 'ornament', { radius: 8, life: 3 });
          c.state.screenShake = Math.max(c.state.screenShake, 0.5); playShoot('boss_slam');
        });
      });
      return 2.2;
    } },
    { id: 'ho_ho_quake', weight: 2.5, run: c => {
      // tre risate, tre sobbalzi della pancia: ognuno manda un'onda a strisce di zucchero
      c.ai.anchor = 2.3 * c.tele; pose(c, 'laugh', 2.0);
      const base = Math.random() * TAU; const turn = Math.random() < 0.5 ? 0.3 : -0.3;
      // (bilanciamento: ogni anello toglie meno vita, i varchi ruotano meno tra un'onda e l'altra)
      for (let k = 0; k < 3; k++) c.at(0.3 + k * 0.62, () => { const r = shockRing(c, 290, 28, 1.1, '#ff2d3d', 'candy', base + k * turn); if (r) r.damage = c.dmg * 0.7; c.state.screenShake = Math.max(c.state.screenShake, 0.4); playShoot('gravity_waves'); });
      playShoot('boss_roar');
      return 2.4;
    } },
    { id: 'naughty_scroll', weight: 2.5, run: c => {
      // srotola la lista dei cattivi e la usa come una frusta che spazza l'area
      const n = c.enraged ? 2 : 1; const dir = Math.random() < 0.5 ? 1 : -1;
      c.ai.anchor = 3.2 * c.tele; pose(c, 'shake', 0.9 * c.tele);
      for (let i = 0; i < n; i++) beamFromBoss(c, { angle: c.aim() - dir * 0.7 + i * Math.PI, telegraph: 0.9, active: 2.3, width: 54, length: 760, dps: c.dmg * 1.0, style: 'scroll', color: '#f3e2b5', sweep: dir * 0.55, grow: 0.6 });
      c.at(0.9 * c.tele, () => playShoot('boss_beam'));
      return 3.3;
    } },
    { id: 'elf_army', weight: 1, run: c => { summon(c.state, c.boss, 'xmas_elf_fighter', 2 + Math.floor(c.tier / 3)); summon(c.state, c.boss, 'xmas_bauble', 3); pose(c, 'laugh', 0.8); playShoot('boss_roar'); return 1.0; } },
    { id: 'toy_fountain', weight: 2.5, phase2Only: true, run: c => {
      // svuota il sacco: i giocattoli si spargono, si fermano a mezz'aria e poi ti puntano uno alla volta
      c.ai.anchor = 1.6; pose(c, 'shake', 1.2);
      const shapes: ProjShape[] = ['gift', 'bulb', 'ornament', 'candycane']; const cols = ['#3dff7a', '#ffd23d', '#ff2d3d', '#ff2d3d'];
      const n = 16;
      for (let i = 0; i < n; i++) c.at(i * 0.05, () => {
        xb(c, c.boss.pos.x, c.boss.pos.y, (i / n) * TAU + rnd(-0.2, 0.2), rnd(440, 540), 0.5, cols[i % 4], shapes[i % 4], { radius: 11, life: 5, fx: { spin: 6, drag: 1.8, hold: 1.3 + i * 0.06, holdSpeed: 300 * c.speedMul, holdAim: true } });
      });
      c.at(1.3, () => playShoot('boss_bolt'));
      return 2.4;
    } },
    { id: 'reindeer_stampede', weight: 2.5, phase2Only: true, run: c => {
      // le renne caricano in corsie parallele: due corsie vicine restano libere
      const p = { ...c.state.player.pos }; const a = (Math.random() < 0.5 ? 0 : Math.PI / 2) + (Math.random() < 0.5 ? Math.PI : 0);
      const nx = -Math.sin(a), ny = Math.cos(a); const lanes = 7, spacing = 120; const free = Math.floor(rnd(1, lanes - 2));
      for (let k = 0; k < lanes; k++) {
        if (k === free || k === free + 1) continue;
        const off = (k - (lanes - 1) / 2) * spacing; const sx = p.x + nx * off - Math.cos(a) * 760, sy = p.y + ny * off - Math.sin(a) * 760;
        addHazard(c.state, { kind: 'beam', style: 'lane', color: '#c98b4a', x: sx, y: sy, angle: a, length: 1600, width: 70, telegraph: 1.0 * c.tele, active: 1.4, damage: 0, harmless: true });
        c.at(1.0 * c.tele + (k % 2) * 0.15, () => xb(c, sx, sy, a, 950, 1.0, '#c98b4a', 'reindeer', { radius: 32, life: 2.2 }));
      }
      pose(c, 'laugh', 1.0); c.at(1.0 * c.tele, () => playShoot('boss_roar'));
      return 2.4;
    } },
    { id: 'snow_globe', weight: 2, phase2Only: true, run: c => {
      // una palla di vetro si chiude intorno al giocatore (si puo' uscire prima che si chiuda); dentro nevica
      const p = { ...c.state.player.pos }; const R = 230; const sp = 115 * c.speedMul;
      addHazard(c.state, { kind: 'dome', style: 'snowglobe', color: '#bff0ff', x: p.x, y: p.y, radius: R, telegraph: 1.0 * c.tele, active: 3.4, damage: 0, harmless: true });
      const base = Math.random() * TAU;
      for (let k = 0; k < 14; k++) c.at(1.0 * c.tele + 0.2 + k * 0.2, () => {
        for (let arm = 0; arm < 2; arm++) xmasBullet(c.state, p.x, p.y, base + arm * Math.PI + k * 0.42, sp, c.dmg * 0.45, '#ffffff', 'snowflake', { radius: 9, life: R / sp });
      });
      pose(c, 'laugh', 1.0); playShoot('stellar_blackhole');
      return 4.6;
    } },
  ],
};

function getAI(state: GameState, boss: Enemy): BossAI {
  const e = boss as any;
  if (!e.ai) {
    const tier = boss.isMini ? Math.min(6, Math.floor(state.wave / 8)) : Math.min(12, state.gameMode === 'boss_rush' ? state.bossRushIndex : Math.max(0, (state.bossSpawnCount || 1) - 1) + Math.floor((state.sector || 0) * 0.75));
    e.ai = { tier, cooldown: 1.6, lastMove: '', enraged: false, anchor: 0, dash: null, shield: 0, lastHp: boss.hp, steps: [], time: 0 } as BossAI;
  }
  return e.ai as BossAI;
}

/**
 * Entrata in scena dei boss della modalita' normale: si apre un varco in un punto visibile, poi il boss ne esce.
 * La distanza segue il lato lungo dello schermo: da un lato sugli schermi larghi, dall'alto sui telefoni in verticale.
 */
export function startBossEntrance(state: GameState, boss: Enemy): void {
  const zoom = getWorldZoom(window.innerWidth), hw = window.innerWidth / 2 / zoom, hh = window.innerHeight / 2 / zoom;
  // in verticale il boss arriva dall'alto: piu' vicino, per non finire sotto le barre della vita e del boss
  const edge = hw >= hh ? 25 : 95 / zoom;
  const d = Math.max(boss.radius + 150, Math.min(430, Math.max(hw, hh) - boss.radius - edge)), side = Math.random() < 0.5 ? -1 : 1;
  const p = state.player.pos;
  // sugli schermi larghi un po' in basso: sopra c'e' la fascia col nome, e di fianco esatto le armi a X non lo prenderebbero
  const down = Math.max(0, Math.min(d * 0.55, hh - boss.radius - 15));
  boss.pos = hw >= hh ? { x: p.x + side * Math.sqrt(d * d - down * down), y: p.y + down } : { x: p.x, y: p.y - d };
  const color = burstColor(boss.type, boss.color), ai = getAI(state, boss);
  addFx(state, 'warp', boss.pos.x, boss.pos.y, { color, size: boss.radius });
  ai.cooldown = 2.4; ai.anchor = 1.6;
  ai.pose = { kind: 'hidden', t: 0, dur: 0.6, dir: 1 };
  ai.steps.push({ at: ai.time + 0.55, fn: () => {
    ai.pose = { kind: 'appear', t: 0, dur: 0.7, dir: 1 };
    addFx(state, 'ring', boss.pos.x, boss.pos.y, { color, size: boss.radius * 4, dur: 0.7 });
    state.screenShake = Math.max(state.screenShake, 0.6); playShoot('boss_roar');
  } });
}

/** Elenco delle mosse di un boss (per i test e le anteprime). */
export function bossMoveIds(type: EnemyType): string[] {
  return (BOSS_MOVES[type] || []).map(m => m.id);
}

/** Fa usare al boss una mossa precisa appena e' libero (per i test e le anteprime). */
export function forceBossMove(boss: Enemy, id: string): void {
  (boss as any).__forceMove = id;
  const ai = (boss as any).ai as BossAI | undefined;
  if (ai) ai.cooldown = 0;
}

/** Quanto durano le copie sbiadite lasciate da uno scatto (secondi). */
const GHOST_LIFE = 0.34;

function isIntangible(ai: BossAI): boolean {
  const p = ai.pose; if (!p) return false;
  const k = p.t / p.dur;
  return p.kind === 'hidden' || (p.kind === 'vanish' && k > 0.55) || (p.kind === 'appear' && k < 0.35) || (p.kind === 'jump' && k > 0.15 && k < 0.85);
}

/** Aggiorna movimento e attacchi di un boss (chiamata ogni frame dal motore). */
export function updateBoss(state: GameState, boss: Enemy, dt: number, toPlayer: Vector2): void {
  // le zone create durante le mosse di questo boss ricordano chi le ha create
  hazardOwner = boss.id;
  try { updateBossInner(state, boss, dt, toPlayer); } finally { hazardOwner = undefined; }
}

function updateBossInner(state: GameState, boss: Enemy, dt: number, toPlayer: Vector2): void {
  const ai = getAI(state, boss);
  ai.time += dt;

  // Scudo di adattamento del Cubo: restituisce il 75% dei danni subiti dall'ultimo frame
  if (ai.shield > 0) {
    ai.shield -= dt;
    if (boss.hp < ai.lastHp) boss.hp = ai.lastHp - (ai.lastHp - boss.hp) * 0.25;
  }
  ai.lastHp = boss.hp;

  // Seconda fase sotto il 50% di vita
  if (!ai.enraged && !boss.isMini && boss.hp < boss.maxHp * 0.5) {
    ai.enraged = true;
    (boss as any).enraged = true;
    ai.cooldown = Math.min(ai.cooldown, 0.6);
    state.screenShake = 0.8;
    spawnParticles(state, boss.pos, '#ff2d55', 24);
    addFx(state, 'ring', boss.pos.x, boss.pos.y, { color: '#ff2d55', size: boss.radius * 4.5, dur: 0.7 });
    playShoot('boss_roar');
  }

  // Passi programmati delle mosse in corso
  for (let i = ai.steps.length - 1; i >= 0; i--) {
    if (ai.time >= ai.steps[i].at) { const s = ai.steps[i]; ai.steps.splice(i, 1); try { s.fn(); } catch (err) { console.warn('[Boss]', err); } }
  }

  // Animazione del corpo: avanza la posa; durante salti e sparizioni il boss non si puo' toccare
  if (ai.pose) { ai.pose.t += dt; if (ai.pose.t >= ai.pose.dur) ai.pose = null; }
  (boss as any).__intangible = isIntangible(ai);

  // Copie sbiadite dietro al boss durante gli scatti
  const ghosts = ai.ghosts || (ai.ghosts = []);
  for (const g of ghosts) g.t += dt;
  while (ghosts.length && ghosts[0].t > GHOST_LIFE) ghosts.shift();
  const last = ghosts[ghosts.length - 1];
  if (ai.dash && (!last || last.t > 0.045 && Math.hypot(boss.pos.x - last.x, boss.pos.y - last.y) > boss.radius * 0.8)) ghosts.push({ x: boss.pos.x, y: boss.pos.y, t: 0 });

  // Movimento
  const d = dist(state.player.pos, boss.pos);
  if (ai.leap) {
    const L = ai.leap; L.t = Math.min(L.dur, L.t + dt);
    const k = L.t / L.dur; const e = k * k * (3 - 2 * k);
    boss.pos.x = L.fx + (L.tx - L.fx) * e; boss.pos.y = L.fy + (L.ty - L.fy) * e;
    boss.vel.x = 0; boss.vel.y = 0;
  } else if (ai.dash) {
    boss.vel.x = ai.dash.vx; boss.vel.y = ai.dash.vy;
    ai.dash.t -= dt;
    if (Math.random() < 0.6) spawnParticles(state, boss.pos, boss.color === '#222222' ? '#8cff3a' : '#ff3b5c', 1);
    if (ai.dash.t <= 0) ai.dash = null;
  } else if (ai.anchor > 0) {
    ai.anchor -= dt;
    boss.vel.x *= 0.8; boss.vel.y *= 0.8;
  } else {
    // si avvicina se e' lontano, poi orbita intorno al giocatore a distanza di combattimento
    const orbit = (boss.phaseTimer || 0) * 0.5;
    const approach = d > 330 ? Math.min(1, (d - 330) / 220) : 0;
    const spd = boss.speed * (ai.enraged ? 1.3 : 1);
    boss.vel.x = Math.cos(orbit) * spd * (1 - approach * 0.6) + toPlayer.x * spd * 1.7 * approach;
    boss.vel.y = Math.sin(orbit) * spd * (1 - approach * 0.6) + toPlayer.y * spd * 1.7 * approach;
  }

  // Scelta della prossima mossa
  ai.cooldown -= dt;
  if (ai.cooldown <= 0 && !ai.dash) {
    const all = BOSS_MOVES[boss.type] || [];
    const forced = (boss as any).__forceMove as string | undefined;
    const pool = forced ? all.filter(m => m.id === forced) : all.filter(m => (!m.phase2Only || ai.enraged) && m.id !== ai.lastMove);
    if (forced) (boss as any).__forceMove = undefined;
    if (pool.length === 0) { ai.cooldown = 2; return; }
    let r = Math.random() * pool.reduce((s, m) => s + m.weight, 0);
    let move = pool[0];
    for (const m of pool) { r -= m.weight; if (r <= 0) { move = m; break; } }
    const tier = ai.tier;
    const ctx: MoveCtx = {
      state, boss, ai, tier, enraged: ai.enraged,
      dmg: boss.damage,
      speedMul: 1 + Math.min(tier, 8) * 0.05 + (ai.enraged ? 0.1 : 0),
      tele: Math.max(0.82, 1 - tier * 0.025 - (ai.enraged ? 0.06 : 0)),
      aim: () => ang(boss.pos, state.player.pos),
      at: (delay, fn) => ai.steps.push({ at: ai.time + delay, fn }),
    };
    const duration = move.run(ctx);
    ai.lastMove = move.id;
    const rest = Math.max(0.45, (1.5 - tier * 0.08) * (ai.enraged ? 0.65 : 1));
    ai.cooldown = duration + rest;
  }
}

/** Aggiorna le zone di pericolo dei boss (danni, attrazione) — chiamata ogni frame. */
export function updateBossHazards(state: GameState, dt: number): void {
  const list = hazards(state);
  const p = state.player;
  for (let i = list.length - 1; i >= 0; i--) {
    const h = list[i];
    h.t += dt;
    if (h.followBoss) {
      const b = state.enemies.find(e => e.id === h.followBoss);
      if (!b) { list.splice(i, 1); continue; }
      h.x = b.pos.x; h.y = b.pos.y;
    }
    const activeT = h.t - h.telegraph;
    if (activeT < 0) {
      if (h.kind === 'beam' && h.trackTelegraph && h.t < h.telegraph * 0.55) h.angle = ang({ x: h.x, y: h.y }, p.pos);
      continue;
    }
    if (activeT > h.active) { list.splice(i, 1); continue; }
    if ((h.vx || h.vy) && !h.followBoss) { h.x += h.vx * dt; h.y += h.vy * dt; }
    if (h.kind === 'beam') {
      const len = beamLength(h);
      h.angle += h.sweep * dt;
      if (h.trackActive) {
        const want = ang({ x: h.x, y: h.y }, p.pos);
        const diff = Math.atan2(Math.sin(want - h.angle), Math.cos(want - h.angle));
        h.angle += Math.max(-h.trackActive * dt, Math.min(h.trackActive * dt, diff));
      }
      const inBeam = segDist(p.pos.x, p.pos.y, h.x, h.y, h.angle, len) < h.width / 2 + p.radius * 0.6;
      if (h.pull && segDist(p.pos.x, p.pos.y, h.x, h.y, h.angle, len) < h.width * 1.2) {
        const a = ang(p.pos, { x: h.x, y: h.y }); const k = Math.min(h.pull, p.speed * 0.7); p.pos.x += Math.cos(a) * k * dt; p.pos.y += Math.sin(a) * k * dt;
      }
      if (!h.harmless && inBeam) {
        if (h.continuous) hurtPlayer(state, h.damage, true, dt);
        else if (!h.hit) { h.hit = true; hurtPlayer(state, h.damage, false); }
      }
    } else if (h.kind === 'circle') {
      const inside = dist(p.pos, { x: h.x, y: h.y }) < h.radius + p.radius * 0.5;
      if (!h.harmless && inside) {
        if (h.continuous) hurtPlayer(state, h.damage, true, dt);
        else if (!h.hit) { h.hit = true; hurtPlayer(state, h.damage, false); }
      }
      if (!h.continuous && !h.hit && activeT < dt * 1.5) spawnParticles(state, { x: h.x, y: h.y }, h.color, 6);
      if (!h.continuous) h.hit = true; // il colpo e' istantaneo: solo il primo frame conta
    } else if (h.kind === 'ring') {
      h.radius += h.ringSpeed * dt;
      if (h.radius > h.maxRadius) { list.splice(i, 1); continue; }
      const dd = dist(p.pos, { x: h.x, y: h.y });
      if (!h.hit && Math.abs(dd - h.radius) < h.width / 2 + p.radius * 0.6) {
        const a = ang({ x: h.x, y: h.y }, p.pos);
        let inGap = false;
        for (let g = 0; g < h.gapCount; g++) {
          const ga = h.gapAngle + (g * TAU) / h.gapCount;
          if (Math.abs(Math.atan2(Math.sin(a - ga), Math.cos(a - ga))) <= h.gapSize / 2) { inGap = true; break; }
        }
        if (!inGap) { h.hit = true; hurtPlayer(state, h.damage, false); }
      }
    } else if (h.kind === 'cone') {
      // fendente: conta solo il primo istante del colpo
      if (!h.hit) {
        h.hit = true;
        const dd = dist(p.pos, { x: h.x, y: h.y }); const a = ang({ x: h.x, y: h.y }, p.pos);
        const da = Math.abs(Math.atan2(Math.sin(a - h.angle), Math.cos(a - h.angle)));
        if (!h.harmless && dd < h.radius + p.radius * 0.5 && (da < h.spread / 2 || dd < p.radius + 30)) hurtPlayer(state, h.damage, false);
      }
    } else if (h.kind === 'wind') {
      // il vento spinge sempre meno della velocita' del giocatore: si puo' resistere
      const k = Math.min(h.pull, p.speed * 0.6);
      p.pos.x += Math.cos(h.angle) * k * dt; p.pos.y += Math.sin(h.angle) * k * dt;
    } else if (h.kind === 'dome') {
      // si chiude: intrappola il giocatore solo se era gia' dentro
      if (!h.hit) { h.hit = true; h.trapped = dist(p.pos, { x: h.x, y: h.y }) < h.radius - p.radius * 0.5; }
      if (h.trapped) {
        const dx = p.pos.x - h.x, dy = p.pos.y - h.y; const dd = Math.hypot(dx, dy); const max = h.radius - p.radius - 4;
        if (dd > max && dd > 0) { p.pos.x = h.x + dx / dd * max; p.pos.y = h.y + dy / dd * max; }
      }
    } else if (h.kind === 'well') {
      const dd = dist(p.pos, { x: h.x, y: h.y });
      if (dd < h.radius && dd > 1) {
        const a = ang(p.pos, { x: h.x, y: h.y });
        const k = Math.min(h.pull * (0.35 + 0.65 * (1 - dd / h.radius)), p.speed * 0.7); // la spinta non supera mai il 70% della velocita' del giocatore
        p.pos.x += Math.cos(a) * k * dt; p.pos.y += Math.sin(a) * k * dt;
      }
      if (!h.harmless && h.continuous && dd < 60) hurtPlayer(state, h.damage, true, dt);
    }
  }
}

/** Rimuove tutte le zone di un boss (quando muore). */
export function clearBossHazards(state: GameState, bossId?: string, onlyOwn = false): void {
  const list = hazards(state);
  for (let i = list.length - 1; i >= 0; i--) {
    const h = list[i];
    if (!bossId || h.followBoss === bossId || h.owner === bossId || (!onlyOwn && h.followBoss === undefined && h.owner === undefined)) list.splice(i, 1);
  }
}

// ---------------------------------------------------------------------------
// DISEGNO
// ---------------------------------------------------------------------------
function drawBeam(ctx: CanvasRenderingContext2D, h: BossHazard, time: number) {
  if (drawStyledBeam(ctx, h, beamLength(h), time)) return;
  const charging = h.t < h.telegraph;
  const prog = Math.min(1, h.t / Math.max(0.01, h.telegraph));
  ctx.save();
  ctx.translate(h.x, h.y); ctx.rotate(h.angle);
  if (charging) {
    // preavviso: zona tratteggiata che si riempie
    ctx.globalAlpha = 0.18 + 0.12 * Math.sin(time * 18);
    ctx.fillStyle = h.color;
    ctx.fillRect(0, -h.width / 2, h.length, h.width);
    ctx.globalAlpha = 0.35;
    ctx.fillRect(0, -h.width / 2 * prog, h.length, h.width * prog);
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = h.color; ctx.lineWidth = 2; ctx.setLineDash([14, 10]);
    ctx.beginPath(); ctx.moveTo(0, -h.width / 2); ctx.lineTo(h.length, -h.width / 2); ctx.moveTo(0, h.width / 2); ctx.lineTo(h.length, h.width / 2); ctx.stroke();
    ctx.setLineDash([]);
    if (h.style === 'lane') { // corsia: frecce che scorrono nella direzione della corsa
      ctx.fillStyle = h.color; ctx.globalAlpha = 0.55;
      const off = (time * 420) % 120;
      for (let x = off; x < h.length; x += 120) { ctx.beginPath(); ctx.moveTo(x + 26, 0); ctx.lineTo(x - 4, -h.width * 0.32); ctx.lineTo(x + 4, 0); ctx.lineTo(x - 4, h.width * 0.32); ctx.closePath(); ctx.fill(); }
    }
    ctx.restore();
    return;
  }
  if (h.harmless && h.style === 'lane') {
    // la corsia resta segnata, sempre piu' tenue, mentre passano le renne o la slitta
    const k = (h.t - h.telegraph) / Math.max(0.01, h.active);
    const lane = ctx.createLinearGradient(0, -h.width / 2, 0, h.width / 2); lane.addColorStop(0, rgba(h.color, 0)); lane.addColorStop(0.3, rgba(h.color, 0.2)); lane.addColorStop(0.7, rgba(h.color, 0.2)); lane.addColorStop(1, rgba(h.color, 0)); ctx.globalAlpha = 1 - k; ctx.fillStyle = lane; ctx.fillRect(0, -h.width / 2, h.length, h.width);
    ctx.restore(); return;
  }
  const L = beamLength(h);
  const fade = h.active > 0.4 ? Math.min(1, (h.telegraph + h.active - h.t) / 0.15) : 1 - (h.t - h.telegraph) / Math.max(0.01, h.active);
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = Math.max(0, fade);
  if (h.style === 'scroll' || h.style === 'hook' || h.style === 'saber' || h.style === 'chain') {
    drawXmasBeam(ctx, h, L, Math.max(0, fade), time);
  } else {
    ctx.fillStyle = h.color;
    ctx.globalAlpha = Math.max(0, fade) * 0.28; ctx.fillRect(0, -h.width * 0.9, L, h.width * 1.8);
    ctx.globalAlpha = Math.max(0, fade) * 0.85; ctx.fillRect(0, -h.width / 2, L, h.width);
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = Math.max(0, fade) * 0.9; ctx.fillRect(0, -h.width * 0.16, L, h.width * 0.32);
    if (h.style === 'candy') { // strisce bianche diagonali come un bastoncino di zucchero
      ctx.fillStyle = '#ffffff'; ctx.globalAlpha = Math.max(0, fade) * 0.75;
      const off = (time * 120) % 36;
      for (let x = -off; x < L; x += 36) { ctx.beginPath(); ctx.moveTo(x, -h.width / 2); ctx.lineTo(x + 14, -h.width / 2); ctx.lineTo(x + 14 + h.width * 0.6, h.width / 2); ctx.lineTo(x + h.width * 0.6, h.width / 2); ctx.closePath(); ctx.fill(); }
    }
    // bagliore all'origine
    ctx.globalAlpha = Math.max(0, fade) * 0.7; ctx.fillStyle = h.color;
    ctx.beginPath(); ctx.arc(0, 0, h.width * 0.9, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

/** Raggi speciali di Natale: sciabola dorata, pergamena della lista dei cattivi, catena con uncino. */
function drawXmasBeam(ctx: CanvasRenderingContext2D, h: BossHazard, L: number, fade: number, time: number) {
  ctx.globalCompositeOperation = 'source-over';
  if (h.style === 'saber') {
    ctx.globalAlpha = fade;
    ctx.shadowColor = h.color; ctx.shadowBlur = 16;
    const g = ctx.createLinearGradient(0, -h.width / 2, 0, h.width / 2);
    g.addColorStop(0, '#fff6c8'); g.addColorStop(0.5, h.color); g.addColorStop(1, '#a8741a');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(20, -h.width * 0.35); ctx.lineTo(L - h.width, -h.width * 0.35); ctx.lineTo(L, 0); ctx.lineTo(L - h.width, h.width * 0.35); ctx.lineTo(20, h.width * 0.35); ctx.closePath(); ctx.fill();
    ctx.shadowBlur = 0; ctx.fillStyle = '#ffffff'; ctx.globalAlpha = fade * 0.8; ctx.fillRect(20, -h.width * 0.08, L - h.width - 20, h.width * 0.16);
    ctx.globalAlpha = fade; { const g2 = ctx.createRadialGradient(-4, -5, 1, 0, 0, 17); g2.addColorStop(0, '#ffd9a0'); g2.addColorStop(0.35, '#d8222f'); g2.addColorStop(1, '#4a0610'); ctx.fillStyle = '#ffd76b'; ctx.beginPath(); ctx.arc(0, 0, 20, 0, TAU); ctx.fill(); ctx.fillStyle = g2; ctx.beginPath(); ctx.arc(0, 0, 16, 0, TAU); ctx.fill(); } // perno unico: due else incrociate sembravano quattro quadrati
    // scia del movimento
    ctx.globalCompositeOperation = 'lighter'; const dir = h.sweep < 0 ? -1 : 1;
    for (let i = 0; i < 7; i++) { ctx.globalAlpha = fade * 0.055; ctx.fillStyle = h.color; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, L * 0.985, -dir * 0.5 * (1 - i / 7), 0, dir < 0); ctx.closePath(); ctx.fill(); } // sfuma allontanandosi dalla lamactx.globalAlpha = fade * 0.25; ctx.fillStyle = h.color;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, L, -0.5 * Math.sign(h.sweep || 1), 0, h.sweep < 0); ctx.closePath(); ctx.fill();
    return;
  }
  if (h.style === 'scroll') {
    // pergamena che si srotola con le righe dei nomi dei cattivi
    ctx.globalAlpha = fade;
    const W = h.width / 2, halo = ctx.createLinearGradient(0, -W - 12, 0, W + 12); halo.addColorStop(0, 'rgba(255,45,61,0)'); halo.addColorStop(0.2, 'rgba(255,45,61,0.5)'); halo.addColorStop(0.8, 'rgba(255,45,61,0.5)'); halo.addColorStop(1, 'rgba(255,45,61,0)'); ctx.fillStyle = halo; ctx.fillRect(0, -W - 12, L, h.width + 24);
    const paper = ctx.createLinearGradient(0, -W, 0, W); paper.addColorStop(0, '#c79f5c'); paper.addColorStop(0.12, '#fbeec4'); paper.addColorStop(0.5, h.color); paper.addColorStop(0.88, '#ecd49a'); paper.addColorStop(1, '#a77c3c'); ctx.fillStyle = paper; ctx.fillRect(0, -W, L, h.width);
    ctx.fillStyle = '#5a1a1a';
    for (let x = 30, row = 0; x < L - 30; x += 46, row++) {
      for (let r = 0; r < 3; r++) { const w = 18 + ((row * 7 + r * 13) % 20); ctx.fillRect(x, -h.width * 0.32 + r * h.width * 0.26, w, 3); }
    }
    ctx.strokeStyle = '#c4102a'; ctx.lineWidth = 2.5; // croci rosse sui nomi
    for (let x = 60; x < L - 40; x += 138) { ctx.beginPath(); ctx.moveTo(x - 8, -8); ctx.lineTo(x + 8, 8); ctx.moveTo(x + 8, -8); ctx.lineTo(x - 8, 8); ctx.stroke(); }
    // rotolo alla punta
    const g = ctx.createLinearGradient(L - 14, 0, L + 14, 0); g.addColorStop(0, '#c9a868'); g.addColorStop(0.5, '#fff0c8'); g.addColorStop(1, '#a07a3a');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(L, 0, 14, h.width * 0.62, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#8a5a2b'; ctx.beginPath(); ctx.arc(L, 0, 5 + Math.sin(time * 20) * 1, 0, TAU); ctx.fill();
    { const g2 = ctx.createLinearGradient(-15, 0, 15, 0); g2.addColorStop(0, '#8a6430'); g2.addColorStop(0.4, '#fff3d0'); g2.addColorStop(1, '#8a6430'); ctx.fillStyle = g2; plate(ctx, -15, -W * 1.24, 30, W * 2.48, 9); ctx.fill(); } // rotolo da cui si srotolano i due lati
    return;
  }
  // catena (con l'uncino in punta per la catena lanciata); arroventata se e' un muro
  ctx.globalAlpha = fade;
  if (h.style === 'chain') {
    ctx.globalCompositeOperation = 'lighter'; { const heat = ctx.createLinearGradient(0, -h.width, 0, h.width); heat.addColorStop(0, 'rgba(255,90,31,0)'); heat.addColorStop(0.5, 'rgba(255,110,40,0.75)'); heat.addColorStop(1, 'rgba(255,90,31,0)'); ctx.fillStyle = heat; } ctx.globalAlpha = fade * (0.75 + 0.2 * Math.sin(time * 12));
    ctx.fillRect(0, -h.width, L, h.width * 2); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = fade;
  }
  ctx.strokeStyle = '#3a2c1c'; ctx.lineWidth = 7;
  const end = h.style === 'chain' ? L : L - 30;
  for (let x = 8; x < end; x += 24) { ctx.beginPath(); ctx.ellipse(x, 0, 11, (x / 24) % 2 < 1 ? h.width * 0.3 : 4, 0, 0, TAU); ctx.stroke(); }
  ctx.strokeStyle = h.color; ctx.lineWidth = 3.5;
  for (let x = 8; x < end; x += 24) { ctx.beginPath(); ctx.ellipse(x, 0, 11, (x / 24) % 2 < 1 ? h.width * 0.3 : 4, 0, 0, TAU); ctx.stroke(); }
  if (h.style === 'chain') return;
  ctx.save(); ctx.translate(L, 0);
  ctx.shadowColor = '#ff6a1f'; ctx.shadowBlur = 12;
  ctx.strokeStyle = '#d8d0c0'; ctx.lineWidth = 7; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-30, 0); ctx.lineTo(0, 0); ctx.arc(-10, 14, 17, -0.6, Math.PI * 0.95); ctx.stroke();
  ctx.fillStyle = '#d8d0c0'; ctx.beginPath(); ctx.moveTo(-28, 14); ctx.lineTo(-34, 4); ctx.lineTo(-20, 8); ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawCircle(ctx: CanvasRenderingContext2D, h: BossHazard, time: number) {
  if (drawStyledCircle(ctx, h, time)) return;
  const charging = h.t < h.telegraph;
  ctx.save();
  if (charging) {
    const prog = h.t / Math.max(0.01, h.telegraph);
    // la zona si accende dal bordo verso il centro, e un cerchio dal centro arriva al bordo quando parte il colpo
    const g = ctx.createRadialGradient(h.x, h.y, 0, h.x, h.y, h.radius); g.addColorStop(0, rgba(h.color, 0.06 + 0.14 * prog)); g.addColorStop(0.72, rgba(h.color, 0.13 + 0.13 * prog)); g.addColorStop(1, rgba(h.color, 0.4));
    ctx.globalAlpha = 0.85 + 0.15 * Math.sin(time * 16); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(h.x, h.y, h.radius, 0, TAU); ctx.fill();
    ctx.globalAlpha = 0.3 + 0.35 * prog; ctx.strokeStyle = h.color; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(h.x, h.y, h.radius * prog, 0, TAU); ctx.stroke();
    ctx.globalAlpha = 0.9; ctx.strokeStyle = h.color; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(h.x, h.y, h.radius, 0, TAU); ctx.stroke();
    if (h.style === 'gift' && h.fromX === undefined) { // pacco regalo che cade: scatola con nastro dorato che si ingrandisce
      const s = h.radius * (0.35 + 0.25 * prog); ctx.globalAlpha = 0.85;
      ctx.save(); ctx.translate(h.x, h.y); giftBox(ctx, s, h.color); ctx.restore();
    }
    if (h.style === 'frost') { ctx.strokeStyle = '#ffffff'; ctx.globalAlpha = 0.7 * prog; ctx.lineWidth = 2; for (let k = 0; k < 3; k++) { const a = k * Math.PI / 3; const r = h.radius * 0.45; ctx.beginPath(); ctx.moveTo(h.x - Math.cos(a) * r, h.y - Math.sin(a) * r); ctx.lineTo(h.x + Math.cos(a) * r, h.y + Math.sin(a) * r); ctx.stroke(); } }
    drawXmasTelegraph(ctx, h, time, prog);
    ctx.restore(); return;
  }
  const at = h.t - h.telegraph;
  if (h.continuous) {
    // pozza persistente (acido, inchiostro)
    const life = Math.min(1, (h.active - at) / 0.4, at / 0.2);
    const g = ctx.createRadialGradient(h.x, h.y, 0, h.x, h.y, h.radius);
    if (h.style === 'frost') { g.addColorStop(0, 'rgba(220,250,255,0.6)'); g.addColorStop(0.7, 'rgba(110,200,255,0.42)'); g.addColorStop(1, 'rgba(110,200,255,0)'); }
    else if (h.style === 'hellfire') { g.addColorStop(0, 'rgba(255,200,80,0.6)'); g.addColorStop(0.6, 'rgba(255,80,20,0.45)'); g.addColorStop(1, 'rgba(160,20,0,0)'); }
    else { g.addColorStop(0, 'rgba(160,255,80,0.55)'); g.addColorStop(0.7, 'rgba(90,200,40,0.4)'); g.addColorStop(1, 'rgba(90,200,40,0)'); }
    ctx.globalAlpha = Math.max(0, life);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(h.x, h.y, h.radius * (1 + 0.04 * Math.sin(time * 4)), 0, TAU); ctx.fill();
    if (h.style === 'frost' || h.style === 'hellfire') { ctx.fillStyle = h.style === 'frost' ? 'rgba(255,255,255,0.8)' : 'rgba(255,230,120,0.8)'; for (let k = 0; k < 6; k++) { const a = k * 1.05 + (h.style === 'frost' ? time * 0.4 : 0); const r = h.radius * (0.15 + 0.6 * ((k * 0.29 + (h.style === 'hellfire' ? time * 0.6 : 0)) % 1)); ctx.beginPath(); ctx.arc(h.x + Math.cos(a) * r, h.y + Math.sin(a) * r - (h.style === 'hellfire' ? (time * 30 + k * 9) % 14 : 0), 2 + (k % 3), 0, TAU); ctx.fill(); } }
  } else if (drawXmasImpact(ctx, h, time, Math.min(1, at / Math.max(0.01, h.active)))) {
    // impatto disegnato a mano (spuntoni, colonne di fuoco, scatole a sorpresa...)
  } else {
    // esplosione istantanea
    const k = Math.min(1, at / Math.max(0.01, h.active));
    softBurst(ctx, h.x, h.y, h.radius, k, h.color, h.x * 0.31 + h.y, h.style === 'gift' ? [h.color, '#ffd76b', '#ffffff', '#ff4d5e'] : h.style === 'coal' ? ['#2c2626', '#ff8a3d', '#ffd27a'] : undefined);
  }
  ctx.restore();
}

/** Preavviso animato delle zone di Natale: oggetti che cadono o vengono lanciati, crepe, scatole che tremano. */
function drawXmasTelegraph(ctx: CanvasRenderingContext2D, h: BossHazard, time: number, prog: number) {
  const x = h.x, y = h.y, r = h.radius;
  if (h.fromX !== undefined && h.fromY !== undefined) {
    // lancio a parabola: l'oggetto vola dal boss alla zona, con l'ombra che cresce a terra
    const px = h.fromX + (x - h.fromX) * prog, py = h.fromY + (y - h.fromY) * prog;
    const height = 4 * prog * (1 - prog) * (160 + Math.hypot(x - h.fromX, y - h.fromY) * 0.25);
    ctx.globalAlpha = 0.35 * prog; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(x, y, r * 0.45 * prog, r * 0.22 * prog, 0, 0, TAU); ctx.fill();
    ctx.globalAlpha = 1;
    drawThrownObject(ctx, h.style, h.color, px, py - height, 14 + 6 * Math.sin(prog * Math.PI), time * 8);
    return;
  }
  if (h.style === 'icicle' || h.style === 'ornament') {
    // cade dall'alto: piu' si avvicina, piu' l'ombra si stringe e si scurisce
    const fall = (1 - prog) * (1 - prog) * 520;
    ctx.globalAlpha = 0.2 + 0.4 * prog; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(x, y, r * (0.25 + 0.3 * prog), r * (0.12 + 0.15 * prog), 0, 0, TAU); ctx.fill();
    ctx.globalAlpha = Math.min(1, prog * 3);
    drawThrownObject(ctx, h.style, h.color, x, y - fall - 10, h.style === 'icicle' ? 22 : 18, 0);
    return;
  }
  if (h.style === 'icespike' || h.style === 'needles' || h.style === 'firepillar') {
    // crepe nel terreno che si allargano
    ctx.globalAlpha = 0.85 * prog; ctx.strokeStyle = h.style === 'firepillar' ? '#ffb347' : '#ffffff'; ctx.lineWidth = 2;
    const cs = x * 0.37 + y * 0.71; ctx.lineCap = 'round';
    for (let k = 0; k < 5; k++) { // crepe vere, diverse in ogni zona
      const a = k * 1.256 + noise(cs, k) * 0.9, len = r * (0.6 + 0.35 * noise(cs, k + 9)) * prog, ex = x + Math.cos(a) * len, ey = y + Math.sin(a) * len; ctx.lineWidth = 2.4 - 0.2 * k; boltPath(ctx, x, y, ex, ey, r * 0.16, cs + k, 5); ctx.stroke();
      if (k % 2 === 0) { const b = a + 0.7, mx = x + Math.cos(a) * len * 0.6, my = y + Math.sin(a) * len * 0.6; ctx.lineWidth = 1.3; boltPath(ctx, mx, my, mx + Math.cos(b) * len * 0.35, my + Math.sin(b) * len * 0.35, r * 0.08, cs + k + 20, 4); ctx.stroke(); }
    }
    if (h.style === 'firepillar') { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.8 * prog; drawGlow(ctx, x, y, r * 0.62 * (1 + 0.15 * Math.sin(time * 30)), '#ff6a1f', false); ctx.globalCompositeOperation = 'source-over'; }
    return;
  }
  if (h.style === 'jackbox') {
    // scatola a sorpresa che trema sempre di piu' prima di aprirsi
    const shake = Math.sin(time * 50) * 0.25 * prog; const sz = r * 1.1;
    ctx.save(); ctx.translate(x, y); ctx.rotate(shake); ctx.globalAlpha = 1;
    jackBox(ctx, sz, h.color, 0, 0, time);
    ctx.restore();
    return;
  }
  if (h.style === 'smoke') {
    // fumo che esce dal camino: sbuffi grigi che girano e si addensano
    for (let k = 0; k < 12; k++) {
      const a = k / 12 * TAU + time * 2, q = (k * 0.37 + time * 0.5) % 1, rr = r * (0.2 + 0.6 * q);
      ctx.globalAlpha = (0.3 + 0.4 * prog) * Math.sin(Math.min(1, q * 1.15) * Math.PI) ** 0.5; drawGlow(ctx, x + Math.cos(a) * rr, y + Math.sin(a) * rr - prog * 10, (22 + 18 * prog) * (0.8 + 0.5 * noise(3, k)), '#cfd3da', false);
    }
    ctx.globalAlpha = 0.9; ctx.fillStyle = '#7a2a1a'; ctx.strokeStyle = '#3a1208'; ctx.lineWidth = 2;
    const w = 34 * prog; ctx.fillRect(x - w, y - w * 0.5, w * 2, w); ctx.strokeRect(x - w, y - w * 0.5, w * 2, w);
    return;
  }
  if (h.style === 'land') {
    // ombra del boss in arrivo dal cielo
    ctx.save(); ctx.translate(x, y); ctx.scale(1, 0.6); ctx.globalAlpha = 0.35 + 0.5 * prog; const q = r * (0.35 + 0.65 * prog), g = ctx.createRadialGradient(0, 0, 0, 0, 0, q); g.addColorStop(0, 'rgba(0,0,0,0.95)'); g.addColorStop(0.55, 'rgba(0,0,0,0.7)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, q, 0, TAU); ctx.fill(); ctx.restore();
  }
}

/** Oggetto in volo (lanciato o in caduta). */
function drawThrownObject(ctx: CanvasRenderingContext2D, style: HazardStyle, color: string, x: number, y: number, size: number, rot: number) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  if (style === 'icicle') {
    ctx.rotate(-rot + Math.PI / 2);
    icicle(ctx, size * 1.6, size * 0.5, color);
  } else if (style === 'ornament') {
    const g = ctx.createRadialGradient(-size * 0.3, -size * 0.3, 2, 0, 0, size); g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, color); g.addColorStop(1, '#2a0a14');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, size, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffd76b'; ctx.fillRect(-size * 0.3, -size * 1.2, size * 0.6, size * 0.35);
  } else if (style === 'coal') {
    ctx.globalCompositeOperation = 'lighter'; drawGlow(ctx, 0, 0, size * 2.1, '#ff6a1f', false); ctx.globalCompositeOperation = 'source-over'; coal(ctx, size);
  } else {
    // regalo
    drawGlow(ctx, 0, 0, size * 1.7, color, false); giftBox(ctx, size * 1.6, color);
  }
  ctx.restore();
}

/** Impatto animato delle zone di Natale. Restituisce false per usare l'esplosione normale. */
function drawXmasImpact(ctx: CanvasRenderingContext2D, h: BossHazard, time: number, k: number): boolean {
  const x = h.x, y = h.y, r = h.radius;
  if (h.style === 'icespike' || h.style === 'needles') {
    // spuntoni che escono dal terreno, restano un attimo e si sciolgono
    const rise = Math.min(1, k / 0.15); const fade = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
    const ice = h.style === 'icespike';
    ctx.globalAlpha = fade;
    const n = ice ? 5 : 7;
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU + (x + y) * 0.013; const ox = Math.cos(a) * r * 0.35, oy = Math.sin(a) * r * 0.25;
      const hgt = r * (ice ? 1.3 : 1.0) * rise * (0.7 + 0.3 * ((i * 37) % 5) / 4); const w = r * (ice ? 0.28 : 0.14);
      spike(ctx, x + ox, y + oy, w, hgt, ice ? '#4fa9de' : '#0f5a2c', ice ? '#f4fdff' : '#8dffbb');
    }
    if (k < 0.2) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 1 - k * 5; drawGlow(ctx, x, y, r * (1.1 + k * 2), h.color); }
    return true;
  }
  if (h.style === 'firepillar') {
    // colonna di fuoco che sale tremolando
    ctx.globalCompositeOperation = 'lighter';
    const end = Math.max(0, k - 0.6) / 0.4, hgt = r * 3.2 * Math.min(1, k / 0.12) * (1 - end * 0.8);
    ctx.globalAlpha = 1 - end * end; flames(ctx, x, y, r * 0.78 * (1 - end * 0.7), hgt, time, x * 0.13 + y * 0.07);
    return true;
  }
  if (h.style === 'jackbox') {
    // la scatola si apre e salta fuori il pupazzo a molla
    const sz = r * 1.1; const pop = Math.min(1, k / 0.2); const bounce = Math.sin(k * Math.PI * 5) * (1 - k) * 0.25;
    ctx.globalAlpha = k > 0.75 ? (1 - k) / 0.25 : 1;
    ctx.save(); ctx.translate(x, y); jackBox(ctx, sz, h.color, Math.max(0.01, pop), bounce, time); ctx.restore();
    return true;
  }
  if (h.style === 'smoke' || h.style === 'land') {
    // nuvola di fuliggine o polvere che si allarga
    for (let i = 0; i < 16; i++) { // nuvolette sfumate di misure diverse, non dischi piatti
      const a = i / 16 * TAU + noise(7, i) * 0.4, rr = r * (0.4 + 0.8 * k) * (0.8 + 0.4 * noise(8, i));
      ctx.globalAlpha = 0.55 * (1 - k); drawGlow(ctx, x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.6, (28 + 26 * k) * (0.7 + 0.6 * noise(9, i)), h.style === 'smoke' ? '#a3a6ad' : '#e9f3ff', false);
    }
    ctx.globalAlpha = 0.7 * (1 - k); ctx.strokeStyle = h.style === 'smoke' ? '#ff2d3d' : '#bff0ff'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.ellipse(x, y, r * (0.6 + 0.6 * k), r * (0.35 + 0.35 * k), 0, 0, TAU); ctx.stroke();
    return true;
  }
  if (h.style === 'ornament' || h.style === 'icicle') {
    // vetro o ghiaccio che va in frantumi
    softBurst(ctx, x, y, r, k, h.color, x * 0.31 + y, h.style === 'icicle' ? ['#f2fdff', '#9fdcff'] : [h.color, '#ffd76b', '#ffffff']);
    return true;
  }
  return false;
}

/** Fendente a ventaglio: il preavviso si riempie, poi una mezzaluna attraversa il ventaglio. */
function drawCone(ctx: CanvasRenderingContext2D, h: BossHazard, time: number) {
  if (h.t >= h.telegraph && !h.harmless) {
    // il colpo prende tutto il cono nello stesso istante: la zona resta accesa e sfuma, la lama ci passa sopra
    const k = Math.min(1, (h.t - h.telegraph) / Math.max(0.01, h.active)); ctx.save(); ctx.globalAlpha = 0.4 * (1 - k); ctx.fillStyle = h.color;
    ctx.beginPath(); ctx.moveTo(h.x, h.y); ctx.arc(h.x, h.y, h.radius, h.angle - h.spread / 2, h.angle + h.spread / 2); ctx.closePath(); ctx.fill(); ctx.restore();
  }
  if (drawStyledCone(ctx, h)) return;
  const charging = h.t < h.telegraph;
  const a0 = h.angle - h.spread / 2, a1 = h.angle + h.spread / 2;
  ctx.save();
  if (charging) {
    const prog = h.t / Math.max(0.01, h.telegraph);
    ctx.globalAlpha = 0.16 + 0.08 * Math.sin(time * 16); ctx.fillStyle = h.color;
    ctx.beginPath(); ctx.moveTo(h.x, h.y); ctx.arc(h.x, h.y, h.radius, a0, a1); ctx.closePath(); ctx.fill();
    ctx.globalAlpha = 0.35; ctx.beginPath(); ctx.moveTo(h.x, h.y); ctx.arc(h.x, h.y, h.radius * prog, a0, a1); ctx.closePath(); ctx.fill();
    ctx.globalAlpha = 0.9; ctx.strokeStyle = h.color; ctx.lineWidth = 2; ctx.setLineDash([12, 8]);
    ctx.beginPath(); ctx.moveTo(h.x, h.y); ctx.arc(h.x, h.y, h.radius, a0, a1); ctx.closePath(); ctx.stroke(); ctx.setLineDash([]);
    ctx.restore(); return;
  }
  const k = Math.min(1, (h.t - h.telegraph) / Math.max(0.01, h.active));
  if (h.style === 'bite') {
    // fauci: due file di denti che si chiudono
    const close = Math.min(1, k * 2.5); ctx.globalAlpha = 1 - Math.max(0, k - 0.5) * 2;
    const g = ctx.createRadialGradient(h.x, h.y, 0, h.x, h.y, h.radius); g.addColorStop(0, 'rgba(20,0,16,0.75)'); g.addColorStop(0.7, 'rgba(70,0,46,0.55)'); g.addColorStop(1, 'rgba(150,20,90,0.3)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(h.x, h.y); ctx.arc(h.x, h.y, h.radius, a0, a1); ctx.closePath(); ctx.fill();
    for (const side of [-1, 1]) { ctx.save(); ctx.translate(h.x, h.y); ctx.rotate(h.angle + side * (h.spread / 2) * (1 - close)); ctx.translate(0, side * h.radius * 0.085); jaw(ctx, h.radius, side, '#a8306e'); ctx.restore(); }
    ctx.restore(); return;
  }
  // frustata: mezzaluna luminosa che attraversa il ventaglio
  ctx.globalCompositeOperation = 'lighter';
  const sweepA = a0 + (a1 - a0) * Math.min(1, k * 1.6);
  ctx.save(); ctx.translate(h.x, h.y); ctx.globalAlpha = 1 - k; crescent(ctx, h.radius, Math.max(a0, sweepA - 1), sweepA, h.color); ctx.restore();
  if (h.style === 'birch') {
    // rametti di betulla lungo la frustata
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = Math.min(1, (1 - k) * 1.8); ctx.lineCap = 'round';
    for (let i = 0; i < 9; i++) { // fascio di verghe curve che resta indietro rispetto alla mano
      const n0 = noise(3, i), far = h.radius * (0.72 + 0.26 * n0), lag = 0.12 + 0.05 * i, bx = h.x + Math.cos(sweepA) * h.radius * 0.16, by = h.y + Math.sin(sweepA) * h.radius * 0.16, m = sweepA - lag * 0.25, e = sweepA - lag, ex = h.x + Math.cos(e) * far, ey = h.y + Math.sin(e) * far;
      for (const [c, w] of [['#2a1608', 5], [i % 2 ? '#8a5c32' : '#c79a63', 2.6]] as const) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(bx, by); ctx.quadraticCurveTo(h.x + Math.cos(m) * far * 0.6, h.y + Math.sin(m) * far * 0.6, ex, ey); const tx = h.x + Math.cos(e + 0.02) * far * 0.8, ty = h.y + Math.sin(e + 0.02) * far * 0.8; ctx.moveTo(tx, ty); ctx.lineTo(tx + Math.cos(e + 0.6) * 16, ty + Math.sin(e + 0.6) * 16); ctx.stroke(); }
    }
  }
  ctx.restore();
}

/** Vento della bufera: strisce di neve che attraversano la zona intorno al giocatore. */
function drawWind(ctx: CanvasRenderingContext2D, h: BossHazard, state: GameState) {
  const p = state.player.pos; const time = state.time;
  const charging = h.t < h.telegraph;
  const life = charging ? h.t / Math.max(0.01, h.telegraph) : Math.min(1, (h.telegraph + h.active - h.t) / 0.4);
  const ca = Math.cos(h.angle), sa = Math.sin(h.angle);
  ctx.save();
  if (charging) {
    // frecce che indicano la direzione del vento
    ctx.globalAlpha = 0.6 * life; ctx.fillStyle = '#dff6ff';
    for (let i = -1; i <= 1; i++) {
      const bx = p.x + ca * (90 + i * 50 + (time * 120) % 50), by = p.y + sa * (90 + i * 50 + (time * 120) % 50);
      ctx.save(); ctx.translate(bx, by); ctx.rotate(h.angle);
      ctx.beginPath(); ctx.moveTo(18, 0); ctx.lineTo(-6, -14); ctx.lineTo(0, 0); ctx.lineTo(-6, 14); ctx.closePath(); ctx.fill(); ctx.restore();
    }
  }
  ctx.globalAlpha = 0.65 * Math.max(0, life); ctx.strokeStyle = '#ffffff'; ctx.lineCap = 'round';
  for (let i = 0; i < 46; i++) {
    const lane = ((i * 97) % 1400) - 700; const speed = 900 + (i % 5) * 120;
    const along = ((time * speed + i * 211) % 1600) - 800;
    const x = p.x + ca * along - sa * lane, y = p.y + sa * along + ca * lane;
    const len = 30 + (i % 4) * 14;
    ctx.lineWidth = 1 + (i % 3);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - ca * len, y - sa * len); ctx.stroke();
  }
  ctx.restore();
}

/** Palla di neve di vetro: si chiude intorno al giocatore; dentro nevica. */
function drawDome(ctx: CanvasRenderingContext2D, h: BossHazard, time: number) {
  const charging = h.t < h.telegraph;
  ctx.save();
  if (charging) {
    const prog = h.t / Math.max(0.01, h.telegraph);
    const rr = h.radius * (1.7 - 0.7 * prog);
    ctx.globalAlpha = 0.25 + 0.5 * prog; ctx.strokeStyle = h.color; ctx.lineWidth = 3; ctx.setLineDash([16, 10]); ctx.lineDashOffset = -time * 60;
    ctx.beginPath(); ctx.arc(h.x, h.y, rr, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    ctx.globalAlpha = 0.12; ctx.fillStyle = h.color; ctx.beginPath(); ctx.arc(h.x, h.y, h.radius, 0, TAU); ctx.fill();
    ctx.restore(); return;
  }
  const life = Math.min(1, (h.telegraph + h.active - h.t) / 0.3, (h.t - h.telegraph) / 0.15);
  ctx.globalAlpha = Math.max(0, life);
  const g = ctx.createRadialGradient(h.x - h.radius * 0.3, h.y - h.radius * 0.3, h.radius * 0.1, h.x, h.y, h.radius);
  g.addColorStop(0, 'rgba(255,255,255,0.10)'); g.addColorStop(0.8, 'rgba(160,220,255,0.16)'); g.addColorStop(1, 'rgba(200,240,255,0.45)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(h.x, h.y, h.radius, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#e6fbff'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(h.x, h.y, h.radius, 0, TAU); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(h.x, h.y, h.radius * 0.82, -2.6, -1.9); ctx.stroke();
  // base dorata
  { const R = h.radius, y0 = h.y + R * 0.9, wood = ctx.createLinearGradient(h.x - R * 0.72, 0, h.x + R * 0.72, 0); wood.addColorStop(0, '#5a3208'); wood.addColorStop(0.3, '#d99a3a'); wood.addColorStop(0.45, '#ffe2a0'); wood.addColorStop(0.62, '#c07f26'); wood.addColorStop(1, '#4a2806');
    ctx.fillStyle = wood; ctx.beginPath(); ctx.moveTo(h.x - R * 0.56, y0); ctx.bezierCurveTo(h.x - R * 0.58, y0 + R * 0.09, h.x - R * 0.72, y0 + R * 0.08, h.x - R * 0.72, y0 + R * 0.17); ctx.ellipse(h.x, y0 + R * 0.17, R * 0.72, R * 0.09, 0, Math.PI, 0, true); ctx.bezierCurveTo(h.x + R * 0.72, y0 + R * 0.08, h.x + R * 0.58, y0 + R * 0.09, h.x + R * 0.56, y0); ctx.ellipse(h.x, y0, R * 0.56, R * 0.07, 0, 0, Math.PI); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,236,180,0.85)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(h.x, y0, R * 0.56, R * 0.07, 0, 0, Math.PI); ctx.stroke(); ctx.strokeStyle = 'rgba(60,30,0,0.45)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(h.x, y0 + R * 0.08, R * 0.61, R * 0.075, 0, 0.1, Math.PI - 0.1); ctx.stroke(); }
  // neve che turbina dentro
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 26; i++) {
    const a = i * 2.4 + time * (0.6 + (i % 3) * 0.3); const rr = h.radius * (0.15 + 0.75 * ((i * 0.37) % 1));
    ctx.globalAlpha = Math.max(0, life) * 0.8; ctx.beginPath(); ctx.arc(h.x + Math.cos(a) * rr, h.y + Math.sin(a) * rr + Math.sin(time * 2 + i) * 6, 1.5 + (i % 3), 0, TAU); ctx.fill();
  }
  ctx.restore();
}

function drawRing(ctx: CanvasRenderingContext2D, h: BossHazard, time: number) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = h.color; ctx.lineCap = 'round';
  const step = TAU / h.gapCount;
  const each = (f: (a0: number, a1: number) => void) => { for (let g = 0; g < h.gapCount; g++) f(h.gapAngle + g * step + h.gapSize / 2, h.gapAngle + (g + 1) * step - h.gapSize / 2); };
  if (h.style !== 'candy') each((a0, a1) => arcBand(ctx, h.x, h.y, h.radius, a0, a1, h.width, h.color));
  else each((a0, a1) => { // rosso pieno sotto le strisce: con il cuore bianco delle altre onde diventava rosa
    ctx.beginPath(); ctx.arc(h.x, h.y, h.radius, a0, a1); ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = h.color; ctx.globalAlpha = 0.07; for (const q of [2.3, 2, 1.7, 1.4]) { ctx.lineWidth = h.width * q; ctx.stroke(); }
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.lineWidth = h.width; ctx.strokeStyle = '#c4122a'; ctx.stroke(); ctx.lineWidth = h.width * 0.8; ctx.strokeStyle = '#ff2f45'; ctx.stroke();
  });
  if (h.style === 'candy') {
    // onda a strisce bianche e rosse come un bastoncino di zucchero
    ctx.globalCompositeOperation = 'source-over'; ctx.lineCap = 'butt';
    ctx.strokeStyle = '#ffffff'; ctx.globalAlpha = 0.95; ctx.setLineDash([18, 18]); ctx.lineDashOffset = -h.radius * 0.5;
    ctx.lineWidth = h.width * 0.8; each((a0, a1) => { ctx.beginPath(); ctx.arc(h.x, h.y, h.radius, a0, a1); ctx.stroke(); }); ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = h.width * 0.14; ctx.lineCap = 'round'; each((a0, a1) => { ctx.beginPath(); ctx.arc(h.x, h.y, h.radius - h.width * 0.24, a0, a1); ctx.stroke(); });
  } else drawRingDetail(ctx, h, time);
  ctx.restore();
}

function drawWell(ctx: CanvasRenderingContext2D, h: BossHazard, time: number) {
  if (drawStyledWell(ctx, h, time)) return;
  const charging = h.t < h.telegraph;
  ctx.save();
  const life = charging ? h.t / Math.max(0.01, h.telegraph) * 0.5 : Math.min(1, (h.telegraph + h.active - h.t) / 0.4);
  ctx.globalAlpha = Math.max(0, life);
  const g = ctx.createRadialGradient(h.x, h.y, 0, h.x, h.y, h.radius);
  if (h.style === 'sack') { g.addColorStop(0, 'rgba(10,5,0,0.95)'); g.addColorStop(0.2, 'rgba(60,35,10,0.8)'); g.addColorStop(0.5, 'rgba(255,100,30,0.18)'); g.addColorStop(1, 'rgba(255,100,30,0)'); }
  else { g.addColorStop(0, 'rgba(0,0,0,0.95)'); g.addColorStop(0.18, 'rgba(10,0,25,0.85)'); g.addColorStop(0.45, h.style === 'snowglobe' ? 'rgba(140,210,255,0.3)' : 'rgba(120,40,200,0.25)'); g.addColorStop(1, h.style === 'snowglobe' ? 'rgba(140,210,255,0)' : 'rgba(60,20,120,0)'); }
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(h.x, h.y, h.radius, 0, TAU); ctx.fill();
  ctx.save(); ctx.strokeStyle = h.color; ctx.lineCap = 'butt'; ctx.lineJoin = 'round';
  // bracci che si allargano verso il centro: tratti corti di spessore crescente, senza spigoli
  for (let arm = 0; arm < 4; arm++) for (let j = 0; j < 8; j++) {
    ctx.globalAlpha = Math.max(0, life) * (0.1 + 0.06 * j); ctx.lineWidth = 1.5 + j * 0.9; ctx.beginPath();
    for (let k = 0; k <= 12; k++) { const t = (j + k / 12) / 8, r = h.radius * (1 - t) + 20, a = arm * (TAU / 4) + t * 4 + time * 2.4; ctx.lineTo(h.x + Math.cos(a) * r, h.y + Math.sin(a) * r); }
    ctx.stroke();
  }
  ctx.restore();
  if (h.style === 'sack') {
    // bocca del sacco di Krampus: corda che gira e carbone che vortica
    ctx.globalAlpha = Math.max(0, life); ctx.strokeStyle = '#8a6a3a'; ctx.lineWidth = 7; ctx.setLineDash([10, 6]); ctx.lineDashOffset = time * 40;
    ctx.beginPath(); ctx.arc(h.x, h.y, 70, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    for (let k = 0; k < 10; k++) { const a = k * 0.63 - time * 3, q = (k * 0.31 + time * 0.4) % 1, r = h.radius * (0.25 + 0.6 * q); ctx.globalAlpha = Math.max(0, life) * Math.sin(q * Math.PI) ** 0.5; ctx.save(); ctx.translate(h.x + Math.cos(a) * r, h.y + Math.sin(a) * r); ctx.rotate(a * 2); coal(ctx, 7); ctx.restore(); }
  } else if (!h.harmless) { ctx.globalAlpha = Math.max(0, life); ctx.strokeStyle = h.color; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(h.x, h.y, 58 + 4 * Math.sin(time * 8), 0, TAU); ctx.stroke(); }
  ctx.restore();
}

/** Disegna le zone di pericolo (in coordinate del mondo). */
export function drawBossHazards(ctx: CanvasRenderingContext2D, state: GameState, layer: 'ground' | 'top'): void {
  const list = state.bossHazards as BossHazard[] | undefined;
  if (!list || list.length === 0) return;
  if (layer === 'ground') {
    // a terra, sotto i nemici: pozzi gravitazionali e zone
    for (const h of list) if (h.kind === 'well') drawWell(ctx, h, state.time);
    for (const h of list) if (h.kind === 'circle') drawCircle(ctx, h, state.time);
    for (const h of list) if (h.kind === 'cone') drawCone(ctx, h, state.time);
  } else {
    // sopra: raggi e onde d'urto
    for (const h of list) if (h.kind === 'beam') drawBeam(ctx, h, state.time);
    for (const h of list) if (h.kind === 'ring' && h.t >= h.telegraph) drawRing(ctx, h, state.time);
    for (const h of list) if (h.kind === 'dome') drawDome(ctx, h, state.time);
    for (const h of list) if (h.kind === 'wind') drawWind(ctx, h, state);
  }
}

/** Scudo esagonale del Cubo e aura della seconda fase, disegnati sul boss. */
export function drawBossAura(ctx: CanvasRenderingContext2D, boss: Enemy, time: number): void {
  const ai = (boss as any).ai as BossAI | undefined;
  if (!ai) return;
  ctx.save();
  if (ai.enraged) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.25 + 0.1 * Math.sin(time * 6);
    const g = ctx.createRadialGradient(0, 0, boss.radius * 0.6, 0, 0, boss.radius * 1.5);
    g.addColorStop(0, 'rgba(255,40,80,0)'); g.addColorStop(0.7, 'rgba(255,40,80,0.6)'); g.addColorStop(1, 'rgba(255,40,80,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, boss.radius * 1.5, 0, TAU); ctx.fill();
  }
  if (ai.shield > 0) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = '#5cff8c'; ctx.lineWidth = 3; ctx.globalAlpha = 0.5 + 0.3 * Math.sin(time * 10);
    const R = boss.radius * 1.35;
    ctx.beginPath(); for (let k = 0; k <= 6; k++) { const a = k / 6 * TAU + time * 0.5; const x = Math.cos(a) * R, y = Math.sin(a) * R; if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); } ctx.stroke();
    ctx.globalAlpha *= 0.25; ctx.fillStyle = '#5cff8c'; ctx.fill();
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// POSE: animazioni del corpo dei boss (salto, schiacciata, giravolta, risata...)
// ---------------------------------------------------------------------------
/** sa, ss: allungamento `ss` lungo la direzione `sa` (rad) */
export interface BossPose { lift: number; sx: number; sy: number; rot: number; dx: number; alpha: number; shadow: number; sa: number; ss: number }

/** Trasformazione da applicare allo sprite del boss durante una mossa animata (null = nessuna). */
export function bossPose(boss: Enemy, time: number): BossPose | null {
  const ai = (boss as any).ai as BossAI | undefined;
  const p = ai?.pose;
  const o: BossPose = { lift: 0, sx: 1, sy: 1, rot: 0, dx: 0, alpha: 1, shadow: 1, sa: 0, ss: 0 };
  if (!p) {
    if (!ai || isChristmasType(boss.type)) return null;
    // a riposo: galleggia e si inclina appena nella direzione in cui si muove
    o.lift = Math.sin(time * 1.7) * boss.radius * 0.05; o.rot = Math.max(-0.12, Math.min(0.12, boss.vel.x * 0.0015));
    return o;
  }
  const k = Math.min(1, p.t / p.dur);
  switch (p.kind) {
    case 'jump': { const h = Math.sin(k * Math.PI); o.lift = h * 280; o.sx = o.sy = 1 + 0.3 * h; o.shadow = 1 - 0.55 * h; break; }
    case 'squash': { const e = Math.sin(k * Math.PI) * (1 - k * 0.5); o.sx = 1 + 0.28 * e; o.sy = 1 - 0.22 * e; break; }
    case 'spin': { const ease = k < 0.15 ? k / 0.15 : k > 0.85 ? (1 - k) / 0.15 : 1; o.rot = p.t * 14 * ease * p.dir; o.sx = o.sy = 1 + 0.05 * ease; break; }
    case 'shake': { o.dx = Math.sin(time * 70) * 5 * (0.4 + 0.6 * k); o.rot = Math.sin(time * 55) * 0.05; break; }
    case 'swell': { const e = Math.min(1, k * 1.1); o.sx = o.sy = 1 + 0.2 * e * e; o.dx = Math.sin(time * 60) * 2 * e; break; }
    case 'vanish': { o.sx = o.sy = Math.max(0, 1 - k); o.rot = k * k * 8; o.alpha = 1 - k; o.shadow = 1 - k; break; }
    case 'appear': { const b = 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2); o.sx = o.sy = Math.max(0, b); o.alpha = Math.min(1, k * 2); o.shadow = k; break; }
    case 'hidden': { o.alpha = 0; o.sx = o.sy = 0.01; o.shadow = 0; break; }
    case 'laugh': { const w = Math.abs(Math.sin(k * Math.PI * 6)); o.sy = 1 - 0.13 * w; o.sx = 1 + 0.1 * w; o.lift = w * 10; break; }
    case 'swing': { o.rot = p.dir * Math.sin(k * Math.PI) * 0.55; o.sx = 1 + 0.06 * Math.sin(k * Math.PI); break; }
    case 'chomp': { const w = Math.abs(Math.sin(k * Math.PI * 4)); o.sy = 1 - 0.25 * w; o.sx = 1 + 0.14 * w; break; }
    case 'recoil': { const e = k < 0.2 ? k / 0.2 : (1 - k) / 0.8, r = boss.radius * 0.24 * e; o.dx = -Math.cos(p.dir) * r; o.lift = Math.sin(p.dir) * r; o.sa = p.dir; o.ss = -0.12 * e; break; }
    case 'lunge': { const e = Math.min(1, k * 6, (1 - k) * 5); o.sa = p.dir; o.ss = 0.3 * e; break; }
    case 'pulse': { const w = Math.abs(Math.sin(k * Math.PI * Math.max(1, p.dir))); o.sx = o.sy = 1 + 0.13 * w; break; }
    case 'turn': { const e = k * k * (3 - 2 * k); o.rot = e * TAU * p.dir; o.sx = o.sy = 1 + 0.06 * Math.sin(k * Math.PI); break; }
    case 'stomp': { const up = k < 0.75 ? Math.sin(k / 0.75 * Math.PI / 2) : Math.max(0, 1 - (k - 0.75) / 0.12); o.lift = up * boss.radius * 0.5; o.sy = 1 + 0.08 * up - (k > 0.87 ? 0.16 * (1 - k) / 0.13 : 0); o.shadow = 1 - 0.25 * up; break; }
  }
  return o;
}

/** Effetti intorno al boss durante le pose (scritte HO HO HO, fumo, gelo risucchiato, scie). Coordinate locali del boss. */
export function drawBossPoseFx(ctx: CanvasRenderingContext2D, boss: Enemy, time: number): void {
  const ai = (boss as any).ai as BossAI | undefined;
  const p = ai?.pose; if (!p) return;
  const k = Math.min(1, p.t / p.dur); const R = boss.radius;
  ctx.save();
  if (p.kind === 'laugh' && boss.type === 'boss_santa') {
    // "HO!" che salgono a ogni sobbalzo
    ctx.font = `900 ${Math.round(R * 0.45)}px sans-serif`; ctx.textAlign = 'center'; ctx.lineWidth = 5;
    for (let i = 0; i < 3; i++) {
      const t = k * 3 - i; if (t < 0 || t > 1.4) continue;
      ctx.globalAlpha = Math.max(0, 1 - t / 1.4);
      const x = (i - 1) * R * 0.8, y = -R * 1.1 - t * 60;
      ctx.strokeStyle = '#5a0010'; ctx.strokeText('HO!', x, y); ctx.fillStyle = i === 1 ? '#ffffff' : '#ff2d3d'; ctx.fillText('HO!', x, y);
    }
  } else if (p.kind === 'vanish' || p.kind === 'appear') {
    // sbuffi di fumo e neve (Natale) o di energia del colore del boss
    const e = p.kind === 'vanish' ? k : 1 - k; const xmas = isChristmasType(boss.type);
    const tone = xmas ? '#dfe6f2' : burstColor(boss.type, boss.color); if (!xmas) ctx.globalCompositeOperation = 'lighter';
    // nuvolette sfumate di misure diverse, non dischi piatti tutti uguali
    for (let i = 0; i < 14; i++) { const a = i / 14 * TAU + time * 0.8, w = 0.75 + 0.5 * Math.abs(Math.sin(i * 2.4)), r = R * (0.45 + 0.75 * e) * (0.85 + 0.3 * Math.abs(Math.cos(i * 1.7))); ctx.globalAlpha = (xmas ? 0.5 : 0.3) * Math.sin(e * Math.PI); drawGlow(ctx, Math.cos(a) * r, Math.sin(a) * r * 0.7, R * 0.42 * (0.6 + e) * w, tone, false); }
  } else if (p.kind === 'swell') {
    // aria gelida risucchiata verso il boss
    ctx.strokeStyle = boss.type === 'boss_frost_titan' ? '#dff6ff' : isChristmasType(boss.type) ? '#ffd76b' : burstColor(boss.type, boss.color); ctx.lineWidth = 2; ctx.lineCap = 'round';
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + i; const ph = ((time * 1.8 + i * 0.37) % 1); const r1 = R * (2.4 - 1.4 * ph), r2 = r1 + 26; ctx.globalAlpha = 0.7 * ph; ctx.beginPath(); ctx.moveTo(Math.cos(a) * r1, Math.sin(a) * r1); ctx.lineTo(Math.cos(a) * r2, Math.sin(a) * r2); ctx.stroke(); }
  } else if (p.kind === 'spin') {
    // scia circolare della trottola
    ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = isChristmasType(boss.type) ? '#ffd76b' : burstColor(boss.type, boss.color); ctx.lineWidth = 4;
    for (let i = 0; i < 3; i++) { const a = time * 14 * p.dir + i * TAU / 3; ctx.globalAlpha = 0.45; ctx.beginPath(); ctx.arc(0, 0, R * 1.15, a, a + 1.2); ctx.stroke(); }
  } else if (p.kind === 'squash' && k < 0.6) {
    // onda di polvere all'atterraggio o al colpo
    ctx.globalAlpha = 0.6 * (1 - k / 0.6); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(0, R * 0.5, R * (1 + k * 1.5), R * (0.35 + k * 0.5), 0, 0, TAU); ctx.stroke();
  }
  ctx.restore();
}

/** Copie sbiadite di uno scatto, da disegnare sotto al boss (coordinate del mondo). drawBody disegna il corpo sull'origine. */
export function drawBossGhosts(ctx: CanvasRenderingContext2D, boss: Enemy, drawBody: () => void): void {
  const ghosts = ((boss as any).ai as BossAI | undefined)?.ghosts; if (!ghosts) return;
  for (const g of ghosts) {
    ctx.save(); ctx.translate(g.x, g.y); ctx.globalAlpha = 0.3 * Math.max(0, 1 - g.t / GHOST_LIFE);
    drawBody(); ctx.restore();
  }
}
