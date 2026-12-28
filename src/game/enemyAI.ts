// ---------------------------------------------------------------------------
// MOVIMENTO DEI NEMICI NORMALI: ogni famiglia si avvicina a modo suo (balzi, scatti, serpentine, virate,
// guardia). La velocita' media resta quella del tipo, cosi' la difficolta' non cambia (vedi enemies.test.ts).
// Tutto e' in proporzione a enemy.speed: congelamento e rallentamento valgono da soli.
// I nemici di Natale non sono qui e si muovono come sempre.
// ---------------------------------------------------------------------------
import type { Enemy, EnemyMove, EnemyType, GameState, Vector2 } from './types';

const TAU = Math.PI * 2;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

interface Ctx { e: Enemy; m: EnemyMove; dt: number; /** distanza dal giocatore */ d: number; /** direzione verso il giocatore */ to: number; go: (angle: number, k: number) => void }
type Steer = (c: Ctx) => void;

/** Vira verso il giocatore al massimo di `rate` rad/s: chi sbaglia mira lo supera e torna indietro. */
const glide = (rate: number, k: number): Steer => ({ m, dt, to, go }) => {
  if (m.phase === 0) { m.phase = 1; m.a = to; }
  const diff = wrap(to - m.a); m.a += Math.max(-rate * dt, Math.min(rate * dt, diff)); go(m.a, k);
};
/** Serpeggia intorno alla direzione del giocatore. */
const weave = (amp: number, freq: number, k: number): Steer => ({ m, to, go }) => go(to + Math.sin(m.clock * freq + m.seed * TAU) * amp, k);
/** Nuota a colpi: spinta forte, poi si lascia andare. */
const pulse = (period: number): Steer => ({ m, to, go }) => go(to, 0.35 + 2.6 * push(m, period));
const push = (m: EnemyMove, period: number) => Math.max(0, Math.sin(m.clock / period * TAU + m.seed * TAU)) ** 2;
/** Arriva di lato, poi si raddrizza quando e' vicino. */
const flank = (offset: number, k: number): Steer => ({ m, d, to, go }) => go(to + (m.seed < 0.5 ? -1 : 1) * offset * Math.max(0, Math.min(1, (d - 130) / 220)), k);
/** Cammina, si ferma a prendere la mira (fase 1), scatta in linea retta (fase 2), riprende fiato. */
const lunge = (o: { range: number; aim: number; dash: number; speed: number; rest: number; walk: number }): Steer => ({ m, dt, d, to, go }) => {
  m.t += dt;
  if (m.phase === 1) { go(m.a, 0); if (m.t >= o.aim) { m.phase = 2; m.t = 0; } }
  else if (m.phase === 2) { go(m.a, o.speed); if (m.t >= o.dash) { m.phase = 0; m.t = 0; } }
  else { go(to, o.walk); if (d < o.range && m.t > o.rest * (0.7 + 0.6 * m.seed)) { m.phase = 1; m.t = 0; m.a = to; } }
};

/** Durate della guardia del granchio: riparato, poi scoperto. */
const GUARD_ON = 1.9, GUARD_OFF = 1.6;
/** Ciclo dello spettro: solido, poi intangibile e veloce. */
const WRAITH_CYCLE = 3.4, WRAITH_SOLID = 2.5;

const STEER: Partial<Record<EnemyType, Steer>> = {
  asteroid_small: glide(1.1, 1.12), asteroid_medium: glide(0.8, 1.12), asteroid_large: glide(0.6, 1.12),
  star_raider: glide(1.9, 1.3), living_crystal: glide(0.9, 1.1), crystal_shard: glide(2.6, 1.05),
  drone_sentinel: weave(0.6, 2.4, 1.1), void_worm: weave(0.85, 2.6, 1.24), star_beetle: weave(0.35, 5, 1.04), parasite: weave(0.5, 4, 1.08),
  cosmic_squid: pulse(1.15), star_jelly: pulse(1.5),
  star_scorpion: flank(0.8, 1.25), star_fish: flank(0.6, 1.18),
  void_spider: lunge({ range: 330, aim: 0.42, dash: 0.36, speed: 4.2, rest: 1.7, walk: 0.95 }),
  void_stinger: lunge({ range: 360, aim: 0.5, dash: 0.42, speed: 3.6, rest: 1.9, walk: 0.95 }),
  cosmic_moth: ({ m, to, go }) => go(to + (Math.sin(m.clock * 6.5 + m.seed * TAU) > 0 ? 0.75 : -0.75), 1.36),
  void_crawler: ({ m, to, go }) => go(to, (m.clock + m.seed) % 0.95 < 0.6 ? 1.6 : 0.08),
  cosmic_leech: ({ d, to, go }) => go(to, 0.9 + 0.5 * Math.max(0, 1 - d / 350)),
  kamikaze: ({ m, d, to, go }) => go(to + (d > 200 ? Math.sin(m.clock * 5 + m.seed * TAU) * 0.3 : 0), d < 170 ? 1.85 : 1.5),
  nebula_wraith: ({ e, m, to, go }) => {
    const ghost = (m.clock + m.seed * WRAITH_CYCLE) % WRAITH_CYCLE > WRAITH_SOLID;
    m.phase = ghost ? 1 : 0; (e as { __intangible?: boolean }).__intangible = ghost; go(to, ghost ? 1.65 : 0.88);
  },
  cosmic_crab: ({ m, dt, to, go }) => {
    m.t += dt; if (m.t > (m.phase === 1 ? GUARD_ON : GUARD_OFF)) { m.phase = m.phase === 1 ? 0 : 1; m.t = 0; }
    // si gira lentamente: aggirandolo gli si arriva sul fianco scoperto
    m.a += Math.max(-1.7 * dt, Math.min(1.7 * dt, wrap(to - m.a)));
    if (m.phase === 1) go(to + (m.seed < 0.5 ? 0.8 : -0.8), 0.95); else go(to, 1.3);
  },
};

