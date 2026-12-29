import { describe, expect, it, vi } from 'vitest';
import { existsSync, statSync } from 'fs';
import { createInitialState, renderGame, updateGame } from '../engine';
import { enemyPose } from '../enemyAI';
import { FOES, foeText, sightRange, SPECIALS } from '../specials';
import { creditRun, recordRun } from '../openRun';
import { trackRunEnd, trackRunStart } from '../telemetry';
import { DEFAULT_STORE } from '../store';
import type { Language } from '../i18n';
import type { Enemy, EnemyType, GameMode, GameState } from '../types';
import { DT, emptyState, fakeCtx, place, withSeed } from './helpers';

vi.mock('../storage', async original => ({ ...(await original<object>()), storageGetItem: () => '1', storageSetItem: () => {} }));

const BIG = { hp: 1e7, maxHp: 1e7 };
const quiet = (): GameState => { const s = emptyState(); s.eventWave = 1; s.player.hp = s.player.maxHp = 1e6; s.metFoes = SPECIALS.slice(); return s; };
/** Avanza senza arrivi casuali: restano i nemici scelti e quelli nati da loro. */
function go(s: GameState, seconds: number, each?: (s: GameState) => void): void {
  for (let i = 0; i < seconds / DT; i++) { s.waveTimer = 0; s.time = 10; s.levelUpPending = false; each?.(s); const known = new Set(s.enemies); updateGame(s, DT); s.enemies = s.enemies.filter(e => known.has(e) || e.nest || e.type === 'crystal_shard'); }
}
/** Chi arriva in una partita vera, ondata dopo ondata (il giocatore non muore e i nemici spariscono in fretta). */
function visitors(mode: GameMode, sector: number, minutes: number): { seen: Set<EnemyType>; top: Record<string, number>; first: Record<string, number> } {
  const s = createInitialState('starter', mode, sector), seen = new Set<EnemyType>(), top: Record<string, number> = {}, first: Record<string, number> = {}; s.player.abilities = [];
  for (let i = 0; i < minutes * 60 / DT && !s.gameOver; i++) {
    s.player.hp = s.player.maxHp = 1e9; s.levelUpPending = false; s.chestPending = null; updateGame(s, DT);
    if (i % 30) continue;
    const n: Record<string, number> = {};
    for (const e of s.enemies) if (SPECIALS.includes(e.type)) { seen.add(e.type); first[e.type] ??= s.time; n[e.type] = (n[e.type] || 0) + 1; }
    for (const k in n) top[k] = Math.max(top[k] || 0, n[k]);
    s.enemies = s.enemies.filter(e => SPECIALS.includes(e.type) ? Math.random() < 0.97 : (e.isBoss || e.isMini) ? Math.random() < 0.9 : Math.random() < 0.3); if (!s.enemies.some(e => e.isBoss)) s.bossActive = false;
  }
  return { seen, top, first };
}

describe('nemici speciali: dove e quando', () => {
  it('nel Settore 1 solo il Ladro, che non attacca; a Natale e nella Boss Rush nessuno', () => withSeed(3, () => {
    expect([...visitors('sectors', 0, 7).seen]).toEqual(['star_thief']);
    expect(visitors('christmas', 0, 6).seen.size).toBe(0); expect(visitors('boss_rush', 0, 3).seen.size).toBe(0);
  }));
  it('in Normale, Endless e dal Settore 2 arrivano tutti e cinque, pochi per volta e mai nel primo minuto', () => withSeed(4, () => {
    for (const [mode, sector] of [['normal', 0], ['endless', 0], ['sectors', 1]] as const) {
      const v = visitors(mode, sector, 9); expect([...v.seen].sort(), mode).toEqual([...SPECIALS].sort());
      expect(Math.min(...Object.values(v.first)), mode).toBeGreaterThan(50); for (const k in v.top) expect(v.top[k], `${mode} ${k}`).toBeLessThanOrEqual(4);
    }
  }));
  it('hanno nome e spiegazione in 6 lingue e la loro immagine', () => {
    for (const f of SPECIALS) {
      const names = (['it', 'en', 'es', 'fr', 'zh', 'pl'] as Language[]).map(l => foeText(f, l)); for (const n of names) { expect(n!.name.length).toBeGreaterThan(1); expect(n!.tip.length).toBeGreaterThan(5); expect(n!.tip.length).toBeLessThan(62); }
      expect(new Set(names.map(n => n!.tip)).size, f).toBe(6); const img = `public/assets/enemies/${FOES[f]!.file}.webp`; expect(existsSync(img), img).toBe(true); expect(statSync(img).size).toBeLessThan(60_000);
    }
  });
});

