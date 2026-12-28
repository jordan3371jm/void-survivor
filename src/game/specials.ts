// ---------------------------------------------------------------------------
// NEMICI SPECIALI (1.22): Cristallo Vivo, Riparatore, Cecchino, Nido e Ladro di Stelle.
// Non fanno parte dei gruppi delle ondate: arrivano a tempo, pochi per volta. Nel Settore 1 c'e' solo il Ladro;
// a Natale e nella Boss Rush non compaiono. La prima volta che se ne incontra uno, una scritta spiega cosa fa.
// ---------------------------------------------------------------------------
import type { Language } from './i18n';
import type { Enemy, EnemyType, GameState, Vector2 } from './types';
import { getWorldZoom, newId, spawnDamageNumber, spawnEnemy, spawnParticles } from './engine';
import { playShoot } from './audio';
import { addFx } from './fx';
import { drawGlow, rgba } from './glow';

/** Stato di un nemico speciale: `t` tempo nella fase, `a` direzione, `clock` tempo di vita (fermo se congelato). */
export interface SpecialState { t: number; phase: number; a: number; clock: number; turn: number; act: number; links: Enemy[] }
type Texts = Record<Language, [name: string, tip: string]>;
interface Foe { file: string; texts: Texts; /** primo arrivo, intervallo e numero massimo insieme (secondi) */ from: number; every: number; cap: number; /** primo settore in cui compare (0 = Settore 1) */ sector: number }

export const FOES: Partial<Record<EnemyType, Foe>> = {
  star_thief: { file: 'star_thief', from: 70, every: 75, cap: 1, sector: 0, texts: {
    it: ['LADRO DI STELLE', 'Non attacca: prendilo prima che scappi con le monete'], en: ['STAR THIEF', 'Harmless: catch it before it flees with the coins'],
    es: ['LADRÓN DE ESTRELLAS', 'No ataca: atrápalo antes de que huya con las monedas'], fr: ["VOLEUR D'ÉTOILES", "Inoffensif : attrape-le avant qu'il file avec les pièces"],
    zh: ['星星窃贼', '它不会攻击：在它带着金币逃走前抓住它'], pl: ['ZŁODZIEJ GWIAZD', 'Nie atakuje: złap go, zanim ucieknie z monetami'] } },
  living_crystal: { file: 'living_crystal', from: 95, every: 15, cap: 3, sector: 1, texts: {
    it: ['CRISTALLO VIVO', 'Distrutto, si spezza in tre schegge veloci'], en: ['LIVING CRYSTAL', 'Once destroyed, it breaks into three fast shards'],
    es: ['CRISTAL VIVO', 'Al destruirlo se rompe en tres esquirlas rápidas'], fr: ['CRISTAL VIVANT', 'Détruit, il se brise en trois éclats rapides'],
    zh: ['活体水晶', '被摧毁后会碎成三块快速碎片'], pl: ['ŻYWY KRYSZTAŁ', 'Po zniszczeniu pęka na trzy szybkie odłamki'] } },
  repair_drone: { file: 'repair_drone', from: 165, every: 26, cap: 2, sector: 1, texts: {
    it: ['RIPARATORE', 'Cura i nemici vicini: eliminalo per primo'], en: ['REPAIRER', 'Heals nearby enemies: take it out first'],
    es: ['REPARADOR', 'Cura a los enemigos cercanos: elimínalo primero'], fr: ['RÉPARATEUR', 'Il soigne les ennemis proches : élimine-le en premier'],
    zh: ['修理者', '治疗附近的敌人：先消灭它'], pl: ['NAPRAWIACZ', 'Leczy pobliskich wrogów: zniszcz go najpierw'] } },
  void_sniper: { file: 'void_sniper', from: 220, every: 24, cap: 2, sector: 1, texts: {
    it: ['CECCHINO', 'Quando vedi la linea rossa, spostati di lato'], en: ['SNIPER', 'When you see the red line, move sideways'],
    es: ['FRANCOTIRADOR', 'Cuando veas la línea roja, muévete de lado'], fr: ["TIREUR D'ÉLITE", 'Quand tu vois la ligne rouge, décale-toi'],
    zh: ['狙击手', '看到红线时，向侧面移动'], pl: ['SNAJPER', 'Gdy zobaczysz czerwoną linię, uskocz w bok'] } },
  hive_nest: { file: 'hive_nest', from: 285, every: 48, cap: 1, sector: 1, texts: {
    it: ['NIDO', 'Sforna sciami finché non lo distruggi'], en: ['HIVE NEST', 'Keeps releasing swarms until you destroy it'],
    es: ['NIDO', 'Suelta enjambres hasta que lo destruyas'], fr: ['NID', "Il lâche des essaims tant qu'il n'est pas détruit"],
    zh: ['虫巢', '不断放出虫群，直到你摧毁它'], pl: ['GNIAZDO', 'Wypuszcza roje, dopóki go nie zniszczysz'] } },
};
export const SPECIALS = Object.keys(FOES) as EnemyType[];
export function foeText(type: string, lang: Language | string): { name: string; tip: string } | null {
  const f = FOES[type as EnemyType]; if (!f) return null;
  const [name, tip] = f.texts[lang as Language] || f.texts.en; return { name, tip };
}