function moveOf(e: Enemy, to: number): EnemyMove {
  if (!e.mv) {
    let h = 0; for (let i = 0; i < e.id.length; i++) h = (h * 31 + e.id.charCodeAt(i)) % 1009;
    e.mv = { t: 0, phase: 0, a: to, seed: h / 1009, clock: 0 };
  }
  return e.mv;
}

/** Uno spettro bloccato (congelato o in stasi) torna solido: altrimenti resterebbe invulnerabile per tutto il tempo. */
export function solidify(e: Enemy): void {
  if (e.type === 'nebula_wraith') { (e as { __intangible?: boolean }).__intangible = false; if (e.mv) e.mv.phase = 0; }
}

/** Imposta la velocita' del nemico secondo la sua famiglia. false = il tipo non ha un movimento proprio. */
export function steerEnemy(state: GameState, e: Enemy, dt: number, toPlayer: Vector2): boolean {
  const steer = STEER[e.type]; if (!steer) return false;
  const to = Math.atan2(toPlayer.y, toPlayer.x), m = moveOf(e, to);
  if (e.speed <= 0) { e.vel.x = 0; e.vel.y = 0; solidify(e); return true; } // congelato: anche il suo orologio si ferma
  m.clock += dt;
  const d = Math.hypot(state.player.pos.x - e.pos.x, state.player.pos.y - e.pos.y);
  steer({ e, m, dt, d, to, go: (a, k) => { e.vel.x = Math.cos(a) * e.speed * k; e.vel.y = Math.sin(a) * e.speed * k; } });
  return true;
}

/** Quanto passa di un colpo che viaggia in direzione (vx, vy): il granchio in guardia para quelli di fronte. */
export function frontGuard(e: Enemy, vx: number, vy: number): number {
  if (e.type !== 'cosmic_crab' || !e.mv || e.mv.phase !== 1) return 1;
  return Math.abs(wrap(Math.atan2(-vy, -vx) - e.mv.a)) < 1.15 ? 0.35 : 1;
}

/** Deformazione dell'immagine: lungo x e y (y = direzione di marcia per chi guarda il giocatore), rotazione, trasparenza. */
export interface EnemyPose { sx: number; sy: number; rot: number; alpha: number; /** direzione in cui guarda, se diversa dal giocatore */ face?: number }

export function enemyPose(e: Enemy, time: number): EnemyPose | null {
  // il Ladro guarda dove scappa, il Cecchino dove mira
  if (e.sp && (e.type === 'star_thief' || (e.type === 'void_sniper' && e.sp.phase === 1))) return { sx: 1, sy: 1, rot: 0, alpha: 1, face: e.sp.a };
  const m = e.mv; if (!m || !STEER[e.type]) return null;
  const o: EnemyPose = { sx: 1, sy: 1, rot: 0, alpha: 1 }, t = m.clock + m.seed * 10;
  switch (e.type) {
    case 'void_spider': case 'void_stinger':
      if (m.phase === 1) { const k = Math.min(1, m.t / 0.4); o.sy = 1 - 0.24 * k; o.sx = 1 + 0.16 * k; o.rot = Math.sin(time * 60) * 0.04 * k; }
      else if (m.phase === 2) { o.sy = 1.3; o.sx = 0.84; } else o.rot = Math.sin(t * 13) * 0.06;
      break;
    case 'cosmic_squid': case 'star_jelly': { const p = push(m, e.type === 'star_jelly' ? 1.5 : 1.15); o.sy = 0.92 + 0.24 * p; o.sx = 1.07 - 0.2 * p; break; }
    case 'void_worm': o.rot = Math.cos(m.clock * 2.6 + m.seed * TAU) * 0.42; o.sy = 1 + 0.06 * Math.sin(t * 7); break;
    case 'cosmic_moth': o.sx = 0.72 + 0.32 * Math.abs(Math.sin(t * 11)); o.rot = Math.sin(m.clock * 6.5 + m.seed * TAU) * 0.18; break;
    case 'star_raider': o.face = m.a; o.rot = 0; break;
    case 'star_scorpion': case 'cosmic_crab': o.rot = Math.sin(t * 9) * 0.08; o.sx = 1 + 0.03 * Math.sin(t * 18); break;
    case 'void_crawler': { const on = (m.clock + m.seed) % 0.95 < 0.6; o.rot = on ? Math.sin(t * 26) * 0.09 : 0; o.sy = on ? 1.06 : 0.94; break; }
    case 'star_beetle': o.rot = Math.sin(t * 16) * 0.07; break;
    case 'cosmic_leech': o.sy = 1 + 0.16 * Math.sin(t * 8); o.sx = 1 - 0.1 * Math.sin(t * 8); break;
    case 'nebula_wraith': o.alpha = m.phase === 1 ? 0.32 : 1; o.sx = 1 + 0.07 * Math.sin(t * 3); o.sy = 1 + 0.07 * Math.cos(t * 3); break;
    case 'drone_sentinel': o.rot = Math.sin(t * 2.4) * 0.22; break;
    case 'parasite': o.sx = 1 + 0.1 * Math.sin(t * 9); o.sy = 1 - 0.1 * Math.sin(t * 9); break;
    case 'kamikaze': o.sy = 1 + 0.08 * Math.sin(t * 20); break;
    default: break;
  }
  return o;
}