describe('nemici speciali: comportamento', () => {
  it('il Cristallo Vivo si spezza in tre schegge, che non si spezzano ancora', () => {
    const s = quiet(), e = place(s, 'living_crystal', 400, 0); e.hp = 0; updateGame(s, DT);
    const shards = s.enemies.filter(x => x.type === 'crystal_shard'); expect(shards).toHaveLength(3); expect(shards.every(x => x.maxHp < e.maxHp / 2 && x.speed > e.speed)).toBe(true);
    for (const x of shards) x.hp = 0; updateGame(s, DT); expect(s.enemies.filter(x => x.type === 'crystal_shard' || x.type === 'living_crystal')).toHaveLength(0);
  });

  it('il Riparatore cura i nemici normali vicini, non i boss, e mai oltre il massimo', () => {
    const s = quiet(); place(s, 'repair_drone', 300, 0, BIG);
    const near = place(s, 'star_beetle', 340, 30, { hp: 40, maxHp: 100, speed: 0 }), mini = place(s, 'mini_warden', 330, -50, { hp: 500, maxHp: 1000, isMini: true, speed: 0 }), far = place(s, 'star_beetle', -700, 0, { hp: 40, maxHp: 100, speed: 0 });
    go(s, 3); expect(near.hp).toBeGreaterThan(60); expect(mini.hp).toBeLessThanOrEqual(500); expect(far.hp).toBe(40); go(s, 9); expect(near.hp).toBeLessThanOrEqual(100);
  });

  it('il Cecchino resta visibile, avvisa per piu\' di un secondo e poi colpisce chi sta fermo', () => {
    const s = quiet(), e = place(s, 'void_sniper', 900, 0, BIG); let aimed = 0, hitAt = 0, clock = 0; const hp = s.player.hp;
    go(s, 14, () => { clock += DT; if (e.sp?.phase === 1) aimed += DT; if (!hitAt && s.player.hp < hp) { hitAt = clock; expect(aimed).toBeGreaterThan(1.1); } });
    expect(hitAt).toBeGreaterThan(0); expect(Math.hypot(e.pos.x, e.pos.y)).toBeLessThan(sightRange() * 1.3); expect(Math.hypot(e.pos.x, e.pos.y)).toBeGreaterThan(120);
  });
  it('dal Cecchino ci si salva spostandosi di lato, e durante un boss non spara', () => {
    const s = quiet(), e = place(s, 'void_sniper', 330, 0, BIG); const hp = s.player.hp; let shots = 0;
    go(s, 12, () => { s.touchDir = e.sp?.phase === 1 ? { x: 0, y: 1 } : null; shots += s.projectiles.filter(p => p.type === 'sniper_shot' && p.lifetime > p.maxLifetime - DT * 1.5).length; e.pos = { x: s.player.pos.x + 330, y: e.sp?.phase === 1 ? e.pos.y : s.player.pos.y }; });
    expect(shots).toBeGreaterThan(1); expect(s.player.hp).toBe(hp);
    const b = quiet(); place(b, 'void_sniper', 330, 0, BIG); b.bossActive = true; go(b, 8); expect(b.projectiles.some(p => p.type === 'sniper_shot')).toBe(false);
  });

  it('il Nido sforna sciami con un limite, e smette quando e\' distrutto', () => {
    const s = quiet(), e = place(s, 'hive_nest', 330, 0, BIG); go(s, 6); const kids = () => s.enemies.filter(x => x.nest === e.id).length;
    expect(kids()).toBeGreaterThan(2); go(s, 40, () => { s.player.pos = { x: 0, y: 0 }; for (const x of s.enemies) if (x.nest) x.pos = { x: 600, y: 600 }; }); expect(kids()).toBeLessThanOrEqual(16);
    e.hp = 0; go(s, 0.1); const n = kids(); go(s, 8); expect(kids()).toBeLessThanOrEqual(n);
  });

  it('il Ladro non fa danni, scappa da solo senza premio, e se lo prendi lascia le monete', () => {
    const s = quiet(), hp = s.player.hp, e = place(s, 'star_thief', 5, 0, BIG); go(s, 1, () => { e.pos = { x: s.player.pos.x, y: s.player.pos.y }; }); expect(s.player.hp).toBe(hp);
    const coins = s.coinsEarned, kills = s.kills; go(s, 40); expect(s.enemies).toHaveLength(0); expect(s.coinsEarned).toBe(coins); expect(s.kills).toBe(kills);
    const t = place(s, 'star_thief', 200, 0); t.hp = 0; go(s, 0.05); expect(s.coinsEarned - coins).toBeGreaterThan(30); expect(s.coinsEarned - coins).toBeLessThan(120);
  });

  it('il Ladro guarda dove scappa, non la nave', () => {
    const s = quiet(), e = place(s, 'star_thief', 260, 0, BIG); go(s, 20, () => { if (e.sp && e.sp.phase === 2 && e.vel.x) expect(Math.cos(enemyPose(e, s.time)!.face! - Math.atan2(e.vel.y, e.vel.x))).toBeGreaterThan(0.95); });
    expect(e.sp!.phase).toBe(2);
  });

  it('congelati o in stasi si fermano del tutto', () => {
    for (const type of ['repair_drone', 'void_sniper', 'hive_nest', 'star_thief'] as EnemyType[]) for (const how of ['freeze', 'stasis']) {
      const s = quiet(), e = place(s, type, 330, 0, BIG); go(s, 1); const clock = e.sp!.clock;
      go(s, 3, () => { if (how === 'stasis') s.stasisTimer = 5; else { e.baseSpeed ||= e.speed; e.speed = 0; e.freezeTimer = 5; } });
      expect(e.sp!.clock, `${type} ${how}`).toBeCloseTo(clock, 1);
    }
  });

  it('si disegnano senza errori', () => {
    const s = quiet(); ([...SPECIALS, 'crystal_shard'] as EnemyType[]).forEach((t, i) => place(s, t, Math.cos(i) * 260, Math.sin(i) * 220, BIG)); place(s, 'star_beetle', 200, 90, { hp: 1e5, maxHp: 1e7 });
    for (const low of [false, true]) { s.lowFx = low; go(s, 5, () => { if (Math.random() < 0.2) renderGame(fakeCtx(), s, 1280, 720, 'it', true); }); }
  });
});