const TAU = Math.PI * 2;
/** Distanza che resta dentro lo schermo in ogni direzione, anche su un telefono in verticale. */
export function sightRange(): number { return Math.max(210, Math.min(430, Math.min(window.innerWidth, window.innerHeight) * 0.46 / getWorldZoom(window.innerWidth))); }

/** Durate del Cecchino: mira che segue la nave, mira bloccata (ultimo avviso), pausa tra due colpi. */
const AIM = 1.05, LOCK = 0.42, RELOAD = 2.4;
const HEAL_RANGE = 175, HEAL_EVERY = 0.5, HEAL_PART = 0.07, HEAL_MAX = 4;
const NEST_EVERY = 4.5, NEST_BROOD = 4, NEST_KIDS = 14;
const THIEF_STAY = 12;

// --- Arrivi ---
export function specialArrivals(state: GameState, room: number): void {
  const mode = state.gameMode; if (mode !== 'normal' && mode !== 'endless' && mode !== 'sectors') return;
  const early = mode === 'sectors' ? 0.8 : 1; // una missione dura 8 minuti: si comincia un po' prima
  const now = state.waveTimer, next = (state.foeTimers ||= {}); // tempo di gioco: a velocita' x2 arrivano al doppio del ritmo, come le ondate
  for (const type of SPECIALS) {
    const f = FOES[type]!; if (mode === 'sectors' && (state.sector || 0) < f.sector) continue;
    const at = (next[type] ??= f.from * early + Math.random() * f.every * 0.3);
    if (now < at) continue;
    // durante un boss non arriva nessuno: lo scontro resta al centro della scena
    if (state.bossActive || room < 4) { next[type] = now + 4 + Math.random() * 4; continue; }
    next[type] = now + f.every * (0.75 + Math.random() * 0.5);
    let n = 0; for (const e of state.enemies) if (e.type === type) n++;
    if (n < f.cap + (f.cap > 1 && state.wave >= 16 ? 1 : 0)) state.enemies.push(spawnEnemy(state, type));
  }
}