describe('primo incontro e colpo finale', () => {
  it('la prima volta spiega chi e\', poi mai piu\', nemmeno nella partita dopo', () => {
    const meet = (seen: EnemyType[]) => { const s = quiet(); s.metFoes = seen; place(s, 'hive_nest', 300, 0, BIG); let shown = 0, last = ''; go(s, 9, () => { const b = s.eventBanner?.text || ''; if (b !== last && b === 'foe:hive_nest') shown++; last = b; }); return { s, shown }; };
    const a = meet([]); expect(a.shown).toBe(1); expect(a.s.metFoes).toContain('hive_nest');
    const store = creditRun(structuredClone(DEFAULT_STORE), recordRun(a.s, 'x')); expect(store.seenFoes).toContain('hive_nest'); expect(meet(store.seenFoes as EnemyType[]).shown).toBe(0);
    const old = { ...recordRun(a.s, 'y') } as Record<string, unknown>; delete old.foes; expect(creditRun(store, old as never).seenFoes).toContain('hive_nest'); // riassunti salvati dalla versione precedente
  });

  it('la fine partita dice chi ha dato il colpo finale', () => {
    const die = (setup: (s: GameState) => void): string => { const s = quiet(); s.player.hp = 1; s.reviveUsed = true; setup(s); for (let i = 0; i < 400 && !s.gameOver; i++) { s.waveTimer = 0; updateGame(s, DT); } expect(s.gameOver).toBe(true); return s.lastHitBy || ''; };
    expect(die(s => { place(s, 'star_beetle', 0, 0, { damage: 50 }); })).toBe('star_beetle');
    expect(die(s => { place(s, 'void_sniper', 300, 0, { ...BIG, damage: 50 }); })).toBe('void_sniper');
    expect(die(s => { place(s, 'star_destroyer', 190, 0, { ...BIG, damage: 50, speed: 1 }); })).toBe('star_destroyer');
    const sent: Array<[string, Record<string, unknown>]> = []; (globalThis as any).bridge = { analytics: { send: (n: string, d: Record<string, unknown>) => sent.push([n, d]) } };
    const s = quiet(); s.lastHitBy = 'void_sniper' as Enemy['type']; trackRunStart('normal'); trackRunEnd(s, 'death'); expect(sent.at(-1)![1].killer).toBe('void_sniper'); trackRunStart('normal'); trackRunEnd(s, 'quit'); expect(sent.at(-1)![1].killer).toBeUndefined(); delete (globalThis as any).bridge;
  });
});