const stateOf = (e: Enemy, to: number): SpecialState => {
  if (e.sp) return e.sp;
  let h = 0; for (let i = 0; i < e.id.length; i++) h = (h * 31 + e.id.charCodeAt(i)) % 1009;
  return (e.sp = { t: h / 1009, phase: 0, a: to, clock: 0, turn: h % 2 ? 1 : -1, act: 0, links: [] });
};
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Movimento e azioni di Riparatore, Cecchino, Nido e Ladro (il Cristallo si muove come gli altri, vedi enemyAI.ts). */
export function updateSpecial(state: GameState, e: Enemy, dt: number, dir: Vector2, room: number): void {
  const to = Math.atan2(dir.y, dir.x), m = stateOf(e, to), R = sightRange();
  if (e.speed <= 0) { e.vel.x = 0; e.vel.y = 0; m.links.length = 0; return; } // congelato: si ferma anche il suo orologio
  m.clock += dt; m.t += dt; m.act = Math.max(0, m.act - dt * 2.5);
  const p = state.player, d = Math.hypot(p.pos.x - e.pos.x, p.pos.y - e.pos.y);
  const go = (a: number, k: number) => { e.vel.x = Math.cos(a) * e.speed * k; e.vel.y = Math.sin(a) * e.speed * k; };
  /** gira intorno alla nave restando tra `min` e `max` */
  const orbit = (min: number, max: number, k: number) => go(d > max ? to : d < min ? to + Math.PI : to + m.turn * (Math.PI / 2 - Math.max(-0.5, Math.min(0.5, (d - (min + max) / 2) / 120))), d > max * 1.2 ? Math.max(k, 1.5) : k);
  switch (e.type) {
    case 'repair_drone': {
      let hurt: Enemy | null = null, best = 420;
      for (const o of state.enemies) if (canHeal(o)) { const q = Math.hypot(o.pos.x - e.pos.x, o.pos.y - e.pos.y); if (q < best) { best = q; hurt = o; } }
      if (hurt && best > 95 && d > R * 0.55) go(Math.atan2(hurt.pos.y - e.pos.y, hurt.pos.x - e.pos.x), 1.25); else orbit(R * 0.7, R * 1.05, 0.7);
      if (m.t < HEAL_EVERY) break;
      m.t = 0; m.links.length = 0;
      for (const o of state.enemies) {
        if (m.links.length >= HEAL_MAX || !canHeal(o) || Math.hypot(o.pos.x - e.pos.x, o.pos.y - e.pos.y) > HEAL_RANGE) continue;
        o.hp = Math.min(o.maxHp, o.hp + o.maxHp * HEAL_PART); m.links.push(o); m.act = 1;
      }
      break;
    }
    case 'void_sniper': {
      if (m.phase === 1) {
        e.vel.x = 0; e.vel.y = 0;
        if (state.bossActive) { m.phase = 0; m.t = 0; break; }
        if (m.t < AIM) { const q = wrap(to - m.a); m.a += Math.max(-5 * dt, Math.min(5 * dt, q)); }
        else if (m.t >= AIM + LOCK) {
          m.phase = 0; m.t = 0; m.act = 1;
          state.projectiles.push({ id: newId(), pos: { x: e.pos.x + Math.cos(m.a) * e.radius, y: e.pos.y + Math.sin(m.a) * e.radius }, vel: { x: Math.cos(m.a) * 900, y: Math.sin(m.a) * 900 }, radius: 7, hp: 1, maxHp: 1, damage: e.damage * 1.7, fromPlayer: false, lifetime: 1.3, maxLifetime: 1.3, type: 'sniper_shot', color: '#ff3b52', by: e.type });
          addFx(state, 'muzzle', e.pos.x + Math.cos(m.a) * e.radius * 1.4, e.pos.y + Math.sin(m.a) * e.radius * 1.4, { angle: m.a, color: '#ff3b52', size: 18 }); playShoot('sniper_shot');
        }
        break;
      }
      orbit(R * 0.72, R * 1.02, d > R * 1.02 ? 1.4 : 0.55);
      if (m.t > RELOAD && d < R * 1.08 && !state.bossActive) { m.phase = 1; m.t = 0; m.a = to; playShoot('sniper_aim'); }
      break;
    }
    case 'hive_nest': {
      go(to, d > R * 1.05 ? 3.2 : 0.7);
      if (m.t < NEST_EVERY || d > R * 1.7) break;
      m.t = 0; let kids = 0; for (const o of state.enemies) if (o.nest === e.id) kids++;
      const n = Math.min(NEST_BROOD, NEST_KIDS - kids, room);
      for (let i = 0; i < n; i++) {
        const a = to + (i - (n - 1) / 2) * 0.8, k = spawnEnemy(state, 'swarm'); k.nest = e.id; k.expValue = 1;
        k.pos = { x: e.pos.x + Math.cos(a) * e.radius, y: e.pos.y + Math.sin(a) * e.radius }; k.push = { x: Math.cos(a) * 260, y: Math.sin(a) * 260 }; state.enemies.push(k);
      }
      if (n > 0) { m.act = 1; playShoot('nest_open'); }
      break;
    }
    case 'star_thief': {
      if (m.clock > THIEF_STAY) { m.phase = 2; go(to + Math.PI, 2.6); if (d > R * 3.2) e.gone = true; }
      else if (m.phase === 0) { go(to + 0.25 * m.turn, 1.9); if (d < R) { m.phase = 1; m.t = 0; } else m.clock = Math.min(m.clock, 2); }
      else { if (m.t > 2.2 + (m.turn > 0 ? 0.7 : 0)) { m.turn *= -1; m.t = 0; } orbit(R * 0.62, R * 0.98, 1); }
      m.a = Math.atan2(e.vel.y, e.vel.x);
      break;
    }
  }
}
const canHeal = (o: Enemy): boolean => o.hp > 0 && o.hp < o.maxHp * 0.99 && !o.isBoss && !o.isMini && o.type !== 'repair_drone';

/** Morte di un nemico speciale: ritorna chi nasce al suo posto. */
export function specialDeath(state: GameState, e: Enemy): Enemy[] {
  if (e.type === 'star_thief') {
    const coins = Math.round((40 + state.wave * 2) * (1 + state.player.coinBonus)); state.coinsEarned += coins;
    spawnParticles(state, e.pos, '#ffd34d', 18); addFx(state, 'ring', e.pos.x, e.pos.y, { color: '#ffd34d', size: 90, dur: 0.5 });
    spawnDamageNumber(state, e.pos, coins, '#ffd34d'); const n = state.damageNumbers[state.damageNumbers.length - 1]; if (n) { n.label = `+${coins}`; n.lifetime = n.maxLifetime = 1.6; }
    playShoot('levelup'); return [];
  }
  if (e.type !== 'living_crystal' || state.endTimer !== undefined) return [];
  const born: Enemy[] = [], a0 = Math.atan2(e.pos.y - state.player.pos.y, e.pos.x - state.player.pos.x);
  for (let i = 0; i < 3; i++) {
    const a = a0 + (i - 1) * 1.15, k = spawnEnemy(state, 'crystal_shard');
    k.pos = { x: e.pos.x + Math.cos(a) * 14, y: e.pos.y + Math.sin(a) * 14 }; k.push = { x: Math.cos(a) * 420, y: Math.sin(a) * 420 }; born.push(k);
  }
  return born;
}

/** Primo incontro: la scritta esce quando il nemico e' in vista e non c'e' altro da leggere. */
export function meetSpecials(state: GameState): void {
  if (state.eventBanner || state.bossActive || state.bossNameTimer > 0) return;
  const met = (state.metFoes ||= []); if (met.length >= SPECIALS.length) return;
  const R = sightRange() * 1.15;
  for (const e of state.enemies) {
    if (!FOES[e.type] || met.includes(e.type) || Math.hypot(e.pos.x - state.player.pos.x, e.pos.y - state.player.pos.y) > R) continue;
    met.push(e.type); state.eventBanner = { text: `foe:${e.type}`, t: 4.2, dur: 4.2 }; return;
  }
}

// ---------------------------------------------------------------------------
// Disegno
// ---------------------------------------------------------------------------
type Ctx = CanvasRenderingContext2D;

/** Sotto ai nemici: cure del Riparatore, bagliore del Nido, luccichio del Ladro. */
export function drawSpecialsGround(ctx: Ctx, state: GameState, inView: (x: number, y: number, r: number) => boolean): void {
  for (const e of state.enemies) {
    const m = e.sp; if (!m || !inView(e.pos.x, e.pos.y, HEAL_RANGE)) continue;
    const { x, y } = e.pos;
    if (e.type === 'repair_drone') {
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = rgba('#3dff8f', 0.16 + 0.2 * m.act); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, HEAL_RANGE * (1 - 0.06 * m.act), 0, TAU); ctx.stroke();
      ctx.lineCap = 'round';
      for (const o of m.links) { if (o.hp <= 0) continue; ctx.strokeStyle = rgba('#3dff8f', 0.25 + 0.5 * m.act); ctx.lineWidth = 2 + 3 * m.act; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo((x + o.pos.x) / 2, (y + o.pos.y) / 2 - 24, o.pos.x, o.pos.y); ctx.stroke(); drawGlow(ctx, o.pos.x, o.pos.y, o.radius * 1.3, '#3dff8f', false); }
      ctx.restore();
    } else if (e.type === 'hive_nest') { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.35 + 0.65 * m.act; drawGlow(ctx, x, y, e.radius * (1.9 + 0.5 * m.act), '#ff9a3d', false); ctx.restore(); }
    else if (e.type === 'star_thief') { // monete che gli cadono dietro: si capisce che ha il bottino
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; drawGlow(ctx, x, y, e.radius * 1.9, '#ffd34d', false);
      for (let i = 0; i < (state.lowFx ? 2 : 5); i++) { const k = (m.clock * 1.4 + i * 0.2) % 1, w = Math.sin(i * 9.1) * 12; ctx.globalAlpha = 1 - k; ctx.fillStyle = '#ffd34d'; ctx.beginPath(); ctx.arc(x - Math.cos(m.a) * (18 + k * 62) - Math.sin(m.a) * w, y - Math.sin(m.a) * (18 + k * 62) + Math.cos(m.a) * w, 3.2 * (1 - k * 0.5), 0, TAU); ctx.fill(); }
      ctx.restore();
    }
  }
}

/** Sopra ai nemici: la linea di mira del Cecchino. Sottile mentre segue la nave, piena quando e' bloccata. */
export function drawSpecialsTop(ctx: Ctx, state: GameState): void {
  for (const e of state.enemies) {
    const m = e.sp; if (!m || e.type !== 'void_sniper' || m.phase !== 1) continue;
    const lock = m.t >= AIM, k = Math.min(1, m.t / 0.35), c = Math.cos(m.a), s = Math.sin(m.a), x = e.pos.x + c * e.radius * 1.3, y = e.pos.y + s * e.radius * 1.3, L = 1150;
    ctx.save(); ctx.lineCap = 'round';
    if (lock) { ctx.strokeStyle = 'rgba(255,45,70,0.28)'; ctx.lineWidth = 15; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + c * L, y + s * L); ctx.stroke(); ctx.strokeStyle = Math.sin(m.t * 60) > 0 ? '#ffffff' : '#ff3b52'; ctx.lineWidth = 3; }
    else { ctx.strokeStyle = `rgba(255,59,82,${(0.75 * k).toFixed(2)})`; ctx.lineWidth = 2; ctx.setLineDash([14, 9]); ctx.lineDashOffset = -m.t * 60; }
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + c * L, y + s * L); ctx.stroke(); ctx.setLineDash([]);
    ctx.globalCompositeOperation = 'lighter'; drawGlow(ctx, x, y, 8 + 16 * Math.min(1, m.t / (AIM + LOCK)), '#ff3b52'); ctx.restore();
  }
}
